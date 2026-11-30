import styles from './DashboardSkeleton.module.css';

/** Decorative bar heights (percent of the plot), shaped like a typical year; not data. */
const BAR_HEIGHTS = [62, 66, 70, 74, 78, 82, 86, 62, 62, 62, 62, 86] as const;
const TABLE_ROWS = 4;
const MONTH_CELLS = 12;

/**
 * Placeholder for the chart and table while the client data loads, with the same panels,
 * heights and spacing as the loaded dashboard, so the page does not jump when the data arrives.
 * Purely visual (`aria-hidden`): the request's live region announces the loading state.
 */
export function DashboardSkeleton() {
  return (
    <div className={styles['skeleton']} aria-hidden="true" data-testid="dashboard-skeleton">
      <div className={styles['chart']}>
        <span className={`${styles['block'] ?? ''} ${styles['heading'] ?? ''}`} />
        <div className={styles['plot']}>
          {BAR_HEIGHTS.map((height, index) => (
            <span key={index} className={`${styles['block'] ?? ''} ${styles['bar'] ?? ''}`} style={{ height: `${String(height)}%` }} />
          ))}
        </div>
        <div className={styles['legend']}>
          {[0, 1, 2].map((index) => (
            <span key={index} className={`${styles['block'] ?? ''} ${styles['legendItem'] ?? ''}`} />
          ))}
        </div>
      </div>
      <div className={styles['table']}>
        {Array.from({ length: TABLE_ROWS + 1 }, (_, row) => (
          <div key={row} className={styles['row']}>
            <span
              className={`${styles['block'] ?? ''} ${styles['name'] ?? ''}`}
              style={{ visibility: row === 0 ? 'hidden' : 'visible' }}
            />
            <div className={styles['values']}>
              {Array.from({ length: MONTH_CELLS }, (_, cell) => (
                <span key={cell} className={`${styles['block'] ?? ''} ${styles['value'] ?? ''}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
