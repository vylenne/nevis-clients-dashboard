import { describe, expect, it } from 'vitest';
import { deepFreeze, readExpectedPayload } from '../../tests/helpers/fixtures';
import { parseClientsResponse } from './parseClients';
import type { CompanyDto } from './transport';
import { toClientTree, type ClientNode } from './tree';

function originalCompany(): CompanyDto {
  const result = parseClientsResponse(readExpectedPayload());
  if (!result.ok) throw new Error('The expected fixture must be valid');
  return result.data;
}

/** Depth-first listing used to compare the whole tree against hand-written expectations. */
function listNodes(node: ClientNode): string[] {
  return [`${node.kind}: ${node.name}`, ...(node.children ?? []).flatMap(listNodes)];
}

function child(node: ClientNode, index: number): ClientNode {
  const found = node.children?.[index];
  if (found === undefined) throw new Error(`${node.name} has no child at ${String(index)}`);
  return found;
}

const TWELVE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

describe('toClientTree', () => {
  it('preserves source order and assigns a kind per level', () => {
    expect(listNodes(toClientTree(originalCompany()))).toStrictEqual([
      'company: Company',
      'branch: Branch 1',
      'employee: Anna Blackwood',
      'channel: Existing clients',
      'channel: New organic',
      'channel: New paid',
      'employee: James Walker',
      'employee: Maria Gutierrez',
      'employee: Robert Chen',
      'employee: Sarah Smith',
      'branch: Branch 2',
      'branch: Branch 3',
    ]);
  });

  it('preserves IDs, names and every value', () => {
    const tree = toClientTree(originalCompany());
    const anna = child(child(tree, 0), 0);

    expect(tree.id).toBe('d6e00056-dce4-4ef4-b034-d6467db6187d');
    expect(tree.values).toStrictEqual([250, 267, 284, 301, 317, 334, 350, 250, 250, 250, 250, 350]);
    expect(anna).toMatchObject({
      id: 'e3c4637b-2f21-4b7e-883e-b13ae1a6df6a',
      name: 'Anna Blackwood',
      values: [25, 26, 28, 31, 32, 34, 38, 27, 27, 27, 27, 38],
    });
    expect(child(anna, 2)).toStrictEqual({
      id: 'abbf873a-a0eb-46b8-b4cf-dc58e5f7a2d7',
      name: 'New paid',
      kind: 'channel',
      values: [0, 0, 1, 1, 2, 1, 0, 2, 1, 1, 1, 2],
    });
    expect(child(tree, 2)).toStrictEqual({
      id: '63b01d42-922f-43ff-b0f8-2f3484e74c43',
      name: 'Branch 3',
      kind: 'branch',
      values: [27, 30, 34, 36, 39, 41, 42, 28, 28, 28, 28, 45],
    });
  });

  it('keeps known parent/child discrepancies instead of reconciling them', () => {
    const tree = toClientTree(originalCompany());
    const branch1 = child(tree, 0);

    // Company May 2024: 301 reported; branches 156 + 87 + 36 = 279.
    expect(tree.values[3]).toBe(301);
    expect([0, 1, 2].map((i) => child(tree, i).values[3])).toStrictEqual([156, 87, 36]);
    // Branch 1 Aug 2024: 214 reported; advisers 38 + 16 + 51 + 58 + 53 = 216.
    expect(branch1.values[6]).toBe(214);
    expect([0, 1, 2, 3, 4].map((i) => child(branch1, i).values[6])).toStrictEqual([38, 16, 51, 58, 53]);
  });

  it('omits children where the source has no child array', () => {
    const tree = toClientTree(originalCompany());
    const branch1 = child(tree, 0);

    expect(Object.hasOwn(child(tree, 1), 'children')).toBe(false); // Branch 2
    expect(Object.hasOwn(child(branch1, 1), 'children')).toBe(false); // James Walker
    expect(Object.hasOwn(child(child(branch1, 0), 0), 'children')).toBe(false); // Existing clients
  });

  it('keeps an explicitly empty child array as an empty array', () => {
    const tree = toClientTree({
      id: 'c',
      name: 'C',
      values: TWELVE,
      branches: [{ id: 'b', name: 'B', values: TWELVE, employees: [] }],
    });

    expect(child(tree, 0).children).toStrictEqual([]);
  });

  it('does not mutate its input or share value arrays with it', () => {
    const input = deepFreeze(originalCompany());

    const tree = toClientTree(input);

    expect(input).toStrictEqual(originalCompany());
    expect(tree.values).not.toBe(input.values);
  });
});
