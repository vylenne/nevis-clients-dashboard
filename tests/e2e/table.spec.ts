// Main hierarchy-table journey against the production build and the real API (nothing mocked),
// plus automated accessibility scans of the initial and expanded states.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';

function table(page: Page): Locator {
  return page.getByRole('table', { name: TABLE_NAME });
}

/** The table row whose row header belongs to the node called `name`. */
function row(page: Page, name: string): Locator {
  return table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${name} level `) }) });
}

async function expectRowHeaders(page: Page, expected: readonly string[]): Promise<void> {
  const headers = table(page).getByRole('rowheader');
  await expect(headers).toHaveCount(expected.length);
  for (const [index, name] of expected.entries()) {
    await expect(headers.nth(index)).toHaveAccessibleName(name);
  }
}

async function scanForViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  // Guard against an empty scan passing vacuously.
  expect(results.passes.map((rule) => rule.id)).toEqual(expect.arrayContaining(['th-has-data-cells', 'button-name']));
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => node.target.join(' ')),
  }));
}

test('drills from the company down to acquisition channels and back', async ({ page }) => {
  await page.goto('/');

  // 1–2. Company and its branches.
  await expect(table(page)).toBeVisible();
  await expectRowHeaders(page, [
    'Company level 1 company',
    'Branch 1 level 2 branch, in Company',
    'Branch 2 level 2 branch, in Company',
    'Branch 3 level 2 branch, in Company',
  ]);
  await expect(row(page, 'Company').getByRole('cell')).toHaveText([
    '250', '267', '284', '301', '317', '334', '350', '250', '250', '250', '250', '350',
  ]);

  // 3–4. Expand Branch 1: five advisers with their own figures.
  const branch1 = page.getByRole('button', { name: 'Branch 1', exact: true });
  await expect(branch1).toHaveAttribute('aria-expanded', 'false');
  await branch1.click();
  await expect(branch1).toHaveAttribute('aria-expanded', 'true');
  await expectRowHeaders(page, [
    'Company level 1 company',
    'Branch 1 level 2 branch, in Company',
    'Anna Blackwood level 3 adviser, in Branch 1',
    'James Walker level 3 adviser, in Branch 1',
    'Maria Gutierrez level 3 adviser, in Branch 1',
    'Robert Chen level 3 adviser, in Branch 1',
    'Sarah Smith level 3 adviser, in Branch 1',
    'Branch 2 level 2 branch, in Company',
    'Branch 3 level 2 branch, in Company',
  ]);
  await expect(row(page, 'Maria Gutierrez').getByRole('cell')).toHaveText([
    '36', '39', '41', '22', '46', '48', '51', '35', '35', '35', '35', '52',
  ]);
  await expect(row(page, 'Robert Chen').getByRole('cell').nth(6)).toHaveText('58');
  await expect(row(page, 'Branch 1').getByRole('cell').nth(6)).toHaveText('214');

  // 5–6. Expand Anna Blackwood with the keyboard: three acquisition channels.
  const anna = page.getByRole('button', { name: 'Anna Blackwood', exact: true });
  await anna.focus();
  await page.keyboard.press('Enter');
  await expect(anna).toHaveAttribute('aria-expanded', 'true');
  await expect(anna).toBeFocused();
  for (const channel of ['Existing clients', 'New organic', 'New paid']) {
    await expect(table(page).getByRole('rowheader', { name: `${channel} level 4 acquisition channel, in Anna Blackwood` })).toBeVisible();
  }
  await expect(row(page, 'Existing clients').getByRole('cell')).toHaveText([
    '25', '25', '26', '28', '31', '32', '34', '25', '25', '25', '25', '34',
  ]);
  await expect(row(page, 'New organic').getByRole('cell')).toHaveText([
    '0', '1', '1', '1', '0', '2', '2', '1', '1', '1', '1', '2',
  ]);
  await expect(row(page, 'New paid').getByRole('cell')).toHaveText([
    '0', '0', '1', '1', '2', '1', '0', '2', '1', '1', '1', '2',
  ]);

  // 7. Collapse Branch 1 from the keyboard: all its descendants disappear, focus stays put.
  await branch1.focus();
  await page.keyboard.press('Space');
  await expect(branch1).toHaveAttribute('aria-expanded', 'false');
  await expect(branch1).toBeFocused();
  await expect(page.getByRole('button', { name: 'Anna Blackwood', exact: true })).toHaveCount(0);
  await expect(row(page, 'New paid')).toHaveCount(0);
  await expect(table(page).getByRole('rowheader')).toHaveCount(4);
});

test('has no automated accessibility violations in the initial and expanded states', async ({ page }) => {
  await page.goto('/');
  await expect(table(page)).toBeVisible();

  expect(await scanForViolations(page), 'initial state').toStrictEqual([]);

  await page.getByRole('button', { name: 'Branch 1', exact: true }).click();
  await page.getByRole('button', { name: 'Anna Blackwood', exact: true }).click();
  await expect(row(page, 'New paid')).toBeVisible();

  expect(await scanForViolations(page), 'Branch 1 and Anna Blackwood expanded').toStrictEqual([]);
});
