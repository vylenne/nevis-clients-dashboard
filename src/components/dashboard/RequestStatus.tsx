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
 * Its text is visually hidden: while loading, the dashboard skeleton is the visual cue, and on
 * success the loaded content itself is the confirmation. Errors use `role="alert"` (announced on
 * insertion) and the status region is emptied meanwhile, so nothing is announced twice. The retry
 * button is a native button, so it works with Enter and Space and is reachable with Tab.
 */
export function RequestStatus(props: RequestStatusProps) {
  return (
    <>
      <p role="status" className="visually-hidden">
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

