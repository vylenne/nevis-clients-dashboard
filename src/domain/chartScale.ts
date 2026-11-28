export interface ValueAxis {
  /** Top of the axis; the axis always starts at 0. */
  readonly max: number;
  /** Tick values from 0 to `max`, evenly spaced. */
  readonly ticks: readonly number[];
}

/** Aim for at most this many intervals, so labels stay readable in a 430px chart. */
const TARGET_INTERVALS = 5;
/** Steps are "nice" multiples of a power of ten. */
const STEP_MULTIPLIERS = [1, 2, 2.5, 5, 10] as const;

/**
 * A readable value axis from 0 to at least `dataMax`: the smallest nice step (1, 2, 2.5 or 5 × a
 * power of ten) giving at most five intervals. Steps are whole numbers because the values are
 * client counts. Examples: 350 → 0–400 by 100; 216 → 0–250 by 50; 38 → 0–40 by 10; 2 → 0–2 by 1.
 */
export function valueAxis(dataMax: number): ValueAxis {
  const rawStep = Math.max(dataMax / TARGET_INTERVALS, 1);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step =
    STEP_MULTIPLIERS.map((multiplier) => multiplier * magnitude).find(
      (candidate) => candidate >= rawStep && Number.isInteger(candidate),
    ) ?? 10 * magnitude;
  const intervals = Math.max(Math.ceil(dataMax / step), 1);
  return {
    max: intervals * step,
    ticks: Array.from({ length: intervals + 1 }, (_, index) => index * step),
  };
}
