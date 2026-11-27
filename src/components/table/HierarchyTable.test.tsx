import { render, screen, within } from '@testing-library/react';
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

function disclosure(name: string) {
  return screen.getByRole('button', { name });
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

  it('offers no disclosure control on nodes without children', async () => {
    const { user, table } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));
    await user.click(disclosure('Anna Blackwood'));

    expect(accessibleNames(table, 'button')).toStrictEqual([
      'Company',
      'Branch 1',
      'Anna Blackwood',
    ]);
    for (const leaf of ['Branch 2', 'Branch 3', 'James Walker', 'Sarah Smith', 'Existing clients', 'New paid']) {
      expect(screen.queryByRole('button', { name: leaf })).not.toBeInTheDocument();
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

    await user.tab();
    expect(disclosure('Branch 1')).toHaveFocus();
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  it('describes each disclosure button with its level and parent', async () => {
    const { user } = await renderLoadedTable();
    await user.click(disclosure('Branch 1'));

    expect(disclosure('Company')).toHaveAccessibleDescription('level 1 company');
    expect(disclosure('Branch 1')).toHaveAccessibleDescription('level 2 branch, in Company');
    expect(disclosure('Anna Blackwood')).toHaveAccessibleDescription('level 3 adviser, in Branch 1');
  });

  it('places the table in a named, keyboard-focusable scroll region', async () => {
    const { user } = await renderLoadedTable();

    const region = screen.getByRole('region', { name: TABLE_NAME });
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

    render(<HierarchyTable caption="Test" rows={visibleRows(tree, () => true)} onToggle={vi.fn()} />);

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toStrictEqual(['Root']);
    const emptyBranchRow = screen.getAllByRole('row')[2];
    if (emptyBranchRow === undefined) throw new Error('missing row');
    expect(within(emptyBranchRow).getByRole('rowheader')).toHaveTextContent('Empty branch level 2 branch, in Root');
    expect(within(emptyBranchRow).getAllByRole('cell').map((cell) => cell.textContent)).toStrictEqual(
      zeros.map(() => '0'),
    );
  });
});
