import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

export const TOOLTIP_WIDTH = 208;
const TOOLTIP_GAP = 8;
/** How far a touch may move and still count as a tap, in px. */
const TAP_SLOP = 10;

/** The month whose tooltip is shown, for which scope, and where (px, inside the chart panel). */
export interface ActiveMonth {
  readonly scopeId: string;
  readonly index: number;
  readonly left: number;
  readonly top: number;
  /** Which side of the month's column the tooltip is on. */
  readonly side: 'left' | 'right';
}

/**
 * Tooltip state for the chart: which month is active and where its tooltip goes.
 *
 * - Mouse: hovering a month column shows its tooltip at once, and another month switches to it at
 *   once. The tooltip is hoverable (WCAG 1.4.13): it and an invisible bridge across the gap to its
 *   column form one hover area with the chart, so moving onto it keeps it; leaving both closes it.
 * - Keyboard: Left/Right on the focused chart region step through the months and scroll the
 *   active one into view; Escape closes the tooltip anywhere.
 * - Touch: a tap opens a month; a swipe never does, and panning closes the tooltip.
 *
 * The sticky value axis never activates a month, a month scrolled fully out of the visible plot
 * closes the tooltip, and so does any change of chart scope (selection or fallback). Listeners are
 * native (the region is not an interactive role) and attached in a layout effect, before use.
 */
export function useChartTooltip(
  figureRef: RefObject<HTMLElement | null>,
  scrollerRef: RefObject<HTMLElement | null>,
  scopeId: string,
): ActiveMonth | undefined {
  const [active, setActive] = useState<ActiveMonth | undefined>(undefined);
  const activeRef = useRef<ActiveMonth | undefined>(undefined);
  const scopeRef = useRef(scopeId);

  // A new scope clears the tooltip; the handlers read the current scope from the ref.
  useLayoutEffect(() => {
    if (scopeRef.current === scopeId) return;
    scopeRef.current = scopeId;
    activeRef.current = undefined;
    setActive(undefined);
  }, [scopeId]);

  useLayoutEffect(() => {
    const figure = figureRef.current;
    const scroller = scrollerRef.current;
    if (figure === null || scroller === null) return undefined;

    let tap: { readonly x: number; readonly y: number; readonly index: number } | undefined;

    const show = (next: ActiveMonth | undefined) => {
      activeRef.current = next;
      setActive(next);
    };
    const place = (index: number) => placeTooltip(figure, scroller, index, scopeRef.current);
    const tooltip = () => figure.querySelector<HTMLElement>('[data-tooltip-month]');
    const current = () => activeRef.current;

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const index = monthAt(scroller, event.clientX);
      if (index === current()?.index) return;
      show(index === undefined ? undefined : place(index));
    };
    // Moving from the chart onto the tooltip keeps it; anywhere else closes it.
    const onScrollerLeave = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const target = tooltip();
      if (target !== null && event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return;
      show(undefined);
    };
    // Leaving the tooltip for anywhere but the chart closes it; the chart handles its own moves.
    const onFigurePointerOut = (event: PointerEvent) => {
      const target = tooltip();
      if (event.pointerType === 'touch' || target === null || !(event.target instanceof Node)) return;
      if (!target.contains(event.target)) return;
      const to = event.relatedTarget;
      if (to instanceof Node && (target.contains(to) || scroller.contains(to))) return;
      show(undefined);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      const index = monthAt(scroller, event.clientX);
      tap = index === undefined ? undefined : { x: event.clientX, y: event.clientY, index };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || tap === undefined) return;
      const moved = Math.hypot(event.clientX - tap.x, event.clientY - tap.y);
      if (moved <= TAP_SLOP) show(place(tap.index));
      tap = undefined;
    };
    // The browser cancels the pointer when a touch turns into a pan (scrolling).
    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      tap = undefined;
      show(undefined);
    };
    const onDocumentPointerDown = (event: PointerEvent) => {
      const target = tooltip();
      if (!(event.target instanceof Node) || scroller.contains(event.target)) return;
      if (target !== null && target.contains(event.target)) return;
      show(undefined);
    };

    // Escape dismisses the tooltip wherever focus is (it may have been opened by hovering).
    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && current() !== undefined) show(undefined);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target !== scroller || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
      const slots = monthSlots(scroller);
      if (slots.length === 0) return;
      event.preventDefault();
      const from = current()?.index;
      const step = event.key === 'ArrowRight' ? 1 : -1;
      const next = from === undefined ? (step > 0 ? 0 : slots.length - 1) : Math.min(Math.max(from + step, 0), slots.length - 1);
      slots[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      show(place(next));
    };
    const onScroll = () => {
      const shown = current();
      if (shown === undefined) return;
      show(visibleInPlot(scroller, shown.index) ? place(shown.index) : undefined);
    };
    const onBlur = () => {
      if (!scroller.matches(':hover')) show(undefined);
    };
    const onResize = () => {
      show(undefined);
    };

    // Typed registration (no casts); every listener is removed again on cleanup.
    const cleanups: (() => void)[] = [];
    const onElement = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement,
      type: K,
      listener: (event: HTMLElementEventMap[K]) => void,
    ) => {
      target.addEventListener(type, listener);
      cleanups.push(() => {
        target.removeEventListener(type, listener);
      });
    };
    const onDocument = <K extends keyof DocumentEventMap>(type: K, listener: (event: DocumentEventMap[K]) => void) => {
      document.addEventListener(type, listener);
      cleanups.push(() => {
        document.removeEventListener(type, listener);
      });
    };
    const onWindow = <K extends keyof WindowEventMap>(type: K, listener: (event: WindowEventMap[K]) => void) => {
      window.addEventListener(type, listener);
      cleanups.push(() => {
        window.removeEventListener(type, listener);
      });
    };

    onElement(scroller, 'pointermove', onPointerMove);
    onElement(scroller, 'pointerleave', onScrollerLeave);
    onElement(scroller, 'pointerdown', onPointerDown);
    onElement(scroller, 'pointerup', onPointerUp);
    onElement(scroller, 'pointercancel', onPointerCancel);
    onElement(scroller, 'keydown', onKeyDown);
    onElement(scroller, 'scroll', onScroll);
    onElement(scroller, 'blur', onBlur);
    onElement(figure, 'pointerout', onFigurePointerOut);
    onDocument('pointerdown', onDocumentPointerDown);
    onDocument('keydown', onDocumentKeyDown);
    onWindow('resize', onResize);
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [figureRef, scrollerRef]);

  return active?.scopeId === scopeId ? active : undefined;
}

function monthSlots(scroller: HTMLElement): HTMLElement[] {
  return Array.from(scroller.querySelectorAll<HTMLElement>('[data-month-slot]'));
}

/** Left edge of the visible plot: the scroll container's edge, or the sticky value axis's right edge. */
function plotLeft(scroller: HTMLElement): number {
  const axis = scroller.querySelector('[data-y-axis]');
  return (axis ?? scroller).getBoundingClientRect()[axis === null ? 'left' : 'right'];
}

/** The month column under a horizontal pointer position, if any; never under the value axis. */
function monthAt(scroller: HTMLElement, clientX: number): number | undefined {
  if (clientX < plotLeft(scroller)) return undefined;
  const index = monthSlots(scroller).findIndex((slot) => {
    const box = slot.getBoundingClientRect();
    return clientX >= box.left && clientX < box.right;
  });
  return index === -1 ? undefined : index;
}

/** Whether any part of the month's column is in the visible plot (not behind the axis or off-screen). */
function visibleInPlot(scroller: HTMLElement, index: number): boolean {
  const slot = monthSlots(scroller)[index];
  if (slot === undefined) return false;
  const box = slot.getBoundingClientRect();
  return box.right > plotLeft(scroller) && box.left < scroller.getBoundingClientRect().right;
}

/**
 * Puts the tooltip beside the month's column (right, or left when there is no room), at the top of
 * the plot, and keeps it inside the chart panel so it is never clipped by the scroll container.
 */
function placeTooltip(figure: HTMLElement, scroller: HTMLElement, index: number, scopeId: string): ActiveMonth | undefined {
  const slot = monthSlots(scroller)[index];
  const plot = scroller.querySelector('svg');
  if (slot === undefined || plot === null) return undefined;
  const panel = figure.getBoundingClientRect();
  const column = slot.getBoundingClientRect();
  let side: ActiveMonth['side'] = 'right';
  let left = column.right - panel.left + TOOLTIP_GAP;
  if (left + TOOLTIP_WIDTH > panel.width - TOOLTIP_GAP) {
    side = 'left';
    left = column.left - panel.left - TOOLTIP_GAP - TOOLTIP_WIDTH;
  }
  left = Math.min(Math.max(left, TOOLTIP_GAP), Math.max(panel.width - TOOLTIP_WIDTH - TOOLTIP_GAP, TOOLTIP_GAP));
  return { scopeId, index, left, top: plot.getBoundingClientRect().top - panel.top, side };
}
