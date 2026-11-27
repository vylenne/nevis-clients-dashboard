import { useRef } from 'react';
import type { ClientsLoadErrorKind } from '../../api/fetchClients';
import { useClients, type ClientsState } from '../../api/useClients';
import { RequestStatus, type RequestStatusProps } from './RequestStatus';

const LOADING_MESSAGE = 'Loading client data…';
const ERROR_TITLE = 'Client data could not be loaded';

/** User-facing explanations; technical details (status codes, causes) are never rendered. */
const ERROR_MESSAGES: Readonly<Record<ClientsLoadErrorKind, string>> = {
  network: 'The server could not be reached. Check your connection and try again.',
  http: 'The server could not provide the client data. Please try again.',
  'invalid-json': 'The server sent client data in an unexpected format. Please try again later.',
  'invalid-payload': 'The server sent client data in an unexpected format. Please try again later.',
  unexpected: 'Something went wrong while loading the client data. Please try again.',
};

/** Owns the request lifecycle and decides what the page shows for each request state. */
export function Dashboard() {
  const { state, retry } = useClients();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The retry button disappears while the request runs, so move focus to the page heading
  // first instead of letting it fall back to <body>.
  const handleRetry = () => {
    headingRef.current?.focus();
    retry();
  };

  return (
    <main>
      <h1 ref={headingRef} tabIndex={-1}>
        Clients
      </h1>
      {/* Always the same element type at the same position, so its live region stays mounted. */}
      {state.status === 'error' ? (
        <RequestStatus
          status="error"
          title={ERROR_TITLE}
          message={ERROR_MESSAGES[state.error.kind]}
          onRetry={handleRetry}
        />
      ) : (
        <RequestStatus {...nonErrorStatus(state)} />
      )}
      {state.status === 'success' && (
        // Temporary Phase 2 confirmation; replaced by the chart and table in later phases.
        <p>Client data loaded for {state.data.name}.</p>
      )}
    </main>
  );
}

function nonErrorStatus(state: Exclude<ClientsState, { status: 'error' }>): RequestStatusProps {
  return state.status === 'loading' ? { status: 'loading', message: LOADING_MESSAGE } : { status: 'idle' };
}
