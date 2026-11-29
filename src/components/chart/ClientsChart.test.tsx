import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { okResponse } from '../../../tests/helpers/controllableFetch';
import { buildChartModel, NEGATIVE_VALUES_MESSAGE } from '../../domain/chartModel';
import type { ClientNode } from '../../domain/tree';
import { Dashboard } from '../dashboard/Dashboard';
import { ClientsChart, DISCREPANCY_NOTE } from './ClientsChart';

/** The real dashboard with the original payload, once the chart is shown. */
async function renderDashboard() {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(okResponse())),
  );
  const user = userEvent.setup();
  render(<Dashboard />);
  await screen.findByRole('figure');
  return user;
}

function chart() {
  return screen.getByRole('figure');
}

function legendItems(): string[] {
  return within(within(chart()).getByRole('list', { name: 'Legend' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);
}

/** Reported totals marked on the chart (one dashed marker per differing month). */
function reportedMarkers(): string[] {
  return [...chart().querySelectorAll('[data-reported]')].map((marker) => marker.getAttribute('data-reported') ?? '');
}

/** A row of the chart's data table (assistive technology alternative), as cell texts. */
function chartDataRow(month: string): string[] {
  const table = within(chart()).getByRole('table');
  const row = within(table).getByRole('rowheader', { name: month }).closest('tr');
  if (row === null) throw new Error(`No chart data row for ${month}`);
  return within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent);
}

/** The chart's scope-change live region (after the request status region). */
function chartAnnouncement(): HTMLElement {
  const region = screen.getAllByRole('status')[1];
  if (region === undefined) throw new Error('No chart status region');
  return region;
}

const select = (name: string) => screen.getByRole('button', { name: `Show ${name} in chart` });
const disclosure = (name: string) => screen.getByRole('button', { name });

describe('ClientsChart in the dashboard', () => {
  it('starts with the company split by branch, and flags May', async () => {
    await renderDashboard();

    expect(chart()).toHaveAccessibleName('Clients per month: Company');
    expect(legendItems()).toStrictEqual(['Branch 1', 'Branch 2', 'Branch 3']);
    expect(
      within(chart()).getByText(
        'Stacked bars for Company by branch, Feb 2024 to Jan 2025, from bottom to top in legend order: Branch 1, Branch 2, Branch 3. ' +
          'Reported totals differ from the breakdown in 1 month: May 2024.',
      ),
    ).toBeInTheDocument();
    expect(within(chart()).getByText(DISCREPANCY_NOTE)).toBeVisible();
    expect(reportedMarkers()).toStrictEqual(['301']);
    expect(chart().querySelectorAll('[data-month]')).toHaveLength(12);
    // Branches as supplied, their sum, and the company's own reported total.
    expect(chartDataRow('May 2024')).toStrictEqual(['156', '87', '36', '279', '301 (differs)']);
    expect(chartDataRow('Jun 2024')).toStrictEqual(['188', '90', '39', '317', '317']);
  });

  it('follows the selected row: Branch 1 by adviser, then Anna Blackwood by channel', async () => {
    const user = await renderDashboard();

    await user.click(select('Branch 1'));

    expect(chart()).toHaveAccessibleName('Clients per month: Branch 1');
    expect(legendItems()).toStrictEqual([
      'Anna Blackwood',
      'James Walker',
      'Maria Gutierrez',
      'Robert Chen',
      'Sarah Smith',
    ]);
    expect(reportedMarkers()).toStrictEqual(['214']);
    expect(chartDataRow('Aug 2024')).toStrictEqual(['38', '16', '51', '58', '53', '216', '214 (differs)']);
    // Selecting did not expand the table.
    expect(disclosure('Branch 1')).toHaveAttribute('aria-expanded', 'false');

    await user.click(disclosure('Branch 1'));
    await user.click(select('Anna Blackwood'));

    expect(legendItems()).toStrictEqual(['Existing clients', 'New organic', 'New paid']);
    expect(reportedMarkers()).toStrictEqual(['31', '32', '34', '38', '27']);
    expect(chartDataRow('Feb 2024')).toStrictEqual(['25', '0', '0', '25', '25']);
  });

  it('shows a node without children as a single series with no discrepancy note', async () => {
    const user = await renderDashboard();
    await user.click(disclosure('Branch 1'));

    await user.click(select('James Walker'));

    expect(legendItems()).toStrictEqual(['James Walker']);
    expect(within(chart()).queryByText(DISCREPANCY_NOTE)).not.toBeInTheDocument();
    expect(reportedMarkers()).toStrictEqual([]);
    expect(within(chart()).getByText(/^James Walker has no breakdown/)).toBeInTheDocument();
    expect(chartDataRow('Jan 2025')).toStrictEqual(['17']);
  });

  it('falls back to the nearest visible ancestor when the selected row is hidden', async () => {
    const user = await renderDashboard();
    await user.click(disclosure('Branch 1'));
    await user.click(disclosure('Anna Blackwood'));
    await user.click(select('New paid'));
    expect(legendItems()).toStrictEqual(['New paid']);

    await user.click(disclosure('Branch 1'));

    expect(chart()).toHaveAccessibleName('Clients per month: Branch 1');
    expect(legendItems()).toHaveLength(5);

    // Reopening does not bring back the hidden selection.
    await user.click(disclosure('Branch 1'));
    expect(chart()).toHaveAccessibleName('Clients per month: Branch 1');
  });

  it('announces scope changes once, including the fallback, and stays quiet otherwise', async () => {
    const user = await renderDashboard();
    const region = chartAnnouncement();
    expect(region).toBeEmptyDOMElement();

    // Expanding does not change the scope: nothing to announce.
    await user.click(disclosure('Branch 1'));
    expect(region).toBeEmptyDOMElement();

    await user.click(select('Anna Blackwood'));
    expect(region).toHaveTextContent('Chart updated: Anna Blackwood, 3 acquisition channels.');

    // Re-selecting the current scope, or expanding/collapsing Anna, keeps the scope.
    await user.click(select('Anna Blackwood'));
    await user.click(disclosure('Anna Blackwood'));
    await user.click(disclosure('Anna Blackwood'));
    expect(region).toHaveTextContent('Chart updated: Anna Blackwood, 3 acquisition channels.');

    // Collapsing Branch 1 hides Anna: the fallback is announced.
    await user.click(disclosure('Branch 1'));
    expect(region).toHaveTextContent('Chart updated: Branch 1, 5 advisers.');
    // The same persistent element throughout.
    expect(chartAnnouncement()).toBe(region);

    await user.click(select('Branch 2'));
    expect(region).toHaveTextContent('Chart updated: Branch 2, its own monthly values.');
  });

  it('keeps the drawing out of the accessibility tree and offers no tooltip or legend controls', async () => {
    const user = await renderDashboard();
    const drawing = chart().querySelector('svg');
    if (drawing === null) throw new Error('No chart drawing');

    expect(drawing.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(within(chart()).queryAllByRole('button')).toHaveLength(0);
    expect(within(chart()).queryAllByRole('link')).toHaveLength(0);

    const bar = chart().querySelector('[data-month="2024-05"] rect[data-series]');
    if (bar === null) throw new Error('No bar segment');
    await user.hover(bar);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});

describe('ClientsChart with negative values', () => {
  it('says the values cannot be drawn instead of dropping them, and keeps them in the data table', () => {
    const values = [-3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] as const;
    const node: ClientNode = { id: 'n', name: 'Negative', kind: 'branch', values };

    render(<ClientsChart model={buildChartModel(node, node)} />);

    expect(screen.getByText(NEGATIVE_VALUES_MESSAGE)).toBeVisible();
    expect(document.querySelectorAll('rect[data-series]')).toHaveLength(0);
    expect(screen.queryByText(DISCREPANCY_NOTE)).not.toBeInTheDocument();
    const feb = within(screen.getByRole('table')).getByRole('rowheader', { name: 'Feb 2024' }).closest('tr');
    expect(feb).toHaveTextContent('-3');
  });
});
