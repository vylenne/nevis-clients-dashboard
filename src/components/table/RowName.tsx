import { useId } from 'react';
import { NODE_KIND_LABELS, type NodeKind } from '../../domain/tree';
import styles from './RowName.module.css';

export interface RowNameProps {
  readonly name: string;
  readonly kind: NodeKind;
  /** 1 for the root. */
  readonly level: number;
  readonly parentName: string | undefined;
  readonly expandable: boolean;
  readonly expanded: boolean;
  /** Whether this node is the chart scope. */
  readonly selected: boolean;
  readonly onToggle: () => void;
  readonly onSelect: () => void;
  /** Class name for the `<th>` (layout comes from the table). */
  readonly className?: string | undefined;
}

/**
 * The row header: indentation, a disclosure button (only for nodes with children), the
 * adviser avatar, and a button with the name that makes the node the chart scope. The two actions are
 * separate controls, so expanding never selects and selecting never expands.
 *
 * Leaf branches and advisers keep an empty chevron-sized space so their names line up with
 * expandable siblings. Channel rows have no chevron column in the design: their offset already
 * places the name under the adviser's name.
 *
 * Hierarchy reaches assistive technology through visually hidden text ("level 3 adviser, in
 * Branch 1"). The header cell is labelled by the name plus that text, so table navigation reads
 * "Anna Blackwood level 3 adviser, in Branch 1" and not the buttons' labels; both buttons use
 * the text as their description.
 */
export function RowName({
  name,
  kind,
  level,
  parentName,
  expandable,
  expanded,
  selected,
  onToggle,
  onSelect,
  className,
}: RowNameProps) {
  const nameId = useId();
  const contextId = useId();
  const context = `level ${String(level)} ${NODE_KIND_LABELS[kind]}${parentName === undefined ? '' : `, in ${parentName}`}`;

  return (
    <th scope="row" className={className} aria-labelledby={`${nameId} ${contextId}`}>
      <div className={styles['name']} data-level={level}>
        {expandable ? (
          <button
            type="button"
            className={styles['toggle']}
            aria-expanded={expanded}
            aria-labelledby={nameId}
            aria-describedby={contextId}
            onClick={onToggle}
          >
            <Chevron />
          </button>
        ) : (
          kind !== 'channel' && <span className={styles['chevronSpace']} />
        )}
        {/* Decorative, so outside the button: the button's visible text is exactly the name. */}
        {kind === 'employee' && <Avatar name={name} />}
        <button
          type="button"
          className={styles['select']}
          aria-label={`Show ${name} in chart`}
          aria-pressed={selected}
          aria-describedby={contextId}
          onClick={onSelect}
        >
          <span id={nameId} className={styles['label']}>
            {name}
          </span>
        </button>
        {/* Keeps the name and the context as separate words in copied text. */}{' '}
        <span id={contextId} className="visually-hidden">
          {context}
        </span>
      </div>
    </th>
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
