import { useId } from 'react';
import { MONTHS } from '../../domain/months';
import type { ClientNode } from '../../domain/tree';
import type { VisibleRow } from '../../domain/visibleRows';
import { HierarchyRow } from './HierarchyRow';
import styles from './HierarchyTable.module.css';

export interface HierarchyTableProps {
  /** Accessible name of the table (rendered as a visually hidden caption). */
  readonly caption: string;
  readonly rows: readonly VisibleRow[];
  readonly onToggle: (node: ClientNode) => void;
}

/**
 * Native, semantic table of monthly values for the visible hierarchy rows.
 *
 * Presentational: rows and the toggle callback come from the caller; it neither fetches nor
 * aggregates. The wrapper is a named, focusable region so the table can be scrolled
 * horizontally with the keyboard on narrow screens; the name column stays sticky.
 */
export function HierarchyTable({ caption, rows, onToggle }: HierarchyTableProps) {
  const captionId = useId();

  return (
    <div className={styles['scroller']} role="region" aria-labelledby={captionId} tabIndex={0}>
      <table className={styles['table']}>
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
          {rows.map((row) => (
            <HierarchyRow key={row.node.id} row={row} onToggle={onToggle} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
