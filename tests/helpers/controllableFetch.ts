import { vi } from 'vitest';
import { readExpectedPayloadText } from './fixtures';

export interface PendingRequest {
  readonly url: string;
  readonly signal: AbortSignal;
  /** Settles the request with a response, even if it was aborted (simulates a late response). */
  readonly respond: (response: Response) => void;
  readonly fail: (error: unknown) => void;
}

/**
 * Replaces global fetch with one whose requests stay pending until the test settles them.
 * It deliberately ignores abort signals, so tests can prove that late responses of
 * cancelled requests are ignored by the caller.
 */
export function installControllableFetch(): PendingRequest[] {
  const requests: PendingRequest[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const signal = init?.signal;
          if (!(signal instanceof AbortSignal)) {
            reject(new Error('Expected the request to be cancellable'));
            return;
          }
          requests.push({ url: requestUrl(input), signal, respond: resolve, fail: reject });
        }),
    ),
  );
  return requests;
}

/** Returns the n-th request, failing clearly if it has not been made. */
export function requestAt(requests: readonly PendingRequest[], index: number): PendingRequest {
  const request = requests[index];
  if (request === undefined) {
    throw new Error(`Expected request #${String(index)}, but only ${String(requests.length)} were made`);
  }
  return request;
}

export function okResponse(): Response {
  return new Response(readExpectedPayloadText(), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

export function errorResponse(status = 500): Response {
  return new Response('{"error":"Internal server error"}', {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}
