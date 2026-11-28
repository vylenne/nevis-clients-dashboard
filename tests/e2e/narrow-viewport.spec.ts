// The table at 375 CSS px: no page-level horizontal overflow; months reachable by scrolling the
// table's own (keyboard-focusable) container while the name column stays visible.
import { expect, test } from '@playwright/test';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';

test.use({ viewport: { width: 375, height: 812 } });

test('keeps horizontal overflow inside the table at 375px', async ({ page }) => {
  await page.goto('/');
  const region = page.getByRole('region', { name: TABLE_NAME });
  await expect(region).toBeVisible();

  // Deepest rows open: the widest name column the data can produce.
  await page.getByRole('button', { name: 'Branch 1' }).click();
  await page.getByRole('button', { name: 'Anna Blackwood' }).click();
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
  await expect(page.getByRole('button', { name: 'Anna Blackwood' })).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(0);
});

test('reaches the last month with pointer scrolling and keeps 24px disclosure targets at 375px', async ({ page }) => {
  await page.goto('/');
  const region = page.getByRole('region', { name: TABLE_NAME });
  await expect(region).toBeVisible();
  await page.getByRole('button', { name: 'Branch 1' }).click();
  await page.getByRole('button', { name: 'Anna Blackwood' }).click();

  for (const name of ['Company', 'Branch 1', 'Anna Blackwood']) {
    const target = await page.getByRole('button', { name, exact: true }).boundingBox();
    expect(target?.width, name).toBeGreaterThanOrEqual(24);
    expect(target?.height, name).toBeGreaterThanOrEqual(24);
  }

  const lastMonth = page.getByRole('columnheader', { name: 'Jan 2025' });
  await expect(lastMonth).not.toBeInViewport();
  const box = await region.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(2000, 0);

  await expect(lastMonth).toBeInViewport();
  await expect(page.getByRole('rowheader', { name: /^New paid level 4 / })).toBeInViewport();
});
