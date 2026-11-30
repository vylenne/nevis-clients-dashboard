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

/**
 * A one-finger horizontal swipe through the browser's touch input (CDP `Input.dispatchTouchEvent`,
 * the path Playwright's own `tap` uses), so the browser scrolls natively. The experimental
 * `Input.synthesizeScrollGesture` is avoided: its touch gestures did not scroll in headless Chromium
 * on Linux CI. This path scrolls in headless Chromium on macOS; Linux is expected to behave the
 * same (Playwright's tap uses it successfully there) but is not yet confirmed by CI.
 */
async function touchSwipe(page: Page, start: { x: number; y: number }, distanceX: number) {
  // The swipe must start on the chart itself, not on the tooltip or anything else above it.
  const target = await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    return {
      inChart: Boolean(element?.closest('figure [role="region"]')),
      onTooltip: Boolean(element?.closest('[data-tooltip-month]')),
    };
  }, start);
  expect(target).toStrictEqual({ inChart: true, onTooltip: false });

  const cdp = await page.context().newCDPSession(page);
  const touch = (x: number) => [{ x, y: start.y, id: 1 }];
  const steps = 10;
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touch(start.x) });
    for (let step = 1; step <= steps; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touch(start.x + (distanceX * step) / steps) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}

/** Waits until the chart's scroll position (including momentum after a swipe) stops changing. */
async function waitForScrollToSettle(page: Page) {
  await expect
    .poll(async () =>
      chartRegion(page).evaluate(
        (element) =>
          new Promise<boolean>((resolve) => {
            const before = element.scrollLeft;
            window.setTimeout(() => {
              resolve(element.scrollLeft === before);
            }, 150);
          }),
      ),
    )
    .toBe(true);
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

    // A real touch swipe on the chart: the browser scrolls it natively and the tooltip closes,
    // without another one opening.
    const region = await box(chartRegion(page));
    const swipeY = plot.y + plot.height * 0.8;
    await touchSwipe(page, { x: region.x + region.width * 0.7, y: swipeY }, -220);
    await expect.poll(() => chartRegion(page).evaluate((element) => element.scrollLeft)).toBeGreaterThan(100);
    await waitForScrollToSettle(page);
    await expect(tooltip(page)).toHaveCount(0);

    // A swipe that starts on a month scrolls back and never opens it.
    const scrolledLeft = await chartRegion(page).evaluate((element) => element.scrollLeft);
    await touchSwipe(page, { x: region.x + region.width * 0.6, y: swipeY }, 150);
    await expect.poll(() => chartRegion(page).evaluate((element) => element.scrollLeft)).toBeLessThan(scrolledLeft);
    await waitForScrollToSettle(page);
    await expect(tooltip(page)).toHaveCount(0);

    // Tapping a month that is in view after the swipes opens it (how far a swipe's momentum
    // scrolls varies, so the month is chosen by what is visible, not fixed); tapping outside the
    // chart closes it.
    const axis = await box(chart(page).locator('[data-y-axis]'));
    const visible = await chart(page)
      .locator('[data-month-slot]')
      .evaluateAll(
        (slots, bounds) =>
          slots
            .map((slot) => ({ month: slot.getAttribute('data-month-slot'), rect: slot.getBoundingClientRect() }))
            .find(({ rect }) => rect.left >= bounds.left && rect.right <= bounds.right),
        { left: axis.x + axis.width, right: region.x + region.width },
      );
    if (visible?.month === undefined || visible.month === null) throw new Error('No month fully in view');
    await page.touchscreen.tap(visible.rect.left + visible.rect.width / 2, swipeY);
    await expect(tooltip(page)).toHaveAttribute('data-tooltip-month', visible.month);
    await page.touchscreen.tap(20, 20);
    await expect(tooltip(page)).toHaveCount(0);
  });
});
