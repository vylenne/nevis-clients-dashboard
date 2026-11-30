import { seriesColorsById } from './chartColors';
import { valueAxis, type ValueAxis } from './chartScale';
import { MONTH_INDICES, MONTHS, type MonthIndex, type MonthlyValues } from './months';
import { NODE_KIND_LABELS, type ClientNode, type NodeKind } from './tree';

export interface ChartSeries {
  /** Source node ID. */
  readonly key: string;
  readonly name: string;
  readonly color: string;
  /** The node's own values, as supplied. */
  readonly values: MonthlyValues;
}

export interface ChartSegment {
  readonly seriesKey: string;
  readonly value: number;
  /** Cumulative value at the bottom of the segment; segments stack in series order. */
  readonly start: number;
}

export interface ChartMonth {
  readonly index: MonthIndex;
  readonly key: string;
  readonly label: string;
  readonly segments: readonly ChartSegment[];
  /** Height of the stacked bar: the sum of the shown series for this month. */
  readonly stackedTotal: number;
  /** The scope node's own value for this month, as supplied. */
  readonly reportedTotal: number;
  /** True when the reported total differs from the stacked breakdown (exact comparison). */
  readonly differs: boolean;
  /** Reported total minus the stacked breakdown: positive when the reported total is higher. */
  readonly difference: number;
}

export interface ChartModel {
  readonly scope: { readonly id: string; readonly name: string; readonly kind: NodeKind };
  /** Kind of the series when they are the scope's children; undefined when the scope has none. */
  readonly breakdownKind: NodeKind | undefined;
  /** Bottom-to-top stack order, which is also legend order. */
  readonly series: readonly ChartSeries[];
  readonly months: readonly ChartMonth[];
  readonly differingMonths: readonly string[];
  /**
   * True when a shown series or the reported total has a negative value. Values are client
   * counts and the parser accepts any finite number, but negative values cannot be stacked on a
   * 0-based axis, so the chart says so instead of drawing (or silently dropping) them.
   */
  readonly hasNegativeValues: boolean;
  readonly axis: ValueAxis;
}

/**
 * Chart for a selected node (the "scope") of the tree under `root`.
 *
 * Product assumptions (pending confirmation): the series are the scope's immediate children,
 * stacked with their own supplied values; a scope without children is drawn as one series of
 * its own values. The scope's reported total is kept alongside each bar and flagged when it
 * differs from the stacked children. Nothing is corrected, re-summed into the source, or
 * clamped; ancestors are never added to their descendants. Series colours come from the whole
 * tree (by node ID), so a node keeps its colour when the scope changes.
 */
export function buildChartModel(root: ClientNode, scope: ClientNode): ChartModel {
  const children = scope.children ?? [];
  const seriesNodes = children.length > 0 ? children : [scope];
  const colors = seriesColorsById(root);
  const series: readonly ChartSeries[] = seriesNodes.map((node) => {
    const color = colors.get(node.id);
    if (color === undefined) throw new Error(`Chart scope ${scope.id} is not part of the given tree`);
    return { key: node.id, name: node.name, color, values: node.values };
  });

  const months = MONTH_INDICES.map((index): ChartMonth => {
    let stackedTotal = 0;
    const segments = series.map((item) => {
      const segment = { seriesKey: item.key, value: item.values[index], start: stackedTotal };
      stackedTotal += segment.value;
      return segment;
    });
    const reportedTotal = scope.values[index];
    return {
      index,
      key: MONTHS[index].key,
      label: MONTHS[index].label,
      segments,
      stackedTotal,
      reportedTotal,
      differs: stackedTotal !== reportedTotal,
      difference: reportedTotal - stackedTotal,
    };
  });

  const dataMax = Math.max(0, ...months.flatMap((month) => [month.stackedTotal, month.reportedTotal]));
  const hasNegativeValues = [scope, ...seriesNodes].some((node) => node.values.some((value) => value < 0));

  return {
    scope: { id: scope.id, name: scope.name, kind: scope.kind },
    breakdownKind: children[0]?.kind,
    series,
    months,
    differingMonths: months.filter((month) => month.differs).map((month) => month.label),
    hasNegativeValues,
    axis: valueAxis(dataMax),
  };
}

const FIRST_MONTH = MONTHS[0].label;
const LAST_MONTH = MONTHS[11].label;

/** Plural labels for counts in announcements ("3 acquisition channels"). */
const NODE_KIND_PLURALS: Readonly<Record<NodeKind, string>> = {
  company: 'companies',
  branch: 'branches',
  employee: 'advisers',
  channel: 'acquisition channels',
};

/** Message when values cannot be drawn; the values remain in the data table and the main table. */
export const NEGATIVE_VALUES_MESSAGE =
  'This chart cannot show negative values, so no bars are drawn. The values are listed in the table.';

/** A short text alternative for the chart: scope, series and stack order, period, discrepancies. */
export function describeChart(model: ChartModel): string {
  const period = `${FIRST_MONTH} to ${LAST_MONTH}`;
  if (model.hasNegativeValues) return `${model.scope.name}, ${period}. ${NEGATIVE_VALUES_MESSAGE}`;
  if (model.breakdownKind === undefined) {
    return `${model.scope.name} has no breakdown, so each bar shows its own monthly total, ${period}.`;
  }

  const seriesNames = model.series.map((item) => item.name).join(', ');
  const stacked = `Stacked bars for ${model.scope.name} by ${NODE_KIND_LABELS[model.breakdownKind]}, ${period}, from bottom to top in legend order: ${seriesNames}.`;
  const count = model.differingMonths.length;
  if (count === 0) return `${stacked} The breakdown matches the reported totals in every month.`;
  return `${stacked} Reported totals differ from the breakdown in ${String(count)} ${count === 1 ? 'month' : 'months'}: ${model.differingMonths.join(', ')}.`;
}

/** Polite announcement when the chart switches to a new scope ("Chart updated: Anna Blackwood, 3 acquisition channels."). */
export function announceChartScope(model: ChartModel): string {
  const { breakdownKind, series, scope } = model;
  if (breakdownKind === undefined) return `Chart updated: ${scope.name}, its own monthly values.`;
  const kind = series.length === 1 ? NODE_KIND_LABELS[breakdownKind] : NODE_KIND_PLURALS[breakdownKind];
  return `Chart updated: ${scope.name}, ${String(series.length)} ${kind}.`;
}

/** A signed difference for display: "+22", "−2" (true minus sign) or "0". */
export function formatSignedDifference(difference: number): string {
  if (difference > 0) return `+${String(difference)}`;
  if (difference < 0) return `\u2212${String(Math.abs(difference))}`;
  return '0';
}

/** One sentence on how the reported total relates to the breakdown in a month. */
export function explainDifference(month: ChartMonth): string {
  if (month.difference === 0) return 'The reported total matches the sum of the breakdown.';
  const direction = month.difference > 0 ? 'higher' : 'lower';
  return `The reported total is ${String(Math.abs(month.difference))} ${direction} than the sum of the breakdown.`;
}
