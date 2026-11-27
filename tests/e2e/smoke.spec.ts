// Phase 1 production smoke test: runs against `npm run build && npm start` (see playwright.config.ts).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const expectedFixtureFile = path.resolve(import.meta.dirname, '../fixtures/clients.expected.json');

test('serves the production client bundle and renders the page shell', async ({ page, request }) => {
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const html = await (await request.get('/')).text();
  expect(html, 'must be the built index.html, not the Vite dev entry').not.toContain('/src/main.tsx');
  expect(html).toMatch(/\/assets\/index-[\w-]+\.js/);

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible();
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
