import { useCallback, useState } from 'react';
import type { ClientNode } from '../../domain/tree';

export interface Expansion {
  readonly isExpanded: (node: ClientNode) => boolean;
  readonly toggle: (node: ClientNode) => void;
}

/**
 * Expansion state for the hierarchy table, keyed by stable node ID.
 *
 * Only the user's explicit choices are stored; nodes they have not toggled fall back to
 * `isInitiallyExpanded` (pass a stable, module-level function). Because choices are kept per
 * ID, collapsing an ancestor does not forget which descendants were open: reopening it shows
 * them as they were (provisional interaction decision, see README).
 * The state is independent of any selection and never touches the tree itself.
 */
export function useExpansion(isInitiallyExpanded: (node: ClientNode) => boolean): Expansion {
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(() => new Map());

  const isExpanded = useCallback(
    (node: ClientNode) => choices.get(node.id) ?? isInitiallyExpanded(node),
    [choices, isInitiallyExpanded],
  );

  const toggle = useCallback(
    (node: ClientNode) => {
      setChoices((previous) =>
        new Map(previous).set(node.id, !(previous.get(node.id) ?? isInitiallyExpanded(node))),
      );
    },
    [isInitiallyExpanded],
  );

  return { isExpanded, toggle };
}
