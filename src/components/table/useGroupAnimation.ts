import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { ClientNode } from '../../domain/tree';
import type { VisibleRow } from '../../domain/visibleRows';

/** Rows of a collapsed node, still painted while they are covered; inert and hidden meanwhile. */
interface ExitingGroup {
  readonly parentId: string;
  readonly rows: readonly VisibleRow[];
}

interface Snapshot {
  readonly toggledId: string;
  /** Whether keyboard focus was inside the rows the toggle hides. */
  readonly focusInGroup: boolean;
  /** False without motion: only focus is handled. */
  readonly animate: boolean;
  /** Visual top of every rendered body row (including running transforms), by node ID. */
  readonly tops: ReadonlyMap<string, number>;
  /** Visual height of the scroll container. */
  readonly height: number;
  /** Set when the toggle collapses a node whose rows stay painted while they are covered. */
  readonly exiting: ExitingGroup | undefined;
}

export interface GroupAnimation {
  /** The rows to render: the visible rows plus, during a collapse, the group being covered. */
  readonly renderedRows: readonly VisibleRow[];
  readonly isExiting: (row: VisibleRow) => boolean;
  /** Call before expanding or collapsing `node` (with the rows as currently rendered). */
  readonly beforeToggle: (node: ClientNode) => void;
}

/**
 * Animates expanding and collapsing a row group as one block, without changing the table.
 *
 * A small FLIP: before the toggle, the rows' positions and the scroll container's height are
 * recorded; after React commits, the rows below the group are moved back to where they were and
 * slide to their new place, while the container's height follows. Their opaque cells uncover
 * (or cover) the group from top to bottom, so it opens and closes like a drawer.
 *
 * On collapse the group's rows stay painted until they are covered, but are `inert` and
 * `aria-hidden` from the first frame: they leave the tab order and the accessibility tree
 * immediately. Every start reads the current visual positions, so interrupting an animation
 * continues from where it is. Positions move in whole pixels (see `startMotion`). Without motion
 * (reduced-motion preference, or no Web Animations API) nothing is kept or animated.
 */
export function useGroupAnimation(
  rows: readonly VisibleRow[],
  scrollerRef: RefObject<HTMLElement | null>,
  tableRef: RefObject<HTMLTableElement | null>,
): GroupAnimation {
  const [exiting, setExiting] = useState<ExitingGroup | undefined>(undefined);
  const pending = useRef<Snapshot | undefined>(undefined);
  const running = useRef<Motion | undefined>(undefined);

  const renderedRows = withExitingGroup(rows, exiting);
  const exitingIds = new Set(exiting?.rows.map((row) => row.node.id));

  const stop = () => {
    running.current?.cancel();
    running.current = undefined;
  };

  const beforeToggle = (node: ClientNode) => {
    const scroller = scrollerRef.current;
    const table = tableRef.current;
    const toggled = renderedRows.find((row) => row.node.id === node.id);
    if (scroller === null || table === null || toggled === undefined) return;

    const descendants = renderedRows.filter((row) => row.ancestors.some((ancestor) => ancestor.id === node.id));
    const descendantIds = new Set(descendants.map((row) => row.node.id));
    const focusRow = document.activeElement?.closest('tbody > tr');
    const focusInGroup =
      toggled.expanded && focusRow instanceof HTMLElement && descendantIds.has(focusRow.dataset['nodeId'] ?? '');
    const animate = motionAllowed();
    const tops = new Map<string, number>();
    if (animate) {
      for (const element of bodyRows(table)) tops.set(element.dataset['nodeId'] ?? '', visualTop(element));
    }
    const group = animate && toggled.expanded ? { parentId: node.id, rows: descendants } : undefined;
    pending.current = { toggledId: node.id, focusInGroup, animate, tops, height: scroller.getBoundingClientRect().height, exiting: group };
    // Positions are recorded; the new animation starts from them after the commit (before paint).
    stop();
    setExiting(group);
  };

  useEffect(
    () => () => {
      running.current?.cancel();
    },
    [],
  );

  useLayoutEffect(() => {
    const snapshot = pending.current;
    const scroller = scrollerRef.current;
    const table = tableRef.current;
    if (snapshot === undefined || scroller === null || table === null) return;
    pending.current = undefined;

    const elements = bodyRows(table);
    if (snapshot.focusInGroup) {
      // The focused row was hidden: keep focus on the control that hid it.
      const toggledRow = elements.find((element) => element.dataset['nodeId'] === snapshot.toggledId);
      toggledRow?.querySelector<HTMLElement>('button[aria-expanded]')?.focus();
    }
    if (!snapshot.animate) return;
    const groupIds = new Set(snapshot.exiting?.rows.map((row) => row.node.id));
    const groupElements = elements.filter((element) => groupIds.has(element.dataset['nodeId'] ?? ''));
    const groupHeight = groupElements.reduce((total, element) => total + element.getBoundingClientRect().height, 0);
    const lastGroupElement = groupElements.at(-1);
    const lastGroupIndex = lastGroupElement === undefined ? -1 : elements.indexOf(lastGroupElement);

    const moves: Move[] = [];
    elements.forEach((element, index) => {
      const before = snapshot.tops.get(element.dataset['nodeId'] ?? '');
      if (before === undefined || groupIds.has(element.dataset['nodeId'] ?? '')) return;
      const from = before - visualTop(element);
      const to = groupHeight > 0 && index > lastGroupIndex ? -groupHeight : 0;
      if (Math.abs(from - to) >= 0.5) moves.push({ cells: Array.from(element.cells), from, to });
    });
    const height = { from: snapshot.height, to: scroller.getBoundingClientRect().height - groupHeight };
    if (moves.length === 0 && Math.abs(height.to - height.from) < 0.5) return;

    const motion = startMotion(scroller, moves, height, () => {
      if (running.current !== motion) return;
      // Remove the covered rows and the end styles in the same frame, so nothing jumps.
      const group = snapshot.exiting;
      if (group !== undefined) {
        flushSync(() => {
          setExiting((current) => (current === group ? undefined : current));
        });
      }
      stop();
    });
    running.current = motion;
  });

  return { renderedRows, isExiting: (row) => exitingIds.has(row.node.id), beforeToggle };
}

interface Move {
  readonly cells: readonly HTMLElement[];
  /** Vertical offsets in px, from the current visual position to the target. */
  readonly from: number;
  readonly to: number;
}

interface Motion {
  /** Stops at once and removes every inline style the motion set. */
  readonly cancel: () => void;
}

/**
 * Moves the rows and resizes the scroll container, frame by frame. The timing (the
 * `--duration-disclosure` and `--easing-disclosure` tokens) comes from a target-less Web
 * Animation used as a clock; positions are rounded to whole pixels, so adjacent moving rows never
 * show a sub-pixel seam. The start position is applied immediately, before the next paint.
 */
function startMotion(
  scroller: HTMLElement,
  moves: readonly Move[],
  height: { readonly from: number; readonly to: number },
  onFinish: () => void,
): Motion {
  const clock = new Animation(new KeyframeEffect(null, [], disclosureTiming(scroller)));
  let frame = 0;
  const resize = Math.abs(height.to - height.from) >= 0.5;
  const apply = (progress: number) => {
    for (const move of moves) {
      const offset = Math.round(move.from + (move.to - move.from) * progress);
      for (const cell of move.cells) cell.style.transform = offset === 0 ? '' : `translateY(${String(offset)}px)`;
    }
    if (resize) scroller.style.height = `${String(Math.round(height.from + (height.to - height.from) * progress))}px`;
  };
  const tick = () => {
    apply(clock.effect?.getComputedTiming().progress ?? 0);
    if (clock.playState === 'running') frame = requestAnimationFrame(tick);
  };
  const clear = () => {
    cancelAnimationFrame(frame);
    for (const move of moves) for (const cell of move.cells) cell.style.transform = '';
    scroller.style.height = '';
    scroller.style.overflowY = '';
  };

  if (resize) scroller.style.overflowY = 'hidden';
  apply(0);
  clock.play();
  frame = requestAnimationFrame(tick);
  clock.finished.then(onFinish, () => {
    // Cancelled by a newer toggle, which has taken over from the current position.
  });
  return {
    cancel: () => {
      clock.cancel();
      clear();
    },
  };
}

function withExitingGroup(rows: readonly VisibleRow[], exiting: ExitingGroup | undefined): readonly VisibleRow[] {
  if (exiting === undefined) return rows;
  const parentIndex = rows.findIndex((row) => row.node.id === exiting.parentId);
  const parent = rows[parentIndex];
  if (parent === undefined || parent.expanded) return rows;
  return [...rows.slice(0, parentIndex + 1), ...exiting.rows, ...rows.slice(parentIndex + 1)];
}

/** Where the row is drawn: its cells carry the transforms, the <tr> box does not move. */
function visualTop(row: HTMLTableRowElement): number {
  return (row.cells[0] ?? row).getBoundingClientRect().top;
}

function bodyRows(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.tBodies[0]?.rows ?? []);
}

function motionAllowed(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    typeof KeyframeEffect === 'function' &&
    typeof Animation === 'function'
  );
}

/** The design tokens `--duration-disclosure` and `--easing-disclosure` (fill keeps progress at 1). */
function disclosureTiming(element: HTMLElement): EffectTiming {
  const style = getComputedStyle(element);
  const duration = toMilliseconds(style.getPropertyValue('--duration-disclosure'));
  const easing = style.getPropertyValue('--easing-disclosure').trim();
  return { duration: Number.isFinite(duration) ? duration : 300, easing: easing === '' ? 'ease-out' : easing, fill: 'forwards' };
}

/** A CSS time ("300ms", or ".3s" after minification) in milliseconds; NaN if unparsable. */
function toMilliseconds(time: string): number {
  const value = time.trim();
  if (value.endsWith('ms')) return Number.parseFloat(value);
  if (value.endsWith('s')) return Number.parseFloat(value) * 1000;
  return Number.NaN;
}
