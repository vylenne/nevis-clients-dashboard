// The table at 375 CSS px: no page-level horizontal overflow; months reachable by scrolling the
// table's own (keyboard-focusable) container while the name column stays visible.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';

test.use({ viewport: { width: 375, height: 812 } });

test('keeps horizontal overflow inside the table at 375px', async ({ page }) => {
  await page.goto('/');
  const region = page.getByRole('region', { name: TABLE_NAME });
  await expect(region).toBeVisible();

  // Deepest rows open: the widest name column the data can produce.
  await page.getByRole('button', { name: 'Branch 1', exact: true }).click();
  await page.getByRole('button', { name: 'Anna Blackwood', exact: true }).click();
  const deepestRowHeader = page.getByRole('rowheader', { name: /^New paid level 4 / });
  await expect(deepestRowHeader).toBeVisible();

  const pageOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(pageOverflow, 'page must not scroll horizontally').toBeLessThanOrEqual(0);

  const scroller = await region.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(scroller.scrollWidth, 'months overflow inside the table container').toBeGreaterThan(scroller.clientWidth);

  const lastMonth = page.getByRole('columnheader', { name: 'Jan 2025' });
  await expect(lastMonth).not.toBeInViewport();

  // Scroll the table container with the keyboard only.
  await region.focus();
  await expect(region).toBeFocused();
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press('ArrowRight');
  }

  await expect(lastMonth).toBeInViewport();
  // The sticky name column remains on screen while scrolled.
  await expect(deepestRowHeader).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Anna Blackwood', exact: true })).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(0);
});

test('reaches the last month with pointer scrolling and keeps 24px disclosure targets at 375px', async ({ page }) => {
  await page.goto('/');
  const region = page.getByRole('region', { name: TABLE_NAME });
  await expect(region).toBeVisible();
  await page.getByRole('button', { name: 'Branch 1', exact: true }).click();
  await page.getByRole('button', { name: 'Anna Blackwood', exact: true }).click();

  for (const name of ['Company', 'Branch 1', 'Anna Blackwood']) {
    const target = await page.getByRole('button', { name, exact: true }).boundingBox();
    expect(target?.width, name).toBeGreaterThanOrEqual(24);
    expect(target?.height, name).toBeGreaterThanOrEqual(24);
  }

  const lastMonth = page.getByRole('columnheader', { name: 'Jan 2025' });
  await expect(lastMonth).not.toBeInViewport();
  // The table sits below the chart: bring its first rows on screen, then wheel over them.
  await page.getByRole('rowheader', { name: /^Company level 1 / }).scrollIntoViewIfNeeded();
  const box = await region.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) return;
  await page.mouse.move(box.x + box.width / 2, Math.max(box.y, 0) + 80);
  await page.mouse.wheel(2000, 0);

  await expect(lastMonth).toBeInViewport();
  // The sticky name column stays on screen.
  await expect(page.getByRole('rowheader', { name: /^Company level 1 / })).toBeInViewport();
});

test('scrolls the chart inside its own container at 375px, keeping the value axis in view', async ({ page }) => {
  await page.goto('/');
  const chartRegion = page.getByRole('region', { name: 'Clients per month: Company' });
  await expect(chartRegion).toBeVisible();

  const pageOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(pageOverflow, 'page must not scroll horizontally').toBeLessThanOrEqual(0);
  const overflow = await chartRegion.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow, 'bars overflow inside the chart container').toBeGreaterThan(0);

  // Bars stay readable rather than shrinking to fit.
  const firstBar = await chartRegion.locator('[data-month="2024-02"] rect[data-series]').first().boundingBox();
  expect(firstBar?.width).toBeGreaterThanOrEqual(40);

  // The legend wraps inside the panel.
  const figure = await page.getByRole('figure').boundingBox();
  const legend = await page.getByRole('list', { name: 'Legend' }).boundingBox();
  expect((legend?.x ?? 0) + (legend?.width ?? 0)).toBeLessThanOrEqual((figure?.x ?? 0) + (figure?.width ?? 0));

  const lastMonth = chartRegion.locator('li', { hasText: 'Jan 2025' });
  const zeroLabel = chartRegion.locator('span', { hasText: /^0$/ });
  await expect(lastMonth).not.toBeInViewport();

  await chartRegion.focus();
  await expect(chartRegion).toBeFocused();
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press('ArrowRight');
  }

  await expect(lastMonth).toBeInViewport();
  await expect(zeroLabel).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(0);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.passes.map((rule) => rule.id)).toEqual(expect.arrayContaining(['scrollable-region-focusable']));
  expect(results.violations.map((violation) => violation.id)).toStrictEqual([]);
});

test('keeps discrepancy labels and the tooltip readable while the chart scrolls at 375px', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Branch 1', exact: true }).click();
  await page.getByRole('button', { name: 'Show Anna Blackwood in chart' }).click();
  const region = page.getByRole('region', { name: 'Clients per month: Anna Blackwood' });
  const figure = page.getByRole('figure');
  await region.focus();

  // Step through the months with the keyboard; each differing month's label and the tooltip stay
  // inside the visible chart, to the right of the sticky value axis.
  const expected: Readonly<Record<string, string>> = {
    '2024-05': '+1',
    '2024-06': '−1',
    '2024-07': '−1',
    '2024-08': '+2',
    '2024-09': '−1',
  };
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press('ArrowRight');
    const month = await figure.locator('[data-tooltip-month]').getAttribute('data-tooltip-month');
    if (month === null) throw new Error('No tooltip');
    const regionBox = await region.boundingBox();
    const figureBox = await figure.boundingBox();
    const tip = await figure.locator('[data-tooltip-month]').boundingBox();
    if (regionBox === null || figureBox === null || tip === null) throw new Error('No layout');
    expect(tip.x).toBeGreaterThanOrEqual(figureBox.x);
    expect(tip.x + tip.width).toBeLessThanOrEqual(figureBox.x + figureBox.width + 0.5);

    const difference = expected[month];
    if (difference === undefined) continue;
    await expect(figure.locator('[data-tooltip-month]')).toContainText(`Difference${difference}`);
    const label = await figure.locator(`[data-reported-label="${month}"]`).boundingBox();
    if (label === null) throw new Error(`No label for ${month}`);
    expect(label.x).toBeGreaterThanOrEqual(regionBox.x + 40); // clear of the 40px value axis
    expect(label.x + label.width).toBeLessThanOrEqual(regionBox.x + regionBox.width);
  }

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(0);
});
