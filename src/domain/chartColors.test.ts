import { describe, expect, it } from 'vitest';
import { CHART_PALETTE, withSeriesColors } from './chartColors';

const colorsOf = (series: readonly { name: string; isChannel: boolean }[]) =>
  withSeriesColors(series).map((item) => item.color);

const adviser = (name: string) => ({ name, isChannel: false });
const channel = (name: string) => ({ name, isChannel: true });

describe('withSeriesColors', () => {
  it('gives the acquisition channels their Figma colours by name, whatever their order', () => {
    expect(colorsOf([channel('Existing clients'), channel('New organic'), channel('New paid')])).toStrictEqual([
      '#B29DF8',
      '#F4BEB4',
      '#A75E6E',
    ]);
    expect(colorsOf([channel('New paid'), channel('Existing clients')])).toStrictEqual(['#A75E6E', '#B29DF8']);
  });

  it('colours other series with the palette in source order', () => {
    expect(
      colorsOf(['Anna Blackwood', 'James Walker', 'Maria Gutierrez', 'Robert Chen', 'Sarah Smith'].map(adviser)),
    ).toStrictEqual(['#B29DF8', '#F4BEB4', '#A75E6E', '#7FAFA6', '#E2C07E']);
  });

  it('does not reuse a canonical channel colour for an unknown channel', () => {
    expect(colorsOf([channel('Referral'), channel('New organic')])).toStrictEqual(['#B29DF8', '#F4BEB4']);
    expect(colorsOf([channel('Existing clients'), channel('Referral')])).toStrictEqual(['#B29DF8', '#F4BEB4']);
  });

  it('never repeats a colour within one chart, also beyond the palette', () => {
    const many = Array.from({ length: CHART_PALETTE.length + 6 }, (_, index) => adviser(`Adviser ${String(index)}`));
    const colors = colorsOf(many);
    expect(new Set(colors).size).toBe(many.length);
    expect(colors.slice(0, CHART_PALETTE.length)).toStrictEqual([...CHART_PALETTE]);

    const duplicateNames = colorsOf([channel('New paid'), channel('New paid')]);
    expect(new Set(duplicateNames).size).toBe(2);
  });

  it('only matches the registry’s own entries, never inherited object properties', () => {
    for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      expect(colorsOf([channel(name)]), name).toStrictEqual(['#B29DF8']);
    }
  });

  it('is deterministic, so colours do not shuffle between renders', () => {
    const series = [adviser('B'), channel('New paid'), adviser('A')];
    expect(colorsOf(series)).toStrictEqual(colorsOf(series));
  });
});
