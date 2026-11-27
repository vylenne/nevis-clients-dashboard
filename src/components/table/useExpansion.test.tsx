import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { deepFreeze, readExpectedPayload } from '../../../tests/helpers/fixtures';
import { parseClientsResponse } from '../../domain/parseClients';
import { toClientTree, type ClientNode } from '../../domain/tree';
import { useExpansion } from './useExpansion';

function nodes() {
  const result = parseClientsResponse(readExpectedPayload());
  if (!result.ok) throw new Error('The expected fixture must be valid');
  const company = deepFreeze(toClientTree(result.data));
  const [branch1, branch2] = company.children ?? [];
  const anna = branch1?.children?.[0];
  if (branch1 === undefined || branch2 === undefined || anna === undefined) {
    throw new Error('fixture shape changed');
  }
  return { company, branch1, branch2, anna };
}

const isCompany = (node: ClientNode) => node.kind === 'company';

describe('useExpansion', () => {
  it('uses the initial rule until the user toggles a node', () => {
    const { company, branch1, anna } = nodes();
    const { result } = renderHook(() => useExpansion(isCompany));

    expect(result.current.isExpanded(company)).toBe(true);
    expect(result.current.isExpanded(branch1)).toBe(false);
    expect(result.current.isExpanded(anna)).toBe(false);
  });

  it('toggles a collapsed node open and closed again', () => {
    const { branch1 } = nodes();
    const { result } = renderHook(() => useExpansion(isCompany));

    act(() => {
      result.current.toggle(branch1);
    });
    expect(result.current.isExpanded(branch1)).toBe(true);

    act(() => {
      result.current.toggle(branch1);
    });
    expect(result.current.isExpanded(branch1)).toBe(false);
  });

  it('collapses a node that starts expanded', () => {
    const { company } = nodes();
    const { result } = renderHook(() => useExpansion(isCompany));

    act(() => {
      result.current.toggle(company);
    });

    expect(result.current.isExpanded(company)).toBe(false);
  });

  it('keeps each node’s state independent', () => {
    const { company, branch1, branch2, anna } = nodes();
    const { result } = renderHook(() => useExpansion(isCompany));

    act(() => {
      result.current.toggle(branch1);
    });

    expect(result.current.isExpanded(company)).toBe(true);
    expect(result.current.isExpanded(branch1)).toBe(true);
    expect(result.current.isExpanded(branch2)).toBe(false);
    expect(result.current.isExpanded(anna)).toBe(false);
  });

  it('remembers descendants’ state when an ancestor is collapsed and reopened', () => {
    const { branch1, anna } = nodes();
    const { result } = renderHook(() => useExpansion(isCompany));

    act(() => {
      result.current.toggle(branch1);
      result.current.toggle(anna);
    });
    act(() => {
      result.current.toggle(branch1);
    });
    expect(result.current.isExpanded(branch1)).toBe(false);
    expect(result.current.isExpanded(anna)).toBe(true);

    act(() => {
      result.current.toggle(branch1);
    });
    expect(result.current.isExpanded(branch1)).toBe(true);
    expect(result.current.isExpanded(anna)).toBe(true);
  });
});
