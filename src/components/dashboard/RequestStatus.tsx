export type RequestStatusProps =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly message: string }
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
 * Errors use `role="alert"`, which is announced when inserted. The retry button is a native
 * button, so it works with Enter and Space and is reachable with Tab.
 */
export function RequestStatus(props: RequestStatusProps) {
  return (
    <>
      <p role="status">{props.status === 'loading' ? props.message : ''}</p>
      {props.status === 'error' && (
        <div>
          <div role="alert">
            <h2>{props.title}</h2>
            <p>{props.message}</p>
          </div>
          <button type="button" onClick={props.onRetry}>
            Retry
          </button>
        </div>
      )}
    </>
  );
}
