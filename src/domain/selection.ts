import type { ClientNode } from './tree';

/** The nodes from the root down to the node with `id`, or `undefined` if it is not in the tree. */
export function pathTo(root: ClientNode, id: string): readonly ClientNode[] | undefined {
  if (root.id === id) return [root];
  for (const child of root.children ?? []) {
    const path = pathTo(child, id);
    if (path !== undefined) return [root, ...path];
  }
  return undefined;
}

/**
 * The chart scope actually shown for a selection: the selected node if its row is visible,
 * otherwise its nearest visible ancestor (a row is visible when all its ancestors are expanded).
 * An unknown or missing selection falls back to the root. Pure: the caller decides whether to
 * store the result.
 */
export function visibleSelection(
  root: ClientNode,
  selectedId: string | undefined,
  isExpanded: (node: ClientNode) => boolean,
): ClientNode {
  const path = selectedId === undefined ? undefined : pathTo(root, selectedId);
  if (path === undefined) return root;

  let visible = root;
  for (const node of path.slice(1)) {
    if (!isExpanded(visible)) break;
    visible = node;
  }
  return visible;
}

/**
 * The selected ID to store after `toggled` is expanded or collapsed. Collapsing a node that
 * hides the selected row moves the selection to its nearest visible ancestor and keeps it
 * there: reopening the node does not bring back the hidden descendant. Expanding never changes
 * the selection.
 */
export function selectionAfterToggle(
  root: ClientNode,
  selectedId: string | undefined,
  toggled: ClientNode,
  isExpanded: (node: ClientNode) => boolean,
): string | undefined {
  if (!isExpanded(toggled)) return selectedId;
  const afterCollapse = (node: ClientNode) => node.id !== toggled.id && isExpanded(node);
  const visible = visibleSelection(root, selectedId, afterCollapse);
  return selectedId === undefined && visible === root ? undefined : visible.id;
}
