// Production smoke tests: run against `npm run build && npm start` (see playwright.config.ts).
// The API is real here; nothing is intercepted.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const expectedFixtureFile = path.resolve(import.meta.dirname, '../fixtures/clients.expected.json');
const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';

test('serves the production client bundle, which loads the client data from the real API', async ({
  page,
  request,
}) => {
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const html = await (await request.get('/')).text();
  expect(html, 'must be the built index.html, not the Vite dev entry').not.toContain('/src/main.tsx');
  expect(html).toMatch(/\/assets\/index-[\w-]+\.js/);

  const apiResponse = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/clients');
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible();
  expect((await apiResponse).status()).toBe(200);
  const table = page.getByRole('table', { name: TABLE_NAME });
  await expect(table).toBeVisible();
  await expect(table.getByRole('rowheader', { name: /^Company level 1 company$/ })).toBeVisible();
  // The request status region comes first; the chart's scope-change region follows.
  await expect(page.getByRole('status').first()).toHaveText('Client data loaded.');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(pageErrors).toStrictEqual([]);
});

test('GET /api/clients returns the supplied payload unchanged', async ({ request }) => {
  const expected: unknown = JSON.parse(await readFile(expectedFixtureFile, 'utf8'));

  const response = await request.get('/api/clients');

  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('application/json; charset=utf-8');
  expect(await response.json()).toStrictEqual(expected);
});

test('unknown API paths return JSON 404 instead of the page shell', async ({ request }) => {
  const response = await request.get('/api/does-not-exist');

  expect(response.status()).toBe(404);
  expect(await response.json()).toStrictEqual({ error: 'Not found' });
});

test('serves the SVG favicon linked from the page', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg');
  const response = await request.get('/favicon.svg');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/svg+xml');
});
