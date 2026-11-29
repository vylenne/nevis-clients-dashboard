import { MONTH_INDICES, MONTHS } from '../../domain/months';
import type { ClientNode } from '../../domain/tree';
import type { VisibleRow } from '../../domain/visibleRows';
import styles from './HierarchyTable.module.css';
import { RowName } from './RowName';

export interface HierarchyRowProps {
  readonly row: VisibleRow;
  /** Whether this row's node is the chart scope (visual state; the select button exposes it). */
  readonly selected: boolean;
  /**
   * The row belongs to a collapsed group that is still being covered by the collapse animation:
   * it is inert and hidden from assistive technology, so it is already gone for keyboard and
   * screen-reader users.
   */
  readonly exiting: boolean;
  readonly onToggle: (node: ClientNode) => void;
  readonly onSelect: (node: ClientNode) => void;
}

/** One table row: the row header (name and hierarchy) and the 12 monthly values as supplied. */
export function HierarchyRow({ row, selected, exiting, onToggle, onSelect }: HierarchyRowProps) {
  const { node, ancestors, expandable, expanded } = row;

  return (
    <tr
      className={styles['row']}
      data-node-id={node.id}
      data-expandable={expandable ? '' : undefined}
      data-selected={selected ? '' : undefined}
      inert={exiting}
      aria-hidden={exiting ? true : undefined}
    >
      <RowName
        className={styles['rowHeader']}
        name={node.name}
        kind={node.kind}
        level={ancestors.length + 1}
        parentName={ancestors.at(-1)?.name}
        expandable={expandable}
        expanded={expanded}
        selected={selected}
        onToggle={() => {
          onToggle(node);
        }}
        onSelect={() => {
          onSelect(node);
        }}
      />
      {MONTH_INDICES.map((index) => (
        <td key={MONTHS[index].key} className={styles['value']}>
          {node.values[index]}
        </td>
      ))}
    </tr>
  );
}
