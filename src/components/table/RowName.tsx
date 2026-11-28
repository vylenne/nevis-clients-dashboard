import { useId } from 'react';
import type { NodeKind } from '../../domain/tree';
import styles from './RowName.module.css';

const KIND_LABELS: Readonly<Record<NodeKind, string>> = {
  company: 'company',
  branch: 'branch',
  employee: 'adviser',
  channel: 'acquisition channel',
};

export interface RowNameProps {
  readonly name: string;
  readonly kind: NodeKind;
  /** 1 for the root. */
  readonly level: number;
  readonly parentName: string | undefined;
  readonly expandable: boolean;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

/**
 * The row-header content: indentation, disclosure button (only for nodes with children),
 * initials avatar for advisers, and the name.
 *
 * Leaf branches and advisers keep an empty chevron-sized space so their names line up with
 * expandable siblings. Channel rows have no chevron column in the design: their offset already
 * places the name under the adviser's name.
 *
 * Hierarchy reaches assistive technology through visually hidden text inside the row header
 * ("Anna Blackwood level 3 adviser, in Branch 1"), so it is read during table navigation. The disclosure
 * button also references that text as its description, so it is read when tabbing to it.
 */
export function RowName({ name, kind, level, parentName, expandable, expanded, onToggle }: RowNameProps) {
  const contextId = useId();
  const context = `level ${String(level)} ${KIND_LABELS[kind]}${parentName === undefined ? '' : `, in ${parentName}`}`;
  const label = (
    <>
      {kind === 'employee' && <Avatar name={name} />}
      <span className={styles['label']}>{name}</span>
    </>
  );

  return (
    <div className={styles['name']} data-level={level}>
      {expandable ? (
        <button
          type="button"
          className={styles['toggle']}
          aria-expanded={expanded}
          aria-describedby={contextId}
          onClick={onToggle}
        >
          <Chevron />
          {label}
        </button>
      ) : (
        <span className={styles['leaf']}>
          {kind !== 'channel' && <span className={styles['chevronSpace']} />}
          {label}
        </span>
      )}
      {/* The space keeps the name and the context as separate words in the accessible name. */}{' '}
      <span id={contextId} className="visually-hidden">
        {context}
      </span>
    </div>
  );
}

function Chevron() {
  return (
    <svg className={styles['chevron']} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Provisional: no avatar images exist in the data, so advisers get deterministic initials. */
function Avatar({ name }: { readonly name: string }) {
  return (
    <span className={styles['avatar']} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word !== '');
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}
