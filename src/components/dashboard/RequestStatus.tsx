import styles from './RequestStatus.module.css';

export type RequestStatusProps =
  | { readonly status: 'loading'; readonly message: string }
  | { readonly status: 'success'; readonly message: string }
  | {
      readonly status: 'error';
      readonly title: string;
      readonly message: string;
      readonly onRetry: () => void;
    };

/**
 * Accessible request feedback.
 *
 * The polite `role="status"` region stays mounted in every state, so screen readers announce
 * changes to its text (a live region inserted together with its text is often not announced).
 * Loading text is visible; the success message is visually hidden, because the loaded content
 * itself is the visual confirmation. Errors use `role="alert"` (announced on insertion) and the
 * status region is emptied (and visually hidden) meanwhile, so nothing is announced twice. The retry button is a
 * native button, so it works with Enter and Space and is reachable with Tab.
 */
export function RequestStatus(props: RequestStatusProps) {
  return (
    <>
      <p role="status" className={statusClassName(props.status)}>
        {props.status === 'error' ? '' : props.message}
      </p>
      {props.status === 'error' && (
        <div className={styles['error']}>
          <div role="alert">
            <h2 className={styles['errorTitle']}>{props.title}</h2>
            <p className={styles['errorMessage']}>{props.message}</p>
          </div>
          <button type="button" className={styles['retry']} onClick={props.onRetry}>
            Retry
          </button>
        </div>
      )}
    </>
  );
}

/** The live region keeps the same element in every state; only its presentation changes. */
function statusClassName(status: RequestStatusProps['status']): string | undefined {
  return status === 'loading' ? styles['loading'] : 'visually-hidden';
}
