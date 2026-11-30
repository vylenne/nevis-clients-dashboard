import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  errorResponse,
  installControllableFetch,
  okResponse,
  requestAt,
  type PendingRequest,
} from '../../../tests/helpers/controllableFetch';
import { Dashboard } from './Dashboard';

const TABLE_NAME = 'Clients per month by company, branch, adviser and acquisition channel';

function findTable() {
  return screen.findByRole('table', { name: TABLE_NAME });
}

function heading() {
  return screen.getByRole('heading', { level: 1, name: 'Clients' });
}

async function showError(requests: readonly PendingRequest[], index = 0) {
  requestAt(requests, index).respond(errorResponse(500));
  return screen.findByRole('alert');
}

describe('Dashboard request states', () => {
  it('shows the heading and a loading status, then the table with a single success announcement', async () => {
    const requests = installControllableFetch();
    render(<Dashboard />);

    expect(heading()).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Loading client data…');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    requestAt(requests, 0).respond(okResponse());

    expect(await findTable()).toBeVisible();
    expect(heading()).toBeVisible();
    // Announced once through the request's persistent live region; the table itself is the
    // visual cue. The chart's scope-change region (second) stays silent on load.
    const [requestStatus, chartStatus] = screen.getAllByRole('status');
    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(requestStatus).toHaveTextContent('Client data loaded.');
    expect(chartStatus).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it.each([
    {
      failure: 'an HTTP error',
      settle: (request: PendingRequest) => {
        request.respond(errorResponse(500));
      },
      message: 'The server could not provide the client data. Please try again.',
    },
    {
      failure: 'a network error',
      settle: (request: PendingRequest) => {
        request.fail(new TypeError('Failed to fetch'));
      },
      message: 'The server could not be reached. Check your connection and try again.',
    },
    {
      failure: 'invalid JSON',
      settle: (request: PendingRequest) => {
        request.respond(new Response('<!doctype html><title>Proxy error</title>', { status: 200 }));
      },
      message: 'The server sent client data in an unexpected format. Please try again later.',
    },
    {
      failure: 'a payload that fails validation',
      settle: (request: PendingRequest) => {
        request.respond(new Response('{"id":"x","name":"X","values":[1,2,3]}', { status: 200 }));
      },
      message: 'The server sent client data in an unexpected format. Please try again later.',
    },
  ])('explains $failure without technical details and offers a retry', async ({ settle, message }) => {
    const requests = installControllableFetch();
    render(<Dashboard />);

    settle(requestAt(requests, 0));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(`Client data could not be loaded${message}`);
    expect(alert.textContent).not.toMatch(/500|HTTP|TypeError|SyntaxError|Failed to fetch|\$\.|Error:/);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(heading()).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('retries from the error state: error → loading → success, keeping focus off <body>', async () => {
    const user = userEvent.setup();
    const requests = installControllableFetch();
    render(<Dashboard />);
    // The live region must persist across states for announcements to be reliable.
    const statusRegion = screen.getByRole('status');
    await showError(requests);

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(screen.getByRole('status')).toBe(statusRegion);
    expect(heading()).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Loading client data…');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(requests).toHaveLength(2);

    requestAt(requests, 1).respond(okResponse());

    expect(await findTable()).toBeVisible();
    expect(heading()).toHaveFocus();
    // Still the same request status region (the chart's own region is added after it).
    expect(screen.getAllByRole('status')[0]).toBe(statusRegion);
  });

  it('shows the error again when the retry also fails', async () => {
    const user = userEvent.setup();
    const requests = installControllableFetch();
    render(<Dashboard />);
    await showError(requests);

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    requestAt(requests, 1).fail(new TypeError('Failed to fetch'));

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it.each([
    ['Enter', '{Enter}'],
    ['Space', ' '],
  ])('retries from the keyboard: Tab to Retry, press %s', async (_key, keys) => {
    const user = userEvent.setup();
    const requests = installControllableFetch();
    render(<Dashboard />);
    await showError(requests);

    await user.tab();
    expect(screen.getByRole('button', { name: 'Retry' })).toHaveFocus();
    await user.keyboard(keys);

    expect(requests).toHaveLength(2);
    expect(heading()).toHaveFocus();
    requestAt(requests, 1).respond(okResponse());
    expect(await findTable()).toBeVisible();
  });

  it('works under StrictMode, as rendered by src/main.tsx', async () => {
    const requests = installControllableFetch();
    render(<Dashboard />, { reactStrictMode: true });

    // The first effect run is discarded by StrictMode; its late answer must not show an error.
    expect(requests).toHaveLength(2);
    requestAt(requests, 0).respond(errorResponse(500));
    requestAt(requests, 1).respond(okResponse());

    expect(await findTable()).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});

describe('Dashboard skeleton', () => {
  it('shows a decorative skeleton only while loading, then the dashboard or the error', async () => {
    const requests = installControllableFetch();
    render(<Dashboard />);

    const skeleton = screen.getByTestId('dashboard-skeleton');
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    // The live region still carries the loading message for assistive technology.
    expect(screen.getByRole('status')).toHaveTextContent('Loading client data…');

    await showError(requests);
    expect(screen.queryByTestId('dashboard-skeleton')).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByTestId('dashboard-skeleton')).toBeInTheDocument();

    requestAt(requests, 1).respond(okResponse());
    expect(await findTable()).toBeVisible();
    expect(screen.queryByTestId('dashboard-skeleton')).not.toBeInTheDocument();
  });
});
