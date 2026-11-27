import { useCallback, useEffect, useState } from 'react';
import type { ClientNode } from '../domain/tree';
import { ClientsLoadError, fetchClients } from './fetchClients';

export type ClientsState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly error: ClientsLoadError }
  | { readonly status: 'success'; readonly data: ClientNode };

export interface UseClientsResult {
  readonly state: ClientsState;
  /** Starts a new request, cancelling any request still in flight. */
  readonly retry: () => void;
}

const LOADING: ClientsState = { status: 'loading' };

/**
 * Request lifecycle for the client hierarchy, in local state.
 *
 * Each attempt has its own AbortController and an `active` flag. Cleanup (unmount, retry, or
 * StrictMode's development re-run) aborts the request and marks it inactive, so a response
 * that still arrives later can never overwrite the state of a newer attempt.
 */
export function useClients(): UseClientsResult {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ClientsState>(LOADING);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetchClients(controller.signal).then(
      (data) => {
        if (active) setState({ status: 'success', data });
      },
      (error: unknown) => {
        if (!active) return;
        setState({ status: 'error', error: toLoadError(error) });
      },
    );

    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState(LOADING);
    setAttempt((current) => current + 1);
  }, []);

  return { state, retry };
}

function toLoadError(error: unknown): ClientsLoadError {
  return error instanceof ClientsLoadError
    ? error
    : new ClientsLoadError('unexpected', 'Loading clients failed unexpectedly', { cause: error });
}
