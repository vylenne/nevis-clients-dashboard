import { describe, expect, expectTypeOf, it } from 'vitest';
import { MONTH_COUNT, MONTH_INDICES, MONTHS, type MonthIndex, type MonthKey, type MonthlyValues } from './months';

describe('MONTHS', () => {
  it('lists the 12 reporting months from Feb 2024 to Jan 2025 in chronological order', () => {
    expect(MONTHS).toStrictEqual([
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
    ]);
    expect(MONTH_COUNT).toBe(12);
  });

  it('maps array positions to months: 0 → Feb 2024, 3 → May 2024, 11 → Jan 2025', () => {
    expect(MONTHS[0].label).toBe('Feb 2024');
    expect(MONTHS[3].label).toBe('May 2024');
    expect(MONTHS[11].label).toBe('Jan 2025');
  });

  it('has unique keys', () => {
    expect(new Set(MONTHS.map((month) => month.key)).size).toBe(12);
  });

  it('provides every month index once, in order', () => {
    expect(MONTH_INDICES).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('types indexing by MonthIndex as always defined (checked by tsc)', () => {
    expectTypeOf<MonthlyValues[MonthIndex]>().toEqualTypeOf<number>();
    expectTypeOf<(typeof MONTHS)[MonthIndex]['label']>().toBeString();
    expectTypeOf<MonthKey>().toEqualTypeOf<
      | '2024-02'
      | '2024-03'
      | '2024-04'
      | '2024-05'
      | '2024-06'
      | '2024-07'
      | '2024-08'
      | '2024-09'
      | '2024-10'
      | '2024-11'
      | '2024-12'
      | '2025-01'
    >();
    expectTypeOf(MONTHS).toHaveProperty('length').toEqualTypeOf<12>();
  });
});
