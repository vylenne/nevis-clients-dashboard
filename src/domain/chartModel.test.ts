import { describe, expect, it } from 'vitest';
import { deepFreeze } from '../../tests/helpers/fixtures';
import { nodeNamed, originalTree } from '../../tests/helpers/tree';
import {
  announceChartScope,
  buildChartModel,
  describeChart,
  explainDifference,
  formatSignedDifference,
  NEGATIVE_VALUES_MESSAGE,
  type ChartModel,
} from './chartModel';
import type { ClientNode } from './tree';

const MONTH_LABELS = [
  'Feb 2024', 'Mar 2024', 'Apr 2024', 'May 2024', 'Jun 2024', 'Jul 2024',
  'Aug 2024', 'Sep 2024', 'Oct 2024', 'Nov 2024', 'Dec 2024', 'Jan 2025',
];

function modelFor(name: string): ChartModel {
  const tree = originalTree();
  return buildChartModel(tree, nodeNamed(tree, name));
}

/** Legend content: series names with their colours, in stack (bottom-to-top) order. */
function legend(model: ChartModel): string[] {
  return model.series.map((series) => `${series.name} ${series.color}`);
}

function month(model: ChartModel, label: string) {
  const found = model.months.find((candidate) => candidate.label === label);
  if (found === undefined) throw new Error(`No month ${label}`);
  return found;
}

/** Segment values of a month, bottom to top. */
function stack(model: ChartModel, label: string): number[] {
  return month(model, label).segments.map((segment) => segment.value);
}

describe('buildChartModel', () => {
  it('Company: one stacked series per branch, with the Figma colours', () => {
    const model = modelFor('Company');

    expect(model.scope.name).toBe('Company');
    expect(model.breakdownKind).toBe('branch');
    expect(legend(model)).toStrictEqual(['Branch 1 #B29DF8', 'Branch 2 #F4BEB4', 'Branch 3 #A75E6E']);
    expect(model.months.map((item) => item.label)).toStrictEqual(MONTH_LABELS);
    expect(stack(model, 'Feb 2024')).toStrictEqual([147, 76, 27]);
    expect(stack(model, 'Jan 2025')).toStrictEqual([214, 91, 45]);
    expect(month(model, 'Jan 2025').segments.map((segment) => segment.start)).toStrictEqual([0, 214, 305]);
    expect(model.axis).toStrictEqual({ max: 400, ticks: [0, 100, 200, 300, 400] });
  });

  it('Company: flags May, where the branches add up to 279 but the company reports 301', () => {
    const model = modelFor('Company');

    expect(model.differingMonths).toStrictEqual(['May 2024']);
    expect(month(model, 'May 2024')).toMatchObject({ stackedTotal: 279, reportedTotal: 301, differs: true });
    expect(stack(model, 'May 2024')).toStrictEqual([156, 87, 36]);
    expect(month(model, 'Jun 2024')).toMatchObject({ stackedTotal: 317, reportedTotal: 317, differs: false });
  });

  it('Branch 1: one series per adviser; Aug advisers (216) exceed the reported 214', () => {
    const model = modelFor('Branch 1');

    expect(model.breakdownKind).toBe('employee');
    expect(legend(model)).toStrictEqual([
      'Anna Blackwood #B29DF8',
      'James Walker #F4BEB4',
      'Maria Gutierrez #A75E6E',
      'Robert Chen #7FAFA6',
      'Sarah Smith #E2C07E',
    ]);
    expect(stack(model, 'Aug 2024')).toStrictEqual([38, 16, 51, 58, 53]);
    expect(model.differingMonths).toStrictEqual(['Aug 2024']);
    expect(month(model, 'Aug 2024')).toMatchObject({ stackedTotal: 216, reportedTotal: 214, differs: true });
    // The stacked total drives the axis when it is the larger figure.
    expect(model.axis).toStrictEqual({ max: 250, ticks: [0, 50, 100, 150, 200, 250] });
  });

  it('Anna Blackwood: her three channels, with discrepancies in both directions', () => {
    const model = modelFor('Anna Blackwood');

    expect(model.breakdownKind).toBe('channel');
    expect(legend(model)).toStrictEqual(['Existing clients #B29DF8', 'New organic #F4BEB4', 'New paid #A75E6E']);
    expect(stack(model, 'Feb 2024')).toStrictEqual([25, 0, 0]);
    expect(stack(model, 'Aug 2024')).toStrictEqual([34, 2, 0]);
    expect(month(model, 'Feb 2024')).toMatchObject({ stackedTotal: 25, reportedTotal: 25, differs: false });
    expect(model.differingMonths).toStrictEqual(['May 2024', 'Jun 2024', 'Jul 2024', 'Aug 2024', 'Sep 2024']);
    // Breakdown below the reported total…
    expect(month(model, 'May 2024')).toMatchObject({ stackedTotal: 30, reportedTotal: 31 });
    expect(month(model, 'Aug 2024')).toMatchObject({ stackedTotal: 36, reportedTotal: 38 });
    // …and above it.
    expect(month(model, 'Jun 2024')).toMatchObject({ stackedTotal: 33, reportedTotal: 32 });
    expect(month(model, 'Jul 2024')).toMatchObject({ stackedTotal: 35, reportedTotal: 34 });
    expect(month(model, 'Sep 2024')).toMatchObject({ stackedTotal: 28, reportedTotal: 27 });
    expect(model.axis).toStrictEqual({ max: 40, ticks: [0, 10, 20, 30, 40] });
  });

  it('a node without children is a single series of its own values, with nothing to flag', () => {
    const model = modelFor('James Walker');

    expect(model.breakdownKind).toBeUndefined();
    // Same colour as in Branch 1's breakdown (second adviser).
    expect(legend(model)).toStrictEqual(['James Walker #F4BEB4']);
    expect(model.months.map((item) => item.stackedTotal)).toStrictEqual([12, 13, 14, 14, 15, 15, 16, 12, 12, 12, 12, 17]);
    expect(model.differingMonths).toStrictEqual([]);
    expect(model.axis).toStrictEqual({ max: 20, ticks: [0, 5, 10, 15, 20] });

    // A channel keeps its canonical colour when shown on its own.
    const newPaid = modelFor('New paid');
    expect(legend(newPaid)).toStrictEqual(['New paid #A75E6E']);
    expect(newPaid.axis).toStrictEqual({ max: 2, ticks: [0, 1, 2] });
  });

  it('treats an explicitly empty child array like a missing one, and draws zeros as zeros', () => {
    const zeros = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as const;
    const empty: ClientNode = { id: 'b', name: 'Empty branch', kind: 'branch', values: zeros, children: [] };

    const model = buildChartModel(empty, empty);

    expect(model.breakdownKind).toBeUndefined();
    expect(legend(model)).toStrictEqual(['Empty branch #B29DF8']);
    expect(model.months.every((item) => item.stackedTotal === 0 && !item.differs)).toBe(true);
    expect(model.axis).toStrictEqual({ max: 1, ticks: [0, 1] });
  });

  it('does not modify the tree and keeps series values identical to the source', () => {
    const tree = deepFreeze(originalTree());
    const company = buildChartModel(tree, tree);

    expect(company.series.map((series) => series.values)).toStrictEqual(tree.children?.map((child) => child.values));
    expect(tree.values[3]).toBe(301);
  });
});

describe('series colours across scopes', () => {
  /** Colour of the series for `name` in the chart of `scope`. */
  function colorIn(scope: string, name: string): string | undefined {
    return modelFor(scope).series.find((series) => series.name === name)?.color;
  }

  it('keeps a node’s colour between its parent’s breakdown and its own chart', () => {
    expect(colorIn('Branch 1', 'James Walker')).toBe('#F4BEB4');
    expect(colorIn('James Walker', 'James Walker')).toBe('#F4BEB4');

    expect(colorIn('Company', 'Branch 2')).toBe('#F4BEB4');
    expect(colorIn('Branch 2', 'Branch 2')).toBe('#F4BEB4');

    expect(colorIn('Branch 1', 'Sarah Smith')).toBe('#E2C07E');
    expect(colorIn('Sarah Smith', 'Sarah Smith')).toBe('#E2C07E');

    expect(colorIn('Anna Blackwood', 'New paid')).toBe('#A75E6E');
    expect(colorIn('New paid', 'New paid')).toBe('#A75E6E');
  });

  it('gives every node one colour in every chart it appears in, distinct within each chart', () => {
    const tree = originalTree();
    const seen = new Map<string, string>();
    const visit = (node: ClientNode): void => {
      const { series } = buildChartModel(tree, node);
      expect(new Set(series.map((item) => item.color)).size, node.name).toBe(series.length);
      for (const item of series) {
        expect(seen.get(item.key) ?? item.color, `${item.name} in ${node.name}`).toBe(item.color);
        seen.set(item.key, item.color);
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);

    // Every node except Company (which always shows its branches) appears as a series somewhere.
    expect(seen.size).toBe(11);
  });

  it('rejects a scope that is not part of the tree', () => {
    const tree = originalTree();
    const stranger: ClientNode = { ...nodeNamed(tree, 'James Walker'), id: 'not-in-tree' };
    expect(() => buildChartModel(tree, stranger)).toThrow('not part of the given tree');
  });
});

describe('negative values', () => {
  const values = (first: number) => [first, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] as const;

  it('are flagged rather than drawn or dropped, whether in a series or the reported total', () => {
    expect(modelFor('Company').hasNegativeValues).toBe(false);

    const negativeChild: ClientNode = {
      id: 'p', name: 'Parent', kind: 'employee', values: values(5),
      children: [{ id: 'c', name: 'New paid', kind: 'channel', values: values(-2) }],
    };
    const model = buildChartModel(negativeChild, negativeChild);
    expect(model.hasNegativeValues).toBe(true);
    // The value itself is kept as supplied.
    expect(model.months[0]?.segments[0]?.value).toBe(-2);
    expect(describeChart(model)).toBe(`Parent, Feb 2024 to Jan 2025. ${NEGATIVE_VALUES_MESSAGE}`);

    const negativeTotal: ClientNode = { id: 'n', name: 'Negative', kind: 'branch', values: values(-1) };
    expect(buildChartModel(negativeTotal, negativeTotal).hasNegativeValues).toBe(true);
  });
});

describe('announceChartScope', () => {
  it('names the new scope and what its bars show', () => {
    expect(announceChartScope(modelFor('Company'))).toBe('Chart updated: Company, 3 branches.');
    expect(announceChartScope(modelFor('Branch 1'))).toBe('Chart updated: Branch 1, 5 advisers.');
    expect(announceChartScope(modelFor('Anna Blackwood'))).toBe('Chart updated: Anna Blackwood, 3 acquisition channels.');
    expect(announceChartScope(modelFor('Branch 2'))).toBe('Chart updated: Branch 2, its own monthly values.');
  });
});

describe('describeChart', () => {
  it('summarises scope, series, period and discrepancies', () => {
    expect(describeChart(modelFor('Company'))).toBe(
      'Stacked bars for Company by branch, Feb 2024 to Jan 2025, from bottom to top in legend order: Branch 1, Branch 2, Branch 3. ' +
        'Reported totals differ from the breakdown in 1 month: May 2024.',
    );
    expect(describeChart(modelFor('Anna Blackwood'))).toBe(
      'Stacked bars for Anna Blackwood by acquisition channel, Feb 2024 to Jan 2025, from bottom to top in legend order: Existing clients, New organic, New paid. ' +
        'Reported totals differ from the breakdown in 5 months: May 2024, Jun 2024, Jul 2024, Aug 2024, Sep 2024.',
    );
    expect(describeChart(modelFor('James Walker'))).toBe(
      'James Walker has no breakdown, so each bar shows its own monthly total, Feb 2024 to Jan 2025.',
    );
  });

  it('says so when the breakdown matches every month', () => {
    const matching: ClientNode = {
      id: 'p',
      name: 'Parent',
      kind: 'branch',
      values: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
      children: [{ id: 'c', name: 'Child', kind: 'employee', values: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] }],
    };
    expect(describeChart(buildChartModel(matching, matching))).toBe(
      'Stacked bars for Parent by adviser, Feb 2024 to Jan 2025, from bottom to top in legend order: Child. The breakdown matches the reported totals in every month.',
    );
  });
});

describe('signed differences (reported total minus breakdown)', () => {
  it('match the seven known discrepancies, in both directions, and are 0 elsewhere', () => {
    const differences = (scope: string) =>
      modelFor(scope)
        .months.filter((month) => month.differs)
        .map((month) => `${month.label} ${String(month.stackedTotal)} ${String(month.reportedTotal)} ${formatSignedDifference(month.difference)}`);

    expect(differences('Company')).toStrictEqual(['May 2024 279 301 +22']);
    expect(differences('Branch 1')).toStrictEqual(['Aug 2024 216 214 \u22122']);
    expect(differences('Anna Blackwood')).toStrictEqual([
      'May 2024 30 31 +1',
      'Jun 2024 33 32 \u22121',
      'Jul 2024 35 34 \u22121',
      'Aug 2024 36 38 +2',
      'Sep 2024 28 27 \u22121',
    ]);
    expect(modelFor('Company').months.filter((month) => !month.differs).every((month) => month.difference === 0)).toBe(true);
  });

  it('formats the sign and explains the direction', () => {
    expect([formatSignedDifference(22), formatSignedDifference(-2), formatSignedDifference(0)]).toStrictEqual(['+22', '\u22122', '0']);
    const company = modelFor('Company');
    const branch1 = modelFor('Branch 1');
    const may = company.months[3];
    const aug = branch1.months[6];
    const jun = company.months[4];
    if (may === undefined || aug === undefined || jun === undefined) throw new Error('Missing month');
    expect(explainDifference(may)).toBe('The reported total is 22 higher than the sum of the breakdown.');
    expect(explainDifference(aug)).toBe('The reported total is 2 lower than the sum of the breakdown.');
    expect(explainDifference(jun)).toBe('The reported total matches the sum of the breakdown.');
  });
});
