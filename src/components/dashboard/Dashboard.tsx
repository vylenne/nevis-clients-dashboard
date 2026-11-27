import { useRef } from 'react';
import type { ClientsLoadErrorKind } from '../../api/fetchClients';
import { useClients, type ClientsState } from '../../api/useClients';
import type { ClientNode } from '../../domain/tree';
import { visibleRows } from '../../domain/visibleRows';
import { HierarchyTable } from '../table/HierarchyTable';
import { useExpansion } from '../table/useExpansion';
import styles from './Dashboard.module.css';
import { RequestStatus, type RequestStatusProps } from './RequestStatus';

const LOADING_MESSAGE = 'Loading client data…';
const SUCCESS_MESSAGE = 'Client data loaded.';
const ERROR_TITLE = 'Client data could not be loaded';
const TABLE_CAPTION = 'Clients per month by company, branch, adviser and acquisition channel';

/** User-facing explanations; technical details (status codes, causes) are never rendered. */
const ERROR_MESSAGES: Readonly<Record<ClientsLoadErrorKind, string>> = {
  network: 'The server could not be reached. Check your connection and try again.',
  http: 'The server could not provide the client data. Please try again.',
  'invalid-json': 'The server sent client data in an unexpected format. Please try again later.',
  'invalid-payload': 'The server sent client data in an unexpected format. Please try again later.',
  unexpected: 'Something went wrong while loading the client data. Please try again.',
};

/** Initial state from the design: the company row is open, everything below it is closed. */
const isInitiallyExpanded = (node: ClientNode) => node.kind === 'company';

/** Owns the request lifecycle and the table's expansion state, and composes the page. */
export function Dashboard() {
  const { state, retry } = useClients();
  const expansion = useExpansion(isInitiallyExpanded);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The retry button disappears while the request runs, so move focus to the page heading
  // first instead of letting it fall back to <body>.
  const handleRetry = () => {
    headingRef.current?.focus();
    retry();
  };

  return (
    <main className={styles['page']}>
      <h1 ref={headingRef} tabIndex={-1} className={styles['title']}>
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
        <HierarchyTable
          caption={TABLE_CAPTION}
          rows={visibleRows(state.data, expansion.isExpanded)}
          onToggle={expansion.toggle}
        />
      )}
    </main>
  );
}

function nonErrorStatus(state: Exclude<ClientsState, { status: 'error' }>): RequestStatusProps {
  return state.status === 'loading'
    ? { status: 'loading', message: LOADING_MESSAGE }
    : { status: 'success', message: SUCCESS_MESSAGE };
}
