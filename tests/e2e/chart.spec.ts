// Chart journeys against the production build and the real API: default company scope,
// drill-down by row name (independent of expansion), hidden-selection fallback, discrepancy
// markers, chart/table consistency and accessibility scans.
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';
const NOTE = 'Dashed markers and labels show reported totals where they differ from the sum of the breakdown.';

test.use({ viewport: { width: 1440, height: 900 } });

const chart = (page: Page) => page.getByRole('figure');
const legend = (page: Page) => chart(page).getByRole('list', { name: 'Legend' }).getByRole('listitem');
const selectRow = (page: Page, name: string) => page.getByRole('button', { name: `Show ${name} in chart` });
const disclosure = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const bar = (page: Page, monthKey: string) => chart(page).locator(`[data-month="${monthKey}"]`);
const yLabels = (page: Page) => chart(page).locator('[aria-hidden="true"] span:not([data-reported-label])');
const tooltip = (page: Page) => chart(page).locator('[data-tooltip-month]');

/** Waits until no expand/collapse motion is running (no inline transforms or height left). */
async function waitForTableToSettle(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const region = document.querySelector<HTMLElement>('main > [role="region"]');
        const moving = Array.from(document.querySelectorAll<HTMLElement>('main > [role="region"] td, main > [role="region"] th')).some(
          (cell) => cell.style.transform !== '',
        );
        return region !== null && region.style.height === '' && !moving;
      }),
    )
    .toBe(true);
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) throw new Error('Element has no box');
  return found;
}

/** Height of a month's whole stacked bar (union of its segments). */
async function barHeight(page: Page, monthKey: string): Promise<number> {
  const boxes = await bar(page, monthKey)
    .locator('rect[data-series]')
    .evaluateAll((rects) => rects.map((rect) => rect.getBoundingClientRect()));
  return Math.max(...boxes.map((b) => b.bottom)) - Math.min(...boxes.map((b) => b.top));
}

async function barTop(page: Page, monthKey: string): Promise<number> {
  const tops = await bar(page, monthKey)
    .locator('rect[data-series]')
    .evaluateAll((rects) => rects.map((rect) => rect.getBoundingClientRect().top));
  return Math.min(...tops);
}

async function markerY(page: Page, monthKey: string): Promise<number> {
  const marker = await box(bar(page, monthKey).locator('[data-reported]'));
  return marker.y + marker.height / 2;
}

test('shows the company split by branch, consistent with the table', async ({ page }) => {
  await page.goto('/');
  await expect(chart(page)).toHaveAccessibleName('Clients per month: Company');

  expect((await box(chart(page))).height).toBe(430);
  await expect(legend(page)).toHaveText(['Branch 1', 'Branch 2', 'Branch 3']);
  await expect(yLabels(page)).toHaveText(['0', '100', '200', '300', '400']);
  await expect(chart(page).locator('[data-month]')).toHaveCount(12);
  await expect(bar(page, '2024-02').locator('rect[data-series]')).toHaveCount(3);

  // Bar heights are proportional to the stacked values: Jan 2025 350 vs Feb 2024 250.
  expect((await barHeight(page, '2025-01')) / (await barHeight(page, '2024-02'))).toBeCloseTo(350 / 250, 1);

  // May: branches stack to 279; the dashed marker sits higher, at the reported 301.
  await expect(chart(page).locator('[data-reported]')).toHaveCount(1);
  expect(await markerY(page, '2024-05')).toBeLessThan(await barTop(page, '2024-05'));
  await expect(chart(page).getByText(NOTE)).toBeVisible();

  // The chart's reported totals are the company row of the table.
  const tableValues = await page
    .getByRole('table', { name: TABLE_NAME })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: /^Company level 1 / }) })
    .getByRole('cell')
    .allTextContents();
  // Data table columns: series…, sum of breakdown, reported total, difference.
  const chartReported = await chart(page)
    .getByRole('table')
    .locator('tbody tr td:nth-last-child(2)')
    .allTextContents();
  expect(chartReported).toStrictEqual(tableValues);
});

test('drills down by row name, independently of expansion, and falls back when hidden', async ({ page }) => {
  await page.goto('/');
  await expect(selectRow(page, 'Company')).toHaveAttribute('aria-pressed', 'true');

  // Branch 1 selected by its name: the table does not expand.
  await selectRow(page, 'Branch 1').click();
  await expect(chart(page)).toHaveAccessibleName('Clients per month: Branch 1');
  await expect(legend(page)).toHaveText(['Anna Blackwood', 'James Walker', 'Maria Gutierrez', 'Robert Chen', 'Sarah Smith']);
  await expect(disclosure(page, 'Branch 1')).toHaveAttribute('aria-expanded', 'false');
  await expect(yLabels(page)).toHaveText(['0', '50', '100', '150', '200', '250']);
  // Aug: advisers stack to 216 above the reported 214, so the marker lies inside the bar.
  await expect(chart(page).locator('[data-reported]')).toHaveCount(1);
  expect(await markerY(page, '2024-08')).toBeGreaterThan(await barTop(page, '2024-08'));

  // Expanding does not change the chart.
  await disclosure(page, 'Branch 1').click();
  await expect(chart(page)).toHaveAccessibleName('Clients per month: Branch 1');

  // Anna Blackwood selected from the keyboard: her three channels, five differing months.
  await selectRow(page, 'Anna Blackwood').focus();
  await page.keyboard.press('Enter');
  await expect(selectRow(page, 'Anna Blackwood')).toHaveAttribute('aria-pressed', 'true');
  await expect(legend(page)).toHaveText(['Existing clients', 'New organic', 'New paid']);
  await expect(chart(page).locator('[data-reported]')).toHaveCount(5);
  await expect(yLabels(page)).toHaveText(['0', '10', '20', '30', '40']);

  // Hovering a month shows its tooltip, here with a negative difference.
  await bar(page, '2024-06').locator('rect[data-series]').first().hover();
  await expect(tooltip(page)).toContainText('Sum of breakdown33Reported total32Difference\u22121');

  // Collapsing Branch 1 hides Anna: the chart falls back to Branch 1 and stays there.
  await disclosure(page, 'Branch 1').focus();
  await page.keyboard.press('Space');
  await expect(chart(page)).toHaveAccessibleName('Clients per month: Branch 1');
  await expect(selectRow(page, 'Branch 1')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(disclosure(page, 'Branch 1')).toHaveAttribute('aria-expanded', 'true');
  await expect(selectRow(page, 'Anna Blackwood')).toHaveAttribute('aria-pressed', 'false');
  await expect(chart(page)).toHaveAccessibleName('Clients per month: Branch 1');

  // A node without children: one series of its own values, no discrepancy note.
  await selectRow(page, 'James Walker').click();
  await expect(legend(page)).toHaveText(['James Walker']);
  await expect(chart(page).getByText(NOTE)).toHaveCount(0);
  await expect(chart(page).locator('[data-reported]')).toHaveCount(0);
});

test('has no automated accessibility violations for drilled-down chart scopes', async ({ page }) => {
  await page.goto('/');
  await selectRow(page, 'Branch 1').click();
  await disclosure(page, 'Branch 1').click();
  await selectRow(page, 'Anna Blackwood').click();
  await expect(legend(page)).toHaveText(['Existing clients', 'New organic', 'New paid']);
  // Scan the settled page: mid-animation, moving rows overlap and contrast cannot be computed.
  await waitForTableToSettle(page);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.passes.map((rule) => rule.id)).toEqual(
    expect.arrayContaining(['color-contrast', 'aria-hidden-focus', 'label-content-name-mismatch']),
  );
  expect(results.violations.map((violation) => violation.id)).toStrictEqual([]);
  // Contrast is checked for every text node, including the axis labels.
  expect(results.incomplete.map((rule) => rule.id)).toStrictEqual([]);
});

interface RawNode {
  readonly id: string;
  readonly name: string;
  readonly values: readonly number[];
  readonly branches?: readonly RawNode[];
  readonly employees?: readonly RawNode[];
  readonly channels?: readonly RawNode[];
}

const rawChildren = (node: RawNode): readonly RawNode[] => node.branches ?? node.employees ?? node.channels ?? [];

function rawNodes(node: RawNode): RawNode[] {
  return [node, ...rawChildren(node).flatMap(rawNodes)];
}

/** The seven parent/children mismatches found in the data audit, written out independently. */
const KNOWN_DISCREPANCIES = [
  'Company May 2024 301',
  'Branch 1 Aug 2024 214',
  'Anna Blackwood May 2024 31',
  'Anna Blackwood Jun 2024 32',
  'Anna Blackwood Jul 2024 34',
  'Anna Blackwood Aug 2024 38',
  'Anna Blackwood Sep 2024 27',
];
const CANONICAL_CHANNEL_COLORS: Readonly<Record<string, string>> = {
  'Existing clients': 'rgb(178, 157, 248)',
  'New organic': 'rgb(244, 190, 180)',
  'New paid': 'rgb(167, 94, 110)',
};

test('every node and month: the table matches the source and every chart scope matches its node', async ({ page }) => {
  // The independently kept copy of the original payload (not the served file).
  const source = JSON.parse(readFileSync('tests/fixtures/clients.expected.json', 'utf8')) as RawNode;
  const nodes = rawNodes(source);
  expect(nodes).toHaveLength(12);

  await page.goto('/');
  await disclosure(page, 'Branch 1').click();
  await disclosure(page, 'Anna Blackwood').click();
  const table = page.getByRole('table', { name: TABLE_NAME });
  await expect(table.getByRole('rowheader')).toHaveCount(12);

  const differing: string[] = [];
  const colorOf = new Map<string, string>();
  for (const node of nodes) {
    // Table: the node's own values, exactly as supplied.
    const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${node.name} level `) }) });
    await expect(row.getByRole('cell')).toHaveText(node.values.map(String));

    // Chart: immediate children, or the node itself when it has none.
    await selectRow(page, node.name).click();
    await expect(chart(page)).toHaveAccessibleName(`Clients per month: ${node.name}`);
    const series = rawChildren(node).length > 0 ? rawChildren(node) : [node];
    await expect(legend(page)).toHaveText(series.map((item) => item.name));

    const dataRows = chart(page).getByRole('table').locator('tbody tr');
    await expect(dataRows).toHaveCount(12);
    for (let month = 0; month < 12; month += 1) {
      const cells = await dataRows.nth(month).getByRole('cell').allTextContents();
      const label = (await dataRows.nth(month).getByRole('rowheader').textContent()) ?? '';
      const childValues = series.map((item) => item.values[month] ?? Number.NaN);
      if (rawChildren(node).length === 0) {
        expect(cells, `${node.name} ${label}`).toStrictEqual(childValues.map(String));
        continue;
      }
      const sum = childValues.reduce((total, value) => total + value, 0);
      const reported = node.values[month] ?? Number.NaN;
      const differs = sum !== reported;
      const difference = reported - sum;
      expect(cells, `${node.name} ${label}`).toStrictEqual([
        ...childValues.map(String),
        String(sum),
        String(reported),
        difference > 0 ? `+${String(difference)}` : difference < 0 ? `\u2212${String(-difference)}` : '0',
      ]);
      if (differs) differing.push(`${node.name} ${label} ${String(reported)}`);
    }

    // One marker and one label per differing month, both at the table's (reported) value.
    const expectedReported = differing.filter((entry) => entry.startsWith(`${node.name} `)).map((entry) => entry.split(' ').at(-1));
    const markers = await chart(page).locator('[data-reported]').evaluateAll((items) => items.map((item) => item.getAttribute('data-reported')));
    expect(markers).toStrictEqual(expectedReported);
    await expect(chart(page).locator('[data-reported-label]')).toHaveText(expectedReported.map(String));

    // The axis covers both the stacked totals and the reported totals.
    const top = Number((await yLabels(page).last().textContent()) ?? Number.NaN);
    const stacked = node.values.map((_, month) => series.reduce((total, item) => total + (item.values[month] ?? 0), 0));
    expect(top).toBeGreaterThanOrEqual(Math.max(...stacked, ...node.values));

    // Each node keeps one colour in every chart; channels keep the Figma colours.
    const swatches = await legend(page).locator('span').evaluateAll((items) => items.map((item) => getComputedStyle(item).backgroundColor));
    series.forEach((item, index) => {
      const color = swatches[index] ?? '';
      expect(colorOf.get(item.id) ?? color, `${item.name} in ${node.name}`).toBe(color);
      colorOf.set(item.id, color);
      const canonical = CANONICAL_CHANNEL_COLORS[item.name];
      if (canonical !== undefined) expect(color, item.name).toBe(canonical);
    });
  }

  expect(differing).toStrictEqual(KNOWN_DISCREPANCIES);
});

/** The seven parent/children mismatches, with breakdown, reported total and signed difference. */
const DISCREPANCIES = [
  { scope: 'Company', month: '2024-05', label: 'May 2024', sum: 279, reported: 301, difference: '+22', direction: '22 higher' },
  { scope: 'Branch 1', month: '2024-08', label: 'Aug 2024', sum: 216, reported: 214, difference: '−2', direction: '2 lower' },
  { scope: 'Anna Blackwood', month: '2024-05', label: 'May 2024', sum: 30, reported: 31, difference: '+1', direction: '1 higher' },
  { scope: 'Anna Blackwood', month: '2024-06', label: 'Jun 2024', sum: 33, reported: 32, difference: '−1', direction: '1 lower' },
  { scope: 'Anna Blackwood', month: '2024-07', label: 'Jul 2024', sum: 35, reported: 34, difference: '−1', direction: '1 lower' },
  { scope: 'Anna Blackwood', month: '2024-08', label: 'Aug 2024', sum: 36, reported: 38, difference: '+2', direction: '2 higher' },
  { scope: 'Anna Blackwood', month: '2024-09', label: 'Sep 2024', sum: 28, reported: 27, difference: '−1', direction: '1 lower' },
] as const;

test('labels and tooltips show all seven discrepancies with signed differences', async ({ page }) => {
  await page.goto('/');
  await disclosure(page, 'Branch 1').click();

  for (const scope of ['Company', 'Branch 1', 'Anna Blackwood'] as const) {
    if (scope !== 'Company') await selectRow(page, scope).click();
    await expect(chart(page)).toHaveAccessibleName(`Clients per month: ${scope}`);
    const expected = DISCREPANCIES.filter((item) => item.scope === scope);
    const labels = chart(page).locator('[data-reported-label]');
    await expect(labels).toHaveText(expected.map((item) => String(item.reported)));

    const plot = await box(chart(page).locator('svg').first());
    const labelBoxes = await labels.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON() as DOMRect));
    for (const [index, item] of expected.entries()) {
      const label = labelBoxes[index];
      if (label === undefined) throw new Error('Missing label');
      // Inside the plot, above the higher of marker and bar (or held just below the plot's top edge).
      expect(label.top).toBeGreaterThanOrEqual(plot.y - 0.5);
      expect(label.bottom).toBeLessThanOrEqual(Math.max(await markerY(page, item.month), plot.y + 20) + 0.5);
      expect(label.bottom).toBeLessThanOrEqual(Math.max(await barTop(page, item.month), plot.y + 20) + 0.5);
      // Centred on its own month, clear of its neighbours.
      const slot = await box(chart(page).locator(`[data-month-slot="${item.month}"]`));
      expect(label.left).toBeGreaterThanOrEqual(slot.x);
      expect(label.right).toBeLessThanOrEqual(slot.x + slot.width);

      // Hovering the month (low on its column, below any open tooltip) shows the breakdown, the
      // reported total and the signed difference.
      await page.mouse.move(slot.x + slot.width / 2, plot.y + plot.height * 0.92);
      await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', item.month);
      await expect(tooltip(page)).toContainText(
        `Sum of breakdown${String(item.sum)}Reported total${String(item.reported)}Difference${item.difference}`,
      );
      await expect(tooltip(page)).toContainText(`The reported total is ${item.direction} than the sum of the breakdown.`);
      const panel = await box(chart(page));
      const tip = await box(tooltip(page));
      expect(tip.x).toBeGreaterThanOrEqual(panel.x);
      expect(tip.x + tip.width).toBeLessThanOrEqual(panel.x + panel.width);
    }
    await page.mouse.move(0, 0);
    await expect(tooltip(page)).toHaveCount(0);
  }

  // A month without a discrepancy shows a plain total and no difference.
  await selectRow(page, 'Company').click();
  const june = await box(chart(page).locator('[data-month-slot="2024-06"]'));
  await page.mouse.move(june.x + june.width / 2, june.y - 100);
  await expect(tooltip(page)).toContainText('Total317');
  await expect(tooltip(page)).not.toContainText('Difference');
  await page.keyboard.press('Escape');
  await expect(tooltip(page)).toHaveCount(0);
});
