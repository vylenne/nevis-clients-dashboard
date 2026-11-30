import { useRef, useState } from 'react';
import type { ClientsLoadErrorKind } from '../../api/fetchClients';
import { useClients, type ClientsState } from '../../api/useClients';
import { announceChartScope, buildChartModel } from '../../domain/chartModel';
import { selectionAfterToggle, visibleSelection } from '../../domain/selection';
import type { ClientNode } from '../../domain/tree';
import { visibleRows } from '../../domain/visibleRows';
import { ClientsChart } from '../chart/ClientsChart';
import { HierarchyTable } from '../table/HierarchyTable';
import { useExpansion, type Expansion } from '../table/useExpansion';
import styles from './Dashboard.module.css';
import { DashboardSkeleton } from './DashboardSkeleton';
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

/**
 * Owns the request lifecycle, the table's expansion state and the chart selection, and composes
 * the page. Expansion and selection are separate state: the chevron only expands or collapses,
 * the row name only selects the chart scope.
 */
export function Dashboard() {
  const { state, retry } = useClients();
  const expansion = useExpansion(isInitiallyExpanded);
  // Undefined means the default scope, the root (Company).
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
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
      {state.status === 'loading' && <DashboardSkeleton />}
      {state.status === 'success' && (
        <ClientsView root={state.data} expansion={expansion} selectedId={selectedId} onSelect={setSelectedId} />
      )}
    </main>
  );
}

interface ClientsViewProps {
  readonly root: ClientNode;
  readonly expansion: Expansion;
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
}

/**
 * Chart and table for the loaded tree. The chart scope is always a visible row. Scope changes
 * (a new selection, or the fallback when a collapse hides the selection) are announced once
 * through a persistent polite live region; the initial load and expansions that keep the scope
 * announce nothing here.
 */
function ClientsView({ root, expansion, selectedId, onSelect }: ClientsViewProps) {
  const [announcement, setAnnouncement] = useState('');
  const scope = visibleSelection(root, selectedId, expansion.isExpanded);

  const announceIfChanged = (nextScope: ClientNode) => {
    if (nextScope.id !== scope.id) setAnnouncement(announceChartScope(buildChartModel(root, nextScope)));
  };

  const handleToggle = (node: ClientNode) => {
    // Collapsing a row that hides the selection moves the selection up for good.
    const nextSelectedId = selectionAfterToggle(root, selectedId, node, expansion.isExpanded);
    const isExpandedAfter = (candidate: ClientNode) =>
      candidate.id === node.id ? !expansion.isExpanded(node) : expansion.isExpanded(candidate);
    announceIfChanged(visibleSelection(root, nextSelectedId, isExpandedAfter));
    onSelect(nextSelectedId);
    expansion.toggle(node);
  };

  const handleSelect = (node: ClientNode) => {
    announceIfChanged(node);
    onSelect(node.id);
  };

  return (
    <>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
      <ClientsChart model={buildChartModel(root, scope)} />
      <HierarchyTable
        caption={TABLE_CAPTION}
        rows={visibleRows(root, expansion.isExpanded)}
        selectedId={scope.id}
        onToggle={handleToggle}
        onSelect={handleSelect}
      />
    </>
  );
}

function nonErrorStatus(state: Exclude<ClientsState, { status: 'error' }>): RequestStatusProps {
  return state.status === 'loading'
    ? { status: 'loading', message: LOADING_MESSAGE }
    : { status: 'success', message: SUCCESS_MESSAGE };
}
