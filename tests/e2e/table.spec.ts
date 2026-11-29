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

async function scanForViolations(page: Page) {
  // Scan the settled page: mid-animation, moving rows overlap and contrast cannot be computed.
  await waitForTableToSettle(page);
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

test('a click on the row toggles it and text selection does not', async ({ page }) => {
  await page.goto('/');
  const branch1 = page.getByRole('button', { name: 'Branch 1', exact: true });
  const branch1Values = row(page, 'Branch 1').getByRole('cell');

  // Drag-selecting values selects text (copyable) and does not toggle the row.
  const first = await branch1Values.nth(0).boundingBox();
  const third = await branch1Values.nth(2).boundingBox();
  if (first === null || third === null) throw new Error('No cell boxes');
  await page.mouse.move(first.x + 4, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(third.x + third.width - 2, third.y + third.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => document.getSelection()?.toString().replace(/\s+/g, ' ').trim())).toBe('147 157 166');
  await expect(branch1).toHaveAttribute('aria-expanded', 'false');

  // A plain click on a value cell expands the row without changing the chart scope.
  await branch1Values.nth(5).click();
  await expect(branch1).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Show Company in chart' })).toHaveAttribute('aria-pressed', 'true');
  await expect(branch1.locator('svg')).toHaveCSS('transition-duration', '0.3s');

  await branch1Values.nth(5).click();
  await expect(branch1).toHaveAttribute('aria-expanded', 'false');
  await expect(row(page, 'Anna Blackwood')).toHaveCount(0);
});

interface Frame {
  readonly height: number;
  readonly branch2: number;
  readonly anna: number | null;
  readonly annaInert: boolean | null;
}

/**
 * Clicks a disclosure button in the page and samples, every animation frame for `ms`, the table
 * region's height, the top of the Branch 2 row (below the group) and the Anna Blackwood row
 * (inside the group).
 */
async function sampleToggle(page: Page, button: string, ms: number) {
  return page.evaluate(
    async ({ button, ms }) => {
      const region = document.querySelector('main > [role="region"]');
      const table = region?.querySelector('table');
      if (!(region instanceof HTMLElement) || table === null || table === undefined) throw new Error('No table');
      const rowNamed = (name: string) =>
        Array.from(table.tBodies[0]?.rows ?? []).find((tr) => tr.cells[0]?.querySelector('[id]')?.textContent === name);
      const frame = (): Frame => {
        const anna = rowNamed('Anna Blackwood');
        return {
          height: region.getBoundingClientRect().height,
          // Cells carry the transforms; the <tr> box itself does not move.
          branch2: rowNamed('Branch 2')?.cells[0]?.getBoundingClientRect().top ?? Number.NaN,
          anna: anna?.cells[0]?.getBoundingClientRect().top ?? null,
          annaInert: anna === undefined ? null : anna.inert,
        };
      };
      const toggle = Array.from(table.querySelectorAll('button[aria-expanded]')).find(
        (candidate) => candidate.getAttribute('aria-labelledby') !== null && candidate.closest('th')?.querySelector('[id]')?.textContent === button,
      );
      if (!(toggle instanceof HTMLElement)) throw new Error(`No toggle for ${button}`);
      const before = frame();
      toggle.click();
      // React commits the update in a microtask, before the next paint.
      await Promise.resolve();
      await Promise.resolve();
      const afterClick = frame();
      const frames: Frame[] = [];
      const start = performance.now();
      while (performance.now() - start < ms) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        frames.push(frame());
      }
      return {
        before,
        afterClick,
        frames,
        leftovers: {
          animations: document.getAnimations().length,
          overflowStyle: region.style.overflowY,
          transformedCells: Array.from(table.querySelectorAll('td, th')).filter((cell) => getComputedStyle(cell).transform !== 'none').length,
          inertRows: Array.from(table.tBodies[0]?.rows ?? []).filter((tr) => tr.inert).length,
          naturalHeight: table.getBoundingClientRect().height,
        },
      };
    },
    { button, ms },
  );
}

const between = (value: number, a: number, b: number) => value > Math.min(a, b) + 1 && value < Math.max(a, b) - 1;

test('expanding and collapsing move the whole row group smoothly', async ({ page }) => {
  await page.goto('/');
  await expect(table(page)).toBeVisible();
  const GROUP = 5 * 56; // Branch 1's five adviser rows

  // Expand: the region grows and Branch 2 moves down together, in many small steps.
  const open = await sampleToggle(page, 'Branch 1', 450);
  const end = open.frames.at(-1);
  if (end === undefined) throw new Error('No frames');
  expect(end.height - open.before.height).toBeCloseTo(GROUP, 0);
  expect(end.branch2 - open.before.branch2).toBeCloseTo(GROUP, 0);
  // Right after the commit nothing has moved yet: the change is animated, not applied at once.
  expect(open.afterClick.height).toBeCloseTo(open.before.height, 0);
  expect(open.afterClick.branch2).toBeCloseTo(open.before.branch2, 0);
  const intermediate = open.frames.filter((f) => between(f.height, open.before.height, end.height));
  expect(intermediate.length).toBeGreaterThanOrEqual(5);
  for (const [index, f] of open.frames.entries()) {
    const previous = open.frames[index - 1] ?? open.afterClick;
    expect(f.height).toBeGreaterThanOrEqual(previous.height - 0.5);
    // One block: the rows below move exactly as much as the region grows.
    expect(Math.abs(f.height - open.before.height - (f.branch2 - open.before.branch2))).toBeLessThan(2);
    // The revealed rows stay in place; they are uncovered, not slid or faded.
    expect(f.anna).toBeCloseTo(end.anna ?? Number.NaN, 0);
  }
  expect(open.leftovers).toMatchObject({ animations: 0, overflowStyle: '', transformedCells: 0, inertRows: 0 });
  expect(end.height).toBeCloseTo(open.leftovers.naturalHeight, 0);

  // Collapse: the group leaves keyboard and screen-reader access at once, then closes smoothly.
  const close = await sampleToggle(page, 'Branch 1', 450);
  expect(close.afterClick.annaInert).toBe(true);
  await expect(page.getByRole('rowheader', { name: /^Anna Blackwood level / })).toHaveCount(0);
  const closed = close.frames.at(-1);
  if (closed === undefined) throw new Error('No frames');
  expect(close.before.height - closed.height).toBeCloseTo(GROUP, 0);
  expect(close.before.branch2 - closed.branch2).toBeCloseTo(GROUP, 0);
  expect(close.frames.filter((f) => between(f.branch2, close.before.branch2, closed.branch2)).length).toBeGreaterThanOrEqual(5);
  for (const [index, f] of close.frames.entries()) {
    const previous = close.frames[index - 1] ?? close.afterClick;
    expect(f.height).toBeLessThanOrEqual(previous.height + 0.5);
    expect(Math.abs(close.before.height - f.height - (close.before.branch2 - f.branch2))).toBeLessThan(2);
  }
  expect(closed.anna).toBeNull(); // removed once covered
  expect(close.leftovers).toMatchObject({ animations: 0, overflowStyle: '', transformedCells: 0, inertRows: 0 });
});

test('rapid toggling continues from the current position and leaves nothing behind', async ({ page }) => {
  await page.goto('/');
  await expect(table(page)).toBeVisible();

  const result = await page.evaluate(async () => {
    const region = document.querySelector('main > [role="region"]');
    const table = region?.querySelector('table');
    const toggle = table?.querySelector('tbody > tr:nth-child(2) button[aria-expanded]');
    if (!(region instanceof HTMLElement) || !(toggle instanceof HTMLElement) || table === null || table === undefined) {
      throw new Error('No Branch 1 toggle');
    }
    const branch2Top = () =>
      Array.from(table.tBodies[0]?.rows ?? [])
        .find((tr) => tr.cells[0]?.querySelector('[id]')?.textContent === 'Branch 2')
        ?.cells[0]?.getBoundingClientRect().top ?? Number.NaN;
    const heights: number[] = [region.getBoundingClientRect().height];
    const tops: number[] = [branch2Top()];
    const sample = () => {
      heights.push(region.getBoundingClientRect().height);
      tops.push(branch2Top());
    };
    const sampleFor = async (ms: number) => {
      const start = performance.now();
      while (performance.now() - start < ms) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        sample();
      }
    };
    for (let click = 0; click < 7; click += 1) {
      toggle.click();
      await Promise.resolve();
      await Promise.resolve();
      sample();
      await sampleFor(70);
    }
    await sampleFor(500);
    return {
      heights,
      tops,
      expanded: toggle.getAttribute('aria-expanded'),
      animations: document.getAnimations().length,
      transformedCells: Array.from(table.querySelectorAll('td, th')).filter((cell) => getComputedStyle(cell).transform !== 'none').length,
      inertRows: Array.from(table.tBodies[0]?.rows ?? []).filter((tr) => tr.inert).length,
      regionHeight: region.getBoundingClientRect().height,
      tableHeight: table.getBoundingClientRect().height,
    };
  });

  // No jump: interrupted animations restart from where they are (a jump would be ~280px).
  const largestStep = (values: readonly number[]) =>
    Math.max(...values.slice(1).map((value, index) => Math.abs(value - (values[index] ?? value))));
  expect(largestStep(result.heights)).toBeLessThan(140);
  expect(largestStep(result.tops)).toBeLessThan(140);
  expect(result).toMatchObject({ expanded: 'true', animations: 0, transformedCells: 0, inertRows: 0 });
  expect(result.regionHeight).toBeCloseTo(result.tableHeight, 0);
  await expect(table(page).getByRole('rowheader')).toHaveCount(9);
});

test('respects reduced motion: rows change at once and the chevron does not rotate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(table(page)).toBeVisible();
  const branch1 = page.getByRole('button', { name: 'Branch 1', exact: true });

  const open = await sampleToggle(page, 'Branch 1', 100);
  expect(open.afterClick.height - open.before.height).toBeCloseTo(5 * 56, 0);
  expect(open.afterClick.branch2 - open.before.branch2).toBeCloseTo(5 * 56, 0);
  expect(open.leftovers.animations).toBe(0);
  await expect(branch1.locator('svg')).toHaveCSS('transition-duration', '0s');

  const close = await sampleToggle(page, 'Branch 1', 100);
  expect(close.afterClick.anna).toBeNull();
  expect(close.before.height - close.afterClick.height).toBeCloseTo(5 * 56, 0);
});
