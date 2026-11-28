import type { MonthlyValues } from './months';
import type { CompanyDto } from './transport';

export type NodeKind = 'company' | 'branch' | 'employee' | 'channel';

/** User-facing names of the hierarchy levels (the design calls employees "advisers"). */
export const NODE_KIND_LABELS: Readonly<Record<NodeKind, string>> = {
  company: 'company',
  branch: 'branch',
  employee: 'adviser',
  channel: 'acquisition channel',
};

/**
 * A node of the client hierarchy, independent of the transport's per-level child keys.
 *
 * `children` is absent when the source had no child array (no breakdown supplied) and an empty
 * array when the source supplied an empty one. Depth, paths and totals are deliberately not
 * stored: they are derived where needed, so there is a single source for each fact.
 */
export interface ClientNode {
  readonly id: string;
  readonly name: string;
  readonly kind: NodeKind;
  readonly values: MonthlyValues;
  readonly children?: readonly ClientNode[];
}

interface NodeSource {
  readonly id: string;
  readonly name: string;
  readonly values: MonthlyValues;
}

/**
 * Maps the validated payload to the domain tree. Pure: preserves source order, IDs, names and
 * every value; never aggregates, fills in missing data or reconciles totals; never mutates input.
 */
export function toClientTree(company: CompanyDto): ClientNode {
  return createNode(
    company,
    'company',
    company.branches?.map((branch) =>
      createNode(
        branch,
        'branch',
        branch.employees?.map((employee) =>
          createNode(
            employee,
            'employee',
            employee.channels?.map((channel) => createNode(channel, 'channel', undefined)),
          ),
        ),
      ),
    ),
  );
}

function createNode(source: NodeSource, kind: NodeKind, children: readonly ClientNode[] | undefined): ClientNode {
  return {
    id: source.id,
    name: source.name,
    kind,
    values: [...source.values],
    ...(children === undefined ? {} : { children }),
  };
}
