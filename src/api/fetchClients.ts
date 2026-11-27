import { parseClientsResponse, type ValidationIssue } from '../domain/parseClients';
import { toClientTree, type ClientNode } from '../domain/tree';

export const CLIENTS_ENDPOINT = '/api/clients';

export type ClientsLoadErrorKind = 'network' | 'http' | 'invalid-json' | 'invalid-payload' | 'unexpected';

/**
 * Why loading failed. The technical detail (status, validation issues, cause) is kept for
 * debugging; the UI maps `kind` to a user-facing message and never renders `message` itself.
 */
export class ClientsLoadError extends Error {
  override readonly name = 'ClientsLoadError';
  readonly kind: ClientsLoadErrorKind;
  readonly status: number | undefined;
  readonly issues: readonly ValidationIssue[];

  constructor(
    kind: ClientsLoadErrorKind,
    message: string,
    details: { readonly status?: number; readonly issues?: readonly ValidationIssue[]; readonly cause?: unknown } = {},
  ) {
    super(message, { cause: details.cause });
    this.kind = kind;
    this.status = details.status;
    this.issues = details.issues ?? [];
  }
}

/**
 * Loads, validates and maps the client hierarchy.
 * Resolves with the domain tree, rejects with a `ClientsLoadError`, or, when `signal` is
 * aborted, rejects with the abort reason so callers can ignore it.
 */
export async function fetchClients(signal: AbortSignal): Promise<ClientNode> {
  let response: Response;
  try {
    response = await fetch(CLIENTS_ENDPOINT, { signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    signal.throwIfAborted();
    throw new ClientsLoadError('network', 'The clients request failed before a response was received', {
      cause: error,
    });
  }

  if (!response.ok) {
    throw new ClientsLoadError('http', `The clients request failed with HTTP ${String(response.status)}`, {
      status: response.status,
    });
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    signal.throwIfAborted();
    throw new ClientsLoadError('invalid-json', 'The clients response is not valid JSON', { cause: error });
  }

  const parsed = parseClientsResponse(body);
  if (!parsed.ok) {
    throw new ClientsLoadError('invalid-payload', 'The clients response does not match the expected structure', {
      issues: parsed.issues,
    });
  }
  return toClientTree(parsed.data);
}
