import type { ClientNode } from './tree';

/** A row of the hierarchy table as currently shown. Derived on every render; never stored. */
export interface VisibleRow {
  readonly node: ClientNode;
  /** Ancestors from the root down to the direct parent; empty for the root. */
  readonly ancestors: readonly ClientNode[];
  /** True only when the node has at least one child (an absent or empty child array is a leaf). */
  readonly expandable: boolean;
  readonly expanded: boolean;
}

/**
 * Flattens the tree into the rows that are visible for the given expansion state, in source
 * order (depth-first). Descendants of a collapsed node are omitted. Pure: reads the tree only.
 */
export function visibleRows(root: ClientNode, isExpanded: (node: ClientNode) => boolean): readonly VisibleRow[] {
  const rows: VisibleRow[] = [];

  const visit = (node: ClientNode, ancestors: readonly ClientNode[]): void => {
    const children = node.children ?? [];
    const expandable = children.length > 0;
    const expanded = expandable && isExpanded(node);
    rows.push({ node, ancestors, expandable, expanded });
    if (expanded) {
      const childAncestors = [...ancestors, node];
      for (const child of children) visit(child, childAncestors);
    }
  };

  visit(root, []);
  return rows;
}
