import { describe, expect, it } from 'vitest';
import { valueAxis } from './chartScale';

describe('valueAxis', () => {
  it.each([
    // Company: tallest bar or reported total is 350 → the Figma axis, 0–400 by 100.
    { dataMax: 350, max: 400, ticks: [0, 100, 200, 300, 400] },
    // Branch 1: advisers stack to 216 in Aug → 0–250 by 50.
    { dataMax: 216, max: 250, ticks: [0, 50, 100, 150, 200, 250] },
    // Anna Blackwood: reported 38 → 0–40 by 10.
    { dataMax: 38, max: 40, ticks: [0, 10, 20, 30, 40] },
    // James Walker: 17 → 0–20 by 5.
    { dataMax: 17, max: 20, ticks: [0, 5, 10, 15, 20] },
    // New paid: 2 → whole-number steps only.
    { dataMax: 2, max: 2, ticks: [0, 1, 2] },
    { dataMax: 1000, max: 1000, ticks: [0, 200, 400, 600, 800, 1000] },
    { dataMax: 120, max: 125, ticks: [0, 25, 50, 75, 100, 125] },
  ])('$dataMax → 0–$max', ({ dataMax, max, ticks }) => {
    expect(valueAxis(dataMax)).toStrictEqual({ max, ticks });
  });

  it('gives an all-zero scope a minimal 0–1 axis instead of dividing by zero', () => {
    expect(valueAxis(0)).toStrictEqual({ max: 1, ticks: [0, 1] });
  });

  it('always covers the data with at most five whole-number intervals', () => {
    for (let dataMax = 1; dataMax <= 2000; dataMax += 1) {
      const { max, ticks } = valueAxis(dataMax);
      const step = ticks[1] ?? Number.NaN;
      expect(max).toBeGreaterThanOrEqual(dataMax);
      expect(ticks.length - 1).toBeLessThanOrEqual(5);
      expect(Number.isInteger(step)).toBe(true);
      expect(ticks.at(-1)).toBe(max);
      // No more than one step of empty headroom above the data.
      expect(max - dataMax).toBeLessThan(step);
    }
  });
});
