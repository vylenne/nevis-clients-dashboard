// Chart tooltip interaction against the production build: hoverable (WCAG 1.4.13), never from
// the value axis, dismissed when its month scrolls away or the scope changes, and touch-friendly.
import { expect, test, type Locator, type Page } from '@playwright/test';

const chart = (page: Page) => page.getByRole('figure');
const tooltip = (page: Page) => chart(page).locator('[data-tooltip-month]');
const chartRegion = (page: Page) => page.getByRole('region', { name: /^Clients per month:/ });
const selectRow = (page: Page, name: string) => page.getByRole('button', { name: `Show ${name} in chart` });
const disclosure = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) throw new Error('Element has no box');
  return found;
}

/** Moves the mouse onto a month's column, low on the plot (below any open tooltip). */
async function hoverMonth(page: Page, month: string) {
  const slot = await box(chart(page).locator(`[data-month-slot="${month}"]`));
  const plot = await box(chart(page).locator('svg').first());
  await page.mouse.move(slot.x + slot.width / 2, plot.y + plot.height * 0.9);
  await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', month);
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the tooltip is hoverable: moving onto it keeps it, and other months switch at once', async ({ page }) => {
    await page.goto('/');
    await hoverMonth(page, '2024-05');
    const tip = await box(tooltip(page));
    const slot = await box(chart(page).locator('[data-month-slot="2024-05"]'));

    // Straight across the gap, at the tooltip's height.
    await page.mouse.move(slot.x + slot.width - 2, tip.y + 40);
    await page.mouse.move(tip.x + tip.width / 2, tip.y + 40, { steps: 12 });
    await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', '2024-05');

    // Resting on the tooltip, which covers June's column, does not switch to June.
    await page.mouse.move(tip.x + tip.width / 2, tip.y + tip.height / 2, { steps: 4 });
    await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', '2024-05');

    await expect(tooltip(page)).toContainText('Difference+22');

    // Leaving the tooltip for the page closes it.
    await page.mouse.move(tip.x + tip.width / 2, 20, { steps: 5 });
    await expect(tooltip(page)).toHaveCount(0);

    // Hovering another month switches to it at once.
    await hoverMonth(page, '2024-05');
    await hoverMonth(page, '2024-06');
    await hoverMonth(page, '2024-02');
  });

  test('the value axis never activates a month', async ({ page }) => {
    await page.goto('/');
    const axis = await box(chart(page).locator('[data-y-axis]'));
    await page.mouse.move(axis.x + axis.width / 2, axis.y + axis.height / 2);
    await page.waitForTimeout(100);
    await expect(tooltip(page)).toHaveCount(0);
  });

  test('a change of chart scope closes the tooltip, including the selection fallback', async ({ page }) => {
    await page.goto('/');
    await hoverMonth(page, '2024-05');

    // Select Branch 1 from the keyboard while the pointer stays over the chart.
    await selectRow(page, 'Branch 1').focus();
    await page.keyboard.press('Enter');
    await expect(chart(page)).toHaveAccessibleName('Clients per month: Branch 1');
    await expect(tooltip(page)).toHaveCount(0);

    // Going straight back to Company does not bring back its earlier tooltip.
    await selectRow(page, 'Company').focus();
    await page.keyboard.press('Enter');
    await expect(chart(page)).toHaveAccessibleName('Clients per month: Company');
    await expect(tooltip(page)).toHaveCount(0);
    await selectRow(page, 'Branch 1').focus();
    await page.keyboard.press('Enter');

    // Fallback: Anna selected, then Branch 1 collapsed from the keyboard.
    await disclosure(page, 'Branch 1').focus();
    await page.keyboard.press('Space');
    await selectRow(page, 'Anna Blackwood').focus();
    await page.keyboard.press('Enter');
    await expect(chart(page)).toHaveAccessibleName('Clients per month: Anna Blackwood');
    await hoverMonth(page, '2024-06');
    await disclosure(page, 'Branch 1').focus();
    await page.keyboard.press('Space');
    await expect(chart(page)).toHaveAccessibleName('Clients per month: Branch 1');
    await expect(tooltip(page)).toHaveCount(0);

    // Returning to an earlier scope does not bring back an old tooltip.
    await selectRow(page, 'Company').focus();
    await page.keyboard.press('Enter');
    await expect(tooltip(page)).toHaveCount(0);
  });
});

test.describe('375px', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('the tooltip closes once its month is scrolled fully out of the visible plot', async ({ page }) => {
    await page.goto('/');
    await chartRegion(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', '2024-02');

    // Partly scrolled: February is still visible, so the tooltip stays (and follows it).
    await chartRegion(page).evaluate((region) => {
      region.scrollLeft = 20;
    });
    await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', '2024-02');

    // Scrolled behind the axis and beyond: closed.
    await chartRegion(page).evaluate((region) => {
      region.scrollLeft = region.scrollWidth;
    });
    await expect(tooltip(page)).toHaveCount(0);
  });

  test('a month scrolled under the value axis is not activated by hovering the axis', async ({ page }) => {
    await page.goto('/');
    await chartRegion(page).evaluate((region) => {
      region.scrollLeft = 30; // February now runs underneath the sticky axis
    });
    const axis = await box(chart(page).locator('[data-y-axis]'));
    await page.mouse.move(axis.x + axis.width - 4, axis.y + axis.height * 0.8);
    await page.waitForTimeout(100);
    await expect(tooltip(page)).toHaveCount(0);
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('a tap opens a month; a swipe scrolls without leaving a tooltip open', async ({ page }) => {
    await page.goto('/');
    const slot = await box(chart(page).locator('[data-month-slot="2024-03"]'));
    const plot = await box(chart(page).locator('svg').first());

    await page.touchscreen.tap(slot.x + slot.width / 2, plot.y + plot.height * 0.8);
    await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', '2024-03');

    // A real touch swipe on the chart: it scrolls and closes the tooltip without opening another.
    const region = await box(chartRegion(page));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.synthesizeScrollGesture', {
      x: Math.round(region.x + region.width * 0.7),
      y: Math.round(plot.y + plot.height * 0.8),
      xDistance: -220,
      yDistance: 0,
      gestureSourceType: 'touch',
      speed: 800,
    });
    await expect.poll(() => chartRegion(page).evaluate((element) => element.scrollLeft)).toBeGreaterThan(100);
    await page.waitForTimeout(200);
    await expect(tooltip(page)).toHaveCount(0);

    // A swipe that starts on a month never opens it.
    await cdp.send('Input.synthesizeScrollGesture', {
      x: Math.round(region.x + region.width * 0.6),
      y: Math.round(plot.y + plot.height * 0.8),
      xDistance: 150,
      yDistance: 0,
      gestureSourceType: 'touch',
      speed: 800,
    });
    await page.waitForTimeout(200);
    await expect(tooltip(page)).toHaveCount(0);

    // Tapping outside the chart closes a tooltip opened by a tap.
    const visibleSlot = await box(chart(page).locator('[data-month-slot="2024-04"]'));
    await page.touchscreen.tap(visibleSlot.x + visibleSlot.width / 2, plot.y + plot.height * 0.8);
    await expect(tooltip(page)).toHaveCount(1);
    await page.touchscreen.tap(20, 20);
    await expect(tooltip(page)).toHaveCount(0);
  });
});
