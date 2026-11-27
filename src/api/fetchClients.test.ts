import { describe, expect, it, vi } from 'vitest';
import { readExpectedPayloadText } from '../../tests/helpers/fixtures';
import { ClientsLoadError, fetchClients } from './fetchClients';

function jsonResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'application/json' } });
}

function stubFetch(implementation: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject');
}

describe('fetchClients', () => {
  it('requests the relative endpoint with the caller’s signal and resolves with the domain tree', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(jsonResponse(readExpectedPayloadText())));
    const controller = new AbortController();

    const tree = await fetchClients(controller.signal);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/clients');
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal);
    expect(tree).toMatchObject({ id: 'd6e00056-dce4-4ef4-b034-d6467db6187d', name: 'Company', kind: 'company' });
    expect(tree.children?.map((branch) => branch.name)).toStrictEqual(['Branch 1', 'Branch 2', 'Branch 3']);
  });

  it.each([404, 500, 503])('rejects with an http error for status %i', async (status) => {
    stubFetch(() => Promise.resolve(jsonResponse('{"error":"x"}', status)));

    const error = await rejectionOf(fetchClients(new AbortController().signal));

    expect(error).toBeInstanceOf(ClientsLoadError);
    expect(error).toMatchObject({ kind: 'http', status });
  });

  it('rejects with a network error when fetch itself fails, keeping the cause', async () => {
    const cause = new TypeError('Failed to fetch');
    stubFetch(() => Promise.reject(cause));

    const error = await rejectionOf(fetchClients(new AbortController().signal));

    expect(error).toBeInstanceOf(ClientsLoadError);
    expect(error).toMatchObject({ kind: 'network', cause });
  });

  it('rejects with an invalid-json error for a body that is not JSON', async () => {
    stubFetch(() => Promise.resolve(new Response('<!doctype html><title>Oops</title>', { status: 200 })));

    const error = await rejectionOf(fetchClients(new AbortController().signal));

    expect(error).toBeInstanceOf(ClientsLoadError);
    expect(error).toMatchObject({ kind: 'invalid-json' });
  });

  it('rejects with an invalid-payload error listing the validation issues', async () => {
    stubFetch(() => Promise.resolve(jsonResponse('{"id":"x","name":"X","values":[1,2,3]}')));

    const error = await rejectionOf(fetchClients(new AbortController().signal));

    expect(error).toBeInstanceOf(ClientsLoadError);
    expect(error).toMatchObject({
      kind: 'invalid-payload',
      issues: [{ path: '$.values', message: 'must contain exactly 12 values, found 3' }],
    });
  });

  it('rejects with the abort reason, not a load error, when aborted before a response', async () => {
    stubFetch((_input, init) => {
      const signal = init?.signal;
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    const controller = new AbortController();

    const pending = rejectionOf(fetchClients(controller.signal));
    controller.abort();
    const error = await pending;

    expect(error).not.toBeInstanceOf(ClientsLoadError);
    expect(error).toMatchObject({ name: 'AbortError' });
  });

  it('rejects with the abort reason when aborted while the body is being read', async () => {
    const controller = new AbortController();
    const response = jsonResponse(readExpectedPayloadText());
    vi.spyOn(response, 'json').mockImplementation(() => {
      controller.abort();
      return Promise.reject(new TypeError('Body stream was aborted'));
    });
    stubFetch(() => Promise.resolve(response));

    const error = await rejectionOf(fetchClients(controller.signal));

    expect(error).not.toBeInstanceOf(ClientsLoadError);
    expect(error).toMatchObject({ name: 'AbortError' });
  });
});
