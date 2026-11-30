import { useId, useLayoutEffect, useRef } from 'react';
import { MONTHS } from '../../domain/months';
import type { ClientNode } from '../../domain/tree';
import type { VisibleRow } from '../../domain/visibleRows';
import { HierarchyRow } from './HierarchyRow';
import styles from './HierarchyTable.module.css';
import { useGroupAnimation } from './useGroupAnimation';

export interface HierarchyTableProps {
  /** Accessible name of the table (rendered as a visually hidden caption). */
  readonly caption: string;
  readonly rows: readonly VisibleRow[];
  /** ID of the chart scope; its row is marked as selected. */
  readonly selectedId: string;
  readonly onToggle: (node: ClientNode) => void;
  readonly onSelect: (node: ClientNode) => void;
}

/**
 * Native, semantic table of monthly values for the visible hierarchy rows.
 *
 * Presentational: rows, the selected ID and both callbacks come from the caller; it neither
 * fetches nor aggregates, and expansion and selection stay separate. The wrapper is a named,
 * focusable region so the table can be scrolled horizontally with the keyboard on narrow
 * screens; the name column stays sticky.
 *
 * Pointer convenience from the prototype: a click on the non-interactive part of an expandable
 * row toggles it, like its chevron (the keyboard-accessible control). Clicks on the buttons,
 * double clicks and clicks that end a text selection are left alone, so values stay copyable
 * and the name button only selects. Expanding and collapsing animate the row group as one
 * block (see `useGroupAnimation`).
 */
export function HierarchyTable({ caption, rows, selectedId, onToggle, onSelect }: HierarchyTableProps) {
  const captionId = useId();
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const animation = useGroupAnimation(rows, scrollerRef, tableRef);

  const handleToggle = (node: ClientNode) => {
    animation.beforeToggle(node);
    onToggle(node);
  };

  // One delegated native listener: jsx-a11y rightly rejects onClick on <tr>, and the chevron
  // button already provides the accessible, keyboard-operable equivalent.
  // A layout effect: the listener is attached during the commit, before the rows can be clicked.
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (table === null) return undefined;
    const toggleRowOnClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.detail > 1 || !(event.target instanceof Element)) return;
      const control = event.target.closest('button, a, input, select, textarea');
      if (control !== null && table.contains(control)) return;
      const selection = window.getSelection();
      if (selection !== null && !selection.isCollapsed && selection.toString().trim() !== '') return;
      const rowElement = event.target.closest('tr[data-expandable]');
      if (rowElement === null || !table.contains(rowElement)) return;
      const row = rows.find((candidate) => candidate.node.id === rowElement.getAttribute('data-node-id'));
      if (row !== undefined) handleToggle(row.node);
    };
    table.addEventListener('click', toggleRowOnClick);
    return () => {
      table.removeEventListener('click', toggleRowOnClick);
    };
  });

  return (
    <div ref={scrollerRef} className={styles['scroller']} role="region" aria-labelledby={captionId} tabIndex={0}>
      <table ref={tableRef} className={styles['table']}>
        <caption id={captionId} className="visually-hidden">
          {caption}
        </caption>
        {/* Fixed name column; the month columns share the remaining width equally. */}
        <colgroup>
          <col className={styles['nameColumn']} />
          <col span={MONTHS.length} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={styles['nameHeader']}>
              <span className="visually-hidden">Name</span>
            </th>
            {MONTHS.map((month) => (
              <th key={month.key} scope="col" className={styles['monthHeader']}>
                {month.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {animation.renderedRows.map((row) => (
            <HierarchyRow
              key={row.node.id}
              row={row}
              selected={row.node.id === selectedId}
              exiting={animation.isExiting(row)}
              onToggle={handleToggle}
              onSelect={onSelect}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
