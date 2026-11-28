import { parseClientsResponse } from '../../src/domain/parseClients';
import { toClientTree, type ClientNode } from '../../src/domain/tree';
import { readExpectedPayload } from './fixtures';

/** The domain tree of the independently kept original payload. */
export function originalTree(): ClientNode {
  const result = parseClientsResponse(readExpectedPayload());
  if (!result.ok) throw new Error('The expected fixture must be valid');
  return toClientTree(result.data);
}

/** The first node called `name` (depth-first); throws if there is none. */
export function nodeNamed(root: ClientNode, name: string): ClientNode {
  if (root.name === name) return root;
  for (const child of root.children ?? []) {
    try {
      return nodeNamed(child, name);
    } catch {
      // Not in this subtree.
    }
  }
  throw new Error(`No node called ${name}`);
}
