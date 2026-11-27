import { MONTH_INDICES, MONTHS } from '../../domain/months';
import type { ClientNode } from '../../domain/tree';
import type { VisibleRow } from '../../domain/visibleRows';
import styles from './HierarchyTable.module.css';
import { RowName } from './RowName';

export interface HierarchyRowProps {
  readonly row: VisibleRow;
  readonly onToggle: (node: ClientNode) => void;
}

/** One table row: the row header (name and hierarchy) and the 12 monthly values as supplied. */
export function HierarchyRow({ row, onToggle }: HierarchyRowProps) {
  const { node, ancestors, expandable, expanded } = row;

  return (
    <tr className={styles['row']}>
      <th scope="row" className={styles['rowHeader']}>
        <RowName
          name={node.name}
          kind={node.kind}
          level={ancestors.length + 1}
          parentName={ancestors.at(-1)?.name}
          expandable={expandable}
          expanded={expanded}
          onToggle={() => {
            onToggle(node);
          }}
        />
      </th>
      {MONTH_INDICES.map((index) => (
        <td key={MONTHS[index].key} className={styles['value']}>
          {node.values[index]}
        </td>
      ))}
    </tr>
  );
}
