import { describe, expect, it } from 'vitest';
import { nodeNamed, originalTree } from '../../tests/helpers/tree';
import { pathTo, selectionAfterToggle, visibleSelection } from './selection';
import type { ClientNode } from './tree';

const tree = originalTree();
const idOf = (name: string) => nodeNamed(tree, name).id;
const expandedNames = (...names: string[]) => (node: ClientNode) => names.includes(node.name);

describe('pathTo', () => {
  it('lists the nodes from the root down to the target', () => {
    expect(pathTo(tree, idOf('New paid'))?.map((node) => node.name)).toStrictEqual([
      'Company',
      'Branch 1',
      'Anna Blackwood',
      'New paid',
    ]);
    expect(pathTo(tree, 'not-an-id')).toBeUndefined();
  });
});

describe('visibleSelection', () => {
  it('defaults to the root without a selection or for an unknown ID', () => {
    expect(visibleSelection(tree, undefined, () => true).name).toBe('Company');
    expect(visibleSelection(tree, 'not-an-id', () => true).name).toBe('Company');
  });

  it('keeps a selection whose row is visible', () => {
    expect(visibleSelection(tree, idOf('Anna Blackwood'), expandedNames('Company', 'Branch 1')).name).toBe(
      'Anna Blackwood',
    );
    expect(visibleSelection(tree, idOf('Company'), () => false).name).toBe('Company');
  });

  it('falls back to the nearest visible ancestor when an ancestor is collapsed', () => {
    // Branch 1 collapsed while Anna Blackwood is selected → Branch 1.
    expect(visibleSelection(tree, idOf('Anna Blackwood'), expandedNames('Company')).name).toBe('Branch 1');
    // Anna collapsed while one of her channels is selected → Anna.
    expect(visibleSelection(tree, idOf('New paid'), expandedNames('Company', 'Branch 1')).name).toBe('Anna Blackwood');
    // Company collapsed → Company, even if deeper nodes are still marked expanded.
    expect(visibleSelection(tree, idOf('New paid'), expandedNames('Branch 1', 'Anna Blackwood')).name).toBe('Company');
  });
});

describe('selectionAfterToggle', () => {
  const branch1 = nodeNamed(tree, 'Branch 1');
  const anna = nodeNamed(tree, 'Anna Blackwood');

  it('moves a hidden selection to the collapsed node and does not restore it on reopen', () => {
    const open = expandedNames('Company', 'Branch 1');
    const afterCollapse = selectionAfterToggle(tree, idOf('Anna Blackwood'), branch1, open);
    expect(afterCollapse).toBe(idOf('Branch 1'));

    // Reopening Branch 1 (currently collapsed) keeps Branch 1 selected.
    expect(selectionAfterToggle(tree, afterCollapse, branch1, expandedNames('Company'))).toBe(idOf('Branch 1'));
  });

  it('leaves the selection alone when it stays visible or when a node expands', () => {
    const open = expandedNames('Company', 'Branch 1', 'Anna Blackwood');
    // Collapsing Anna does not hide Robert Chen.
    expect(selectionAfterToggle(tree, idOf('Robert Chen'), anna, open)).toBe(idOf('Robert Chen'));
    // Collapsing the selected node itself keeps it selected.
    expect(selectionAfterToggle(tree, idOf('Anna Blackwood'), anna, open)).toBe(idOf('Anna Blackwood'));
    expect(selectionAfterToggle(tree, idOf('Branch 1'), branch1, expandedNames('Company'))).toBe(idOf('Branch 1'));
    // The default (no explicit selection) stays the default.
    expect(selectionAfterToggle(tree, undefined, branch1, open)).toBeUndefined();
  });
});
