import { describe, expect, it } from 'vitest';
import { deepFreeze, readExpectedPayload } from '../../tests/helpers/fixtures';
import { parseClientsResponse } from './parseClients';
import { toClientTree, type ClientNode } from './tree';
import { visibleRows, type VisibleRow } from './visibleRows';

const COMPANY = 'd6e00056-dce4-4ef4-b034-d6467db6187d';
const BRANCH_1 = 'd6b668e1-89a4-4467-bdf6-c9ebaf2cea5f';
const BRANCH_2 = '71da0b06-5785-4a60-9273-4df2be619ee4';
const ANNA = 'e3c4637b-2f21-4b7e-883e-b13ae1a6df6a';
const JAMES = 'afe9ebc0-6c35-4690-80b0-20e9bc0d8c7d';

function originalTree(): ClientNode {
  const result = parseClientsResponse(readExpectedPayload());
  if (!result.ok) throw new Error('The expected fixture must be valid');
  return toClientTree(result.data);
}

function expandedIn(ids: readonly string[]) {
  return (node: ClientNode) => ids.includes(node.id);
}

/** Indentation = number of ancestors; [+] collapsed, [-] expanded, nothing for leaves. */
function outline(rows: readonly VisibleRow[]): string[] {
  return rows.map((row) => {
    const marker = row.expandable ? (row.expanded ? ' [-]' : ' [+]') : '';
    return `${'  '.repeat(row.ancestors.length)}${row.node.name}${marker}`;
  });
}

describe('visibleRows', () => {
  it('shows the company and its three branches when only the company is expanded', () => {
    expect(outline(visibleRows(originalTree(), expandedIn([COMPANY])))).toStrictEqual([
      'Company [-]',
      '  Branch 1 [+]',
      '  Branch 2',
      '  Branch 3',
    ]);
  });

  it('shows only the root when nothing is expanded', () => {
    expect(outline(visibleRows(originalTree(), expandedIn([])))).toStrictEqual(['Company [+]']);
  });

  it('reveals Branch 1’s five advisers in source order; only Anna has channels', () => {
    expect(outline(visibleRows(originalTree(), expandedIn([COMPANY, BRANCH_1])))).toStrictEqual([
      'Company [-]',
      '  Branch 1 [-]',
      '    Anna Blackwood [+]',
      '    James Walker',
      '    Maria Gutierrez',
      '    Robert Chen',
      '    Sarah Smith',
      '  Branch 2',
      '  Branch 3',
    ]);
  });

  it('reveals Anna Blackwood’s three acquisition channels at the fourth level', () => {
    expect(outline(visibleRows(originalTree(), expandedIn([COMPANY, BRANCH_1, ANNA])))).toStrictEqual([
      'Company [-]',
      '  Branch 1 [-]',
      '    Anna Blackwood [-]',
      '      Existing clients',
      '      New organic',
      '      New paid',
      '    James Walker',
      '    Maria Gutierrez',
      '    Robert Chen',
      '    Sarah Smith',
      '  Branch 2',
      '  Branch 3',
    ]);
  });

  it('hides all descendants of a collapsed node, whatever their own expansion state', () => {
    const tree = originalTree();

    expect(outline(visibleRows(tree, expandedIn([COMPANY, ANNA])))).toStrictEqual([
      'Company [-]',
      '  Branch 1 [+]',
      '  Branch 2',
      '  Branch 3',
    ]);
    expect(outline(visibleRows(tree, expandedIn([BRANCH_1, ANNA])))).toStrictEqual(['Company [+]']);
  });

  it('lists each row’s ancestors from the root down to its parent', () => {
    const rows = visibleRows(originalTree(), expandedIn([COMPANY, BRANCH_1, ANNA]));
    const ancestry = rows.map((row) => [row.node.name, row.ancestors.map((ancestor) => ancestor.name)]);

    expect(ancestry.slice(0, 4)).toStrictEqual([
      ['Company', []],
      ['Branch 1', ['Company']],
      ['Anna Blackwood', ['Company', 'Branch 1']],
      ['Existing clients', ['Company', 'Branch 1', 'Anna Blackwood']],
    ]);
  });

  it('treats absent and empty child arrays as leaves, even if their ID is marked expanded', () => {
    const twelve = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
    const tree: ClientNode = {
      id: 'c',
      name: 'C',
      kind: 'company',
      values: twelve,
      children: [
        { id: 'absent', name: 'No child key', kind: 'branch', values: twelve },
        { id: 'empty', name: 'Empty children', kind: 'branch', values: twelve, children: [] },
      ],
    };

    const rows = visibleRows(tree, expandedIn(['c', 'absent', 'empty']));

    expect(rows.map((row) => [row.node.id, row.expandable, row.expanded])).toStrictEqual([
      ['c', true, true],
      ['absent', false, false],
      ['empty', false, false],
    ]);
  });

  it('returns the tree’s own nodes without modifying them', () => {
    const tree = deepFreeze(originalTree());

    const rows = visibleRows(tree, expandedIn([COMPANY, BRANCH_1]));

    expect(rows[0]?.node).toBe(tree);
    expect(tree).toStrictEqual(originalTree());
    const james = rows.find((row) => row.node.id === JAMES);
    expect(james?.node.values).toStrictEqual([12, 13, 14, 14, 15, 15, 16, 12, 12, 12, 12, 17]);
    expect(rows.some((row) => row.node.id === BRANCH_2 && row.expandable)).toBe(false);
  });
});
