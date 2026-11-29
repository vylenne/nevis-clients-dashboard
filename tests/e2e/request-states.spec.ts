// Error and retry in a real browser against the production build. Only the first
// /api/clients request is intercepted to fail; the retry goes to the real API.
import { expect, test } from '@playwright/test';

test('recovers from a failed request via keyboard retry', async ({ page }) => {
  let intercepted = 0;
  await page.route('**/api/clients', async (route) => {
    if (intercepted === 0) {
      intercepted += 1;
      await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Internal server error"}' });
      return;
    }
    await route.continue();
  });

  await page.goto('/');

  const heading = page.getByRole('heading', { level: 1, name: 'Clients' });
  const alert = page.getByRole('alert');
  await expect(heading).toBeVisible();
  await expect(alert).toContainText('Client data could not be loaded');
  await expect(alert).toContainText('The server could not provide the client data. Please try again.');
  await expect(alert).not.toContainText('500');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(
    page.getByRole('table', { name: 'Clients per month by company, branch, adviser and acquisition channel' }),
  ).toBeVisible();
  // The request status region comes first; the chart's scope-change region follows.
  await expect(page.getByRole('status').first()).toHaveText('Client data loaded.');
  await expect(alert).toHaveCount(0);
  await expect(heading).toBeFocused();
  expect(intercepted).toBe(1);
});
