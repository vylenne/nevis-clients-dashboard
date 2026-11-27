/**
 * The reporting timeline: the single source of truth for month order, keys and labels.
 * Every node's `values[i]` belongs to `MONTHS[i]` (the brief: Feb 2024 to Jan 2025, in order).
 *
 * Labels are literals rather than formatted `Date`s, so they never depend on timezone or locale.
 */

export interface Month {
  /** Stable identifier, `YYYY-MM`. */
  readonly key: string;
  /** Display label, e.g. "Feb 2024". */
  readonly label: string;
}

type Twelve<T> = readonly [T, T, T, T, T, T, T, T, T, T, T, T];

/** One figure per month, aligned with `MONTHS`. */
export type MonthlyValues = Twelve<number>;

/** A valid position in `MONTHS` / `MonthlyValues`; indexing with it is never `undefined`. */
export type MonthIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export const MONTH_COUNT = 12;

export const MONTHS = [
  { key: '2024-02', label: 'Feb 2024' },
  { key: '2024-03', label: 'Mar 2024' },
  { key: '2024-04', label: 'Apr 2024' },
  { key: '2024-05', label: 'May 2024' },
  { key: '2024-06', label: 'Jun 2024' },
  { key: '2024-07', label: 'Jul 2024' },
  { key: '2024-08', label: 'Aug 2024' },
  { key: '2024-09', label: 'Sep 2024' },
  { key: '2024-10', label: 'Oct 2024' },
  { key: '2024-11', label: 'Nov 2024' },
  { key: '2024-12', label: 'Dec 2024' },
  { key: '2025-01', label: 'Jan 2025' },
] as const satisfies Twelve<Month>;

export type MonthKey = (typeof MONTHS)[MonthIndex]['key'];

/** Month positions in order, for typed iteration (`MONTH_INDICES.map((i) => values[i])`). */
export const MONTH_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const satisfies Twelve<MonthIndex>;
