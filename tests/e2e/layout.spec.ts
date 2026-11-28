// Desktop layout and styling checks that protect behaviour rather than individual CSS values:
// the self-hosted font is what actually renders, the table fits the reference width, disclosure
// targets stay usable, and the sticky name column stays opaque.
import { expect, test, type Page } from '@playwright/test';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';

// The Figma prototype frame is 1440 CSS px wide.
test.use({ viewport: { width: 1440, height: 900 } });

async function openTable(page: Page) {
  await page.goto('/');
  const region = page.getByRole('region', { name: TABLE_NAME });
  await expect(region).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return region;
}

/** Font families Chromium actually used to render the first element matching `selector`. */
async function renderedFonts(page: Page, selector: string) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  await cdp.detach();
  return fonts.map((font) => ({ familyName: font.familyName, isCustomFont: font.isCustomFont }));
}

test('renders text with the self-hosted Inter font, not a system fallback', async ({ page, baseURL }) => {
  const fontRequests: string[] = [];
  const foreignRequests: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'font') fontRequests.push(request.url());
    if (baseURL !== undefined && !request.url().startsWith(baseURL)) foreignRequests.push(request.url());
  });

  await openTable(page);

  expect(foreignRequests, 'no runtime requests to other origins (fonts included)').toEqual([]);
  expect(fontRequests).toHaveLength(1);
  expect(fontRequests[0]).toMatch(/\/assets\/inter-latin-opsz-normal-[\w-]+\.woff2$/);

  // CDP reports fonts for an element's own text nodes, so target elements that contain text directly.
  const table = 'main > [role="region"]';
  for (const selector of [
    'h1',
    `${table} thead th:nth-child(2)`,
    `${table} tbody th button[aria-pressed] > span[id]`,
    `${table} tbody td`,
    'figure ul > li',
  ]) {
    expect(await renderedFonts(page, selector), selector).toEqual([{ familyName: 'Inter', isCustomFont: true }]);
  }
});

test('fits all twelve months at the desktop reference width with 56px rows', async ({ page }) => {
  const region = await openTable(page);

  const overflow = await region.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow, 'no horizontal scrolling at 1440px').toBeLessThanOrEqual(0);
  await expect(page.getByRole('columnheader', { name: 'Jan 2025' })).toBeInViewport({ ratio: 1 });

  const rowHeights = await page.getByRole('table', { name: TABLE_NAME }).getByRole('row').evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  expect(rowHeights).toEqual([56, 56, 56, 56, 56]);
});

test('disclosure and select buttons offer at least a 24px target; the chevron stays 16px', async ({ page }) => {
  await openTable(page);
  await page.getByRole('button', { name: 'Branch 1', exact: true }).click();

  for (const name of ['Company', 'Branch 2', 'Anna Blackwood', 'James Walker']) {
    const target = await page.getByRole('button', { name: `Show ${name} in chart` }).boundingBox();
    expect(target?.width, name).toBeGreaterThanOrEqual(24);
    expect(target?.height, name).toBeGreaterThanOrEqual(24);
  }

  for (const name of ['Company', 'Branch 1', 'Anna Blackwood']) {
    const button = page.getByRole('button', { name, exact: true });
    const target = await button.boundingBox();
    expect(target?.width, name).toBeGreaterThanOrEqual(24);
    expect(target?.height, name).toBeGreaterThanOrEqual(24);
    // Layout size, not the bounding box, which grows while the chevron rotates.
    const chevron = button.locator('svg');
    await expect(chevron).toHaveCSS('width', '16px');
    await expect(chevron).toHaveCSS('height', '16px');
  }
});

test('keeps the sticky name cells opaque, also while a row is hovered', async ({ page }) => {
  await openTable(page);
  // Branch 2 is neither selected (Company is the default chart scope) nor hovered.
  const branchRow = page.getByRole('row', { name: /^Branch 2 level 2 / });
  const header = branchRow.getByRole('rowheader');
  // Computed colours without an alpha component are fully opaque.
  await expect(header).toHaveCSS('background-color', 'color(srgb 1 1 1)');

  await branchRow.hover();
  // #141413 at 8% composited onto white (about 0.926 per channel) once the transition finishes.
  await expect(header).toHaveCSS('background-color', /^color\(srgb 0\.92\d* 0\.92\d* 0\.92\d*\)$/);
});
