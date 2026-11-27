import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  errorResponse,
  installControllableFetch,
  okResponse,
  requestAt,
} from '../../tests/helpers/controllableFetch';
import type * as FetchClientsModule from './fetchClients';
import { fetchClients } from './fetchClients';
import { useClients } from './useClients';

// Pass-through spy: the real fetchClients runs (through the stubbed global fetch), and Vitest
// records the promise each call returns, so tests can wait for exactly that request to settle.
vi.mock('./fetchClients', async (importOriginal) => {
  const actual = await importOriginal<typeof FetchClientsModule>();
  return { ...actual, fetchClients: vi.fn(actual.fetchClients) };
});

/**
 * Deterministically waits until the n-th fetchClients call has settled and React has processed
 * the result. The hook attached its handlers to the same promise before this helper does, so
 * they have run by the time the await below resumes; no timers are involved.
 */
async function settled(callIndex: number): Promise<void> {
  const call = vi.mocked(fetchClients).mock.results[callIndex];
  if (call?.type !== 'return') {
    throw new Error(`fetchClients call #${String(callIndex)} was not made`);
  }
  const promise = call.value;
  await act(async () => {
    await promise.then(
      () => undefined,
      () => undefined,
    );
  });
}

function startAndRetry() {
  const requests = installControllableFetch();
  const hook = renderHook(() => useClients());
  act(() => {
    hook.result.current.retry();
  });
  // Request 0 is now cancelled (stale); request 1 is current.
  expect(requestAt(requests, 0).signal.aborted).toBe(true);
  expect(requestAt(requests, 1).signal.aborted).toBe(false);
  return { requests, result: hook.result };
}

describe('useClients lifecycle', () => {
  it('starts loading and moves to success with the domain tree', async () => {
    const requests = installControllableFetch();
    const { result } = renderHook(() => useClients());

    expect(result.current.state).toStrictEqual({ status: 'loading' });
    expect(requests).toHaveLength(1);
    expect(requestAt(requests, 0).url).toBe('/api/clients');

    requestAt(requests, 0).respond(okResponse());
    await settled(0);

    expect(result.current.state).toMatchObject({ status: 'success', data: { name: 'Company', kind: 'company' } });
  });

  it('moves to an error state with the failure kind', async () => {
    const requests = installControllableFetch();
    const { result } = renderHook(() => useClients());

    requestAt(requests, 0).respond(errorResponse(503));
    await settled(0);

    expect(result.current.state).toMatchObject({ status: 'error', error: { kind: 'http', status: 503 } });
  });

  it('retries after an error: error → loading → success', async () => {
    const requests = installControllableFetch();
    const { result } = renderHook(() => useClients());
    requestAt(requests, 0).fail(new TypeError('Failed to fetch'));
    await settled(0);
    expect(result.current.state).toMatchObject({ status: 'error', error: { kind: 'network' } });

    act(() => {
      result.current.retry();
    });

    expect(result.current.state).toStrictEqual({ status: 'loading' });
    expect(requests).toHaveLength(2);
    requestAt(requests, 1).respond(okResponse());
    await settled(1);
    expect(result.current.state.status).toBe('success');
  });

  it('aborts the in-flight request on unmount', () => {
    const requests = installControllableFetch();
    const { unmount } = renderHook(() => useClients());

    unmount();

    expect(requestAt(requests, 0).signal.aborted).toBe(true);
  });
});

describe('useClients stale-request protection', () => {
  it('ignores a late success from a cancelled request while the current one is pending', async () => {
    const { requests, result } = startAndRetry();

    requestAt(requests, 0).respond(okResponse());
    await settled(0);
    expect(result.current.state).toStrictEqual({ status: 'loading' });

    requestAt(requests, 1).respond(errorResponse(500));
    await settled(1);
    expect(result.current.state).toMatchObject({ status: 'error', error: { kind: 'http', status: 500 } });
  });

  it('ignores a late rejection from a cancelled request while the current one is pending', async () => {
    const { requests, result } = startAndRetry();

    requestAt(requests, 0).fail(new TypeError('Failed to fetch'));
    await settled(0);
    expect(result.current.state).toStrictEqual({ status: 'loading' });

    requestAt(requests, 1).respond(okResponse());
    await settled(1);
    expect(result.current.state.status).toBe('success');
  });

  it('keeps the current success when a cancelled request is rejected afterwards', async () => {
    const { requests, result } = startAndRetry();
    requestAt(requests, 1).respond(okResponse());
    await settled(1);
    expect(result.current.state.status).toBe('success');

    requestAt(requests, 0).fail(new TypeError('Failed to fetch'));
    await settled(0);

    expect(result.current.state.status).toBe('success');
  });

  it('keeps the current error when a cancelled request succeeds afterwards', async () => {
    const { requests, result } = startAndRetry();
    requestAt(requests, 1).respond(errorResponse(500));
    await settled(1);
    expect(result.current.state).toMatchObject({ status: 'error', error: { kind: 'http', status: 500 } });

    requestAt(requests, 0).respond(okResponse());
    await settled(0);

    expect(result.current.state).toMatchObject({ status: 'error', error: { kind: 'http', status: 500 } });
  });

  it('works under StrictMode: the discarded first effect run is aborted and ignored', async () => {
    const requests = installControllableFetch();
    // Same as src/main.tsx: StrictMode at the root, which re-runs effects (mount, unmount,
    // mount) in development. (A StrictMode `wrapper` component does not trigger this.)
    const { result } = renderHook(() => useClients(), { reactStrictMode: true });

    expect(requests).toHaveLength(2);
    expect(requestAt(requests, 0).signal.aborted).toBe(true);
    expect(requestAt(requests, 1).signal.aborted).toBe(false);

    requestAt(requests, 0).respond(errorResponse(500));
    await settled(0);
    expect(result.current.state).toStrictEqual({ status: 'loading' });

    requestAt(requests, 1).respond(okResponse());
    await settled(1);
    expect(result.current.state.status).toBe('success');
  });
});
