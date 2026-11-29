// Chart journeys against the production build and the real API: default company scope,
// drill-down by row name (independent of expansion), hidden-selection fallback, discrepancy
// markers, chart/table consistency and accessibility scans.
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';
const NOTE = 'Reported totals differ from the available breakdown in some months. Dashed markers show the reported totals.';

test.use({ viewport: { width: 1440, height: 900 } });

const chart = (page: Page) => page.getByRole('figure');
const legend = (page: Page) => chart(page).getByRole('list', { name: 'Legend' }).getByRole('listitem');
const selectRow = (page: Page, name: string) => page.getByRole('button', { name: `Show ${name} in chart` });
const disclosure = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const bar = (page: Page, monthKey: string) => chart(page).locator(`[data-month="${monthKey}"]`);
const yLabels = (page: Page) => chart(page).locator('[aria-hidden="true"] span');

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
  const chartReported = await chart(page)
    .getByRole('table')
    .locator('tbody tr td:last-child')
    .allTextContents();
  expect(chartReported.map((text) => text.replace(' (differs)', ''))).toStrictEqual(tableValues);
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

  // Hovering a bar shows no tooltip.
  await bar(page, '2024-06').locator('rect[data-series]').first().hover();
  await expect(page.getByRole('tooltip')).toHaveCount(0);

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
      expect(cells, `${node.name} ${label}`).toStrictEqual([
        ...childValues.map(String),
        String(sum),
        differs ? `${String(reported)} (differs)` : String(reported),
      ]);
      if (differs) differing.push(`${node.name} ${label} ${String(reported)}`);
    }

    // One marker per differing month, at the table's (reported) value.
    const markers = await chart(page).locator('[data-reported]').evaluateAll((items) => items.map((item) => item.getAttribute('data-reported')));
    expect(markers).toStrictEqual(differing.filter((entry) => entry.startsWith(`${node.name} `)).map((entry) => entry.split(' ').at(-1)));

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
