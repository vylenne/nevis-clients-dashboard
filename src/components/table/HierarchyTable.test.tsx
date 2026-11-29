import { fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { okResponse } from '../../../tests/helpers/controllableFetch';
import type { ClientNode } from '../../domain/tree';
import { visibleRows } from '../../domain/visibleRows';
import { Dashboard } from '../dashboard/Dashboard';
import { HierarchyTable } from './HierarchyTable';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';

/** Renders the real dashboard with the original payload and waits for the table. */
async function renderLoadedTable() {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(okResponse())),
  );
  const user = userEvent.setup();
  render(<Dashboard />);
  const table = await screen.findByRole('table', { name: TABLE_NAME });
  return { user, table };
}

/** Accessible names of all elements with `role` in DOM order (what assistive technology gets). */
function accessibleNames(container: HTMLElement, role: 'rowheader' | 'button'): string[] {
  const names: string[] = [];
  within(container).queryAllByRole(role, {
    name: (accessibleName) => {
      names.push(accessibleName);
      return true;
    },
  });
  return names;
}

function rowHeaders(table: HTMLElement): string[] {
  return accessibleNames(table, 'rowheader');
}

/** The 12 value cells of the row whose header is for the node called `name`. */
function valuesOf(table: HTMLElement, name: string): string[] {
  const row = within(table)
    .getAllByRole('row')
    .find(
      (candidate) =>
        within(candidate).queryByRole('rowheader', { name: (header) => header.startsWith(`${name} level `) }) !==
        null,
    );
  if (row === undefined) throw new Error(`No visible row for ${name}`);
  return within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent);
}

/** The visible row whose header is for the node called `name`. */
function rowOf(table: HTMLElement, name: string): HTMLElement {
  const row = within(table)
    .getAllByRole('row')
    .find((candidate) => within(candidate).queryByRole('rowheader', { name: (header) => header.startsWith(`${name} level `) }) !== null);
  if (row === undefined) throw new Error(`No visible row for ${name}`);
  return row;
}

function disclosure(name: string) {
  return screen.getByRole('button', { name });
}

function selectButton(name: string) {
  return screen.getByRole('button', { name: `Show ${name} in chart` });
}

describe('HierarchyTable in the dashboard', () => {
  it('has a name column and the 12 months in chronological order', async () => {
    const { table } = await renderLoadedTable();

    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toStrictEqual([
      'Name',
      'Feb 2024',
      'Mar 2024',
      'Apr 2024',
      'May 2024',
      'Jun 2024',
      'Jul 2024',
      'Aug 2024',
      'Sep 2024',
      'Oct 2024',
      'Nov 2024',
      'Dec 2024',
      'Jan 2025',
    ]);
  });

  it('initially shows the expanded company and its three collapsed branches', async () => {
    const { table } = await renderLoadedTable();

    expect(rowHeaders(table)).toStrictEqual([
      'Company level 1 company',
      'Branch 1 level 2 branch, in Company',
      'Branch 2 level 2 branch, in Company',
      'Branch 3 level 2 branch, in Company',
    ]);
    expect(disclosure('Company')).toHaveAttribute('aria-expanded', 'true');
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'false');
    expect(valuesOf(table, 'Company')).toStrictEqual([
      '250', '267', '284', '301', '317', '334', '350', '250', '250', '250', '250', '350',
    ]);
    expect(valuesOf(table, 'Branch 2')).toStrictEqual([
      '76', '80', '84', '87', '90', '92', '94', '75', '75', '75', '75', '91',
    ]);
  });

  it('offers no disclosure control on nodes without children, but lets every row be selected', async () => {
    const { user, table } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));
    await user.click(disclosure('Anna Blackwood'));

    // Disclosure buttons and select buttons, in DOM order.
    expect(accessibleNames(table, 'button')).toStrictEqual([
      'Company',
      'Show Company in chart',
      'Branch 1',
      'Show Branch 1 in chart',
      'Anna Blackwood',
      'Show Anna Blackwood in chart',
      'Show Existing clients in chart',
      'Show New organic in chart',
      'Show New paid in chart',
      'Show James Walker in chart',
      'Show Maria Gutierrez in chart',
      'Show Robert Chen in chart',
      'Show Sarah Smith in chart',
      'Show Branch 2 in chart',
      'Show Branch 3 in chart',
    ]);
    for (const leaf of ['Branch 2', 'Branch 3', 'James Walker', 'Sarah Smith', 'Existing clients', 'New paid']) {
      expect(screen.queryByRole('button', { name: leaf })).not.toBeInTheDocument();
      expect(selectButton(leaf)).not.toHaveAttribute('aria-expanded');
    }
  });

  it('expands Branch 1 to show its five advisers with their own values', async () => {
    const { user, table } = await renderLoadedTable();

    await user.click(disclosure('Branch 1'));

    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'true');
    expect(rowHeaders(table)).toStrictEqual([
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
    expect(valuesOf(table, 'Maria Gutierrez')).toStrictEqual([
      '36', '39', '41', '22', '46', '48', '51', '35', '35', '35', '35', '52',
    ]);
    // Known discrepancy, shown as supplied: Branch 1 Aug 214 vs advisers 38+16+51+58+53 = 216.
    expect(valuesOf(table, 'Branch 1')[6]).toBe('214');
    expect(['Anna Blackwood', 'James Walker', 'Maria Gutierrez', 'Robert Chen', 'Sarah Smith'].map((name) => valuesOf(table, name)[6])).toStrictEqual(
      ['38', '16', '51', '58', '53'],
    );
  });

  it('expands and collapses Anna Blackwood from the keyboard (Enter, then Space)', async () => {
    const { user, table } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));

    disclosure('Anna Blackwood').focus();
    await user.keyboard('{Enter}');

    expect(disclosure('Anna Blackwood')).toHaveAttribute('aria-expanded', 'true');
    expect(disclosure('Anna Blackwood')).toHaveFocus();
    expect(rowHeaders(table).slice(2, 6)).toStrictEqual([
      'Anna Blackwood level 3 adviser, in Branch 1',
      'Existing clients level 4 acquisition channel, in Anna Blackwood',
      'New organic level 4 acquisition channel, in Anna Blackwood',
      'New paid level 4 acquisition channel, in Anna Blackwood',
    ]);
    expect(valuesOf(table, 'New organic')).toStrictEqual(['0', '1', '1', '1', '0', '2', '2', '1', '1', '1', '1', '2']);
    expect(valuesOf(table, 'New paid')).toStrictEqual(['0', '0', '1', '1', '2', '1', '0', '2', '1', '1', '1', '2']);
    // Known discrepancy, shown as supplied: Anna Jun 32 vs channels 31 + 0 + 2 = 33.
    expect(valuesOf(table, 'Anna Blackwood')[4]).toBe('32');
    expect(valuesOf(table, 'Existing clients')[4]).toBe('31');

    await user.keyboard(' ');

    expect(disclosure('Anna Blackwood')).toHaveAttribute('aria-expanded', 'false');
    expect(disclosure('Anna Blackwood')).toHaveFocus();
    expect(screen.queryByRole('rowheader', { name: /^Existing clients level / })).not.toBeInTheDocument();
  });

  it('hides all descendants when a parent collapses, keeps focus on it, and restores nested state on reopen', async () => {
    const { user, table } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));
    await user.click(disclosure('Anna Blackwood'));

    await user.click(disclosure('Branch 1'));

    expect(disclosure('Branch 1')).toHaveFocus();
    expect(rowHeaders(table)).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Anna Blackwood' })).not.toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: /^New paid level / })).not.toBeInTheDocument();

    // Provisional decision: reopening restores the descendants' previous expansion state.
    await user.click(disclosure('Branch 1'));

    expect(disclosure('Anna Blackwood')).toHaveAttribute('aria-expanded', 'true');
    expect(rowHeaders(table)).toHaveLength(12);
  });

  it('collapses the company to a single row', async () => {
    const { user, table } = await renderLoadedTable();

    await user.click(disclosure('Company'));

    expect(disclosure('Company')).toHaveAttribute('aria-expanded', 'false');
    expect(disclosure('Company')).toHaveFocus();
    expect(rowHeaders(table)).toStrictEqual(['Company level 1 company']);
  });

  it('removes collapsed rows from the tab order', async () => {
    const { user } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));
    await user.click(disclosure('Anna Blackwood'));
    await user.click(disclosure('Branch 1'));
    disclosure('Company').focus();

    const tabOrder: (string | null)[] = [];
    for (let step = 0; step < 6; step += 1) {
      await user.tab();
      const active = document.activeElement;
      tabOrder.push(active === document.body ? 'body' : (active?.getAttribute('aria-label') ?? active?.textContent ?? null));
    }
    expect(tabOrder).toStrictEqual([
      'Show Company in chart',
      '', // Branch 1 disclosure (chevron only; named by the row's name)
      'Show Branch 1 in chart',
      'Show Branch 2 in chart',
      'Show Branch 3 in chart',
      'body',
    ]);
  });

  it('describes the disclosure and select buttons with the level and parent', async () => {
    const { user } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));

    expect(disclosure('Company')).toHaveAccessibleDescription('level 1 company');
    expect(disclosure('Branch 1')).toHaveAccessibleDescription('level 2 branch, in Company');
    expect(disclosure('Anna Blackwood')).toHaveAccessibleDescription('level 3 adviser, in Branch 1');
    expect(selectButton('Anna Blackwood')).toHaveAccessibleDescription('level 3 adviser, in Branch 1');
    expect(selectButton('James Walker')).toHaveAccessibleDescription('level 3 adviser, in Branch 1');
  });

  it('keeps selection and expansion independent', async () => {
    const { user } = await renderLoadedTable();

    // Default chart scope: Company.
    expect(selectButton('Company')).toHaveAttribute('aria-pressed', 'true');
    expect(selectButton('Branch 1')).toHaveAttribute('aria-pressed', 'false');

    // Selecting by name does not expand.
    await user.click(selectButton('Branch 1'));
    expect(selectButton('Branch 1')).toHaveAttribute('aria-pressed', 'true');
    expect(selectButton('Company')).toHaveAttribute('aria-pressed', 'false');
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'false');

    // Expanding by chevron does not select.
    await user.click(disclosure('Branch 1'));
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'true');
    expect(selectButton('Anna Blackwood')).toHaveAttribute('aria-pressed', 'false');
    expect(selectButton('Branch 1')).toHaveAttribute('aria-pressed', 'true');

    // Keyboard selection with Enter and Space.
    selectButton('Anna Blackwood').focus();
    await user.keyboard('{Enter}');
    expect(selectButton('Anna Blackwood')).toHaveAttribute('aria-pressed', 'true');
    selectButton('Sarah Smith').focus();
    await user.keyboard(' ');
    expect(selectButton('Sarah Smith')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
  });

  it('moves the selection to the collapsed ancestor and keeps it there when reopened', async () => {
    const { user } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));
    await user.click(selectButton('Anna Blackwood'));

    await user.click(disclosure('Branch 1'));

    expect(selectButton('Branch 1')).toHaveAttribute('aria-pressed', 'true');
    expect(disclosure('Branch 1')).toHaveFocus();

    await user.click(disclosure('Branch 1'));

    expect(selectButton('Branch 1')).toHaveAttribute('aria-pressed', 'true');
    expect(selectButton('Anna Blackwood')).toHaveAttribute('aria-pressed', 'false');
  });

  it('toggles an expandable row from a click on its non-interactive area, independently of selection', async () => {
    const { user, table } = await renderLoadedTable();
    const firstValueOf = (name: string) => {
      const cell = within(rowOf(table, name)).getAllByRole('cell')[0];
      if (cell === undefined) throw new Error(`No cells for ${name}`);
      return cell;
    };

    await user.click(firstValueOf('Branch 1'));
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'true');
    expect(selectButton('Company')).toHaveAttribute('aria-pressed', 'true');
    await user.click(firstValueOf('Branch 1'));
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'false');

    // The chevron toggles exactly once; the name only selects.
    await user.click(disclosure('Branch 1'));
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'true');
    await user.click(selectButton('Branch 1'));
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'true');
    expect(selectButton('Branch 1')).toHaveAttribute('aria-pressed', 'true');

    // Leaf rows have nothing to expand.
    const before = rowHeaders(table);
    await user.click(firstValueOf('Branch 2'));
    expect(rowHeaders(table)).toStrictEqual(before);
    expect(selectButton('Branch 1')).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not toggle a row when the click ends a text selection or is part of a double click', async () => {
    const { table } = await renderLoadedTable();
    const cell = within(rowOf(table, 'Branch 1')).getAllByRole('cell')[3];
    if (cell === undefined) throw new Error('No cell');

    const range = document.createRange();
    range.selectNodeContents(cell);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);
    fireEvent.click(cell, { button: 0, detail: 1 });
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'false');
    expect(document.getSelection()?.toString()).toBe('156');

    document.getSelection()?.removeAllRanges();
    fireEvent.click(cell, { button: 0, detail: 2 });
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(cell, { button: 0, detail: 1 });
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'true');
  });

  it('places the table in a named, keyboard-focusable scroll region', async () => {
    const { user } = await renderLoadedTable();

    const region = screen.getByRole('region', { name: TABLE_NAME });
    // The chart's scroll region comes first in the tab order, then the table's.
    await user.tab();
    expect(screen.getByRole('region', { name: 'Clients per month: Company' })).toHaveFocus();
    await user.tab();

    expect(region).toHaveFocus();
    expect(within(region).getByRole('table', { name: TABLE_NAME })).toBeInTheDocument();
  });
});

describe('HierarchyTable with synthetic data', () => {
  it('shows zero values and treats an explicitly empty child array as a leaf', () => {
    const zeros = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as const;
    const tree: ClientNode = {
      id: 'c',
      name: 'Root',
      kind: 'company',
      values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      children: [{ id: 'b', name: 'Empty branch', kind: 'branch', values: zeros, children: [] }],
    };

    render(
      <HierarchyTable
        caption="Test"
        rows={visibleRows(tree, () => true)}
        selectedId="c"
        onToggle={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(accessibleNames(document.body, 'button')).toStrictEqual(['Root', 'Show Root in chart', 'Show Empty branch in chart']);
    expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(1);
    const emptyBranchRow = screen.getAllByRole('row')[2];
    if (emptyBranchRow === undefined) throw new Error('missing row');
    expect(within(emptyBranchRow).getByRole('rowheader')).toHaveTextContent('Empty branch level 2 branch, in Root');
    expect(within(emptyBranchRow).getAllByRole('cell').map((cell) => cell.textContent)).toStrictEqual(
      zeros.map(() => '0'),
    );
  });
});
