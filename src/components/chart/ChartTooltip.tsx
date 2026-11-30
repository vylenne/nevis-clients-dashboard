import { explainDifference, formatSignedDifference, type ChartModel, type ChartMonth } from '../../domain/chartModel';
import styles from './ClientsChart.module.css';

export interface ChartTooltipProps {
  readonly model: ChartModel;
  readonly month: ChartMonth;
  /** Position inside the chart panel, in px. */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  /** Side of the month's column the tooltip is on; an invisible bridge covers the gap to it. */
  readonly side: 'left' | 'right';
}

/**
 * A month's values: the series in legend order (bottom of the stack first), then either the
 * total or, where the reported total differs, the sum of the breakdown, the reported total, the
 * signed difference (reported minus breakdown) and a one-line explanation.
 *
 * Visual only (`aria-hidden`): assistive technology gets the same figures from the chart's data
 * table, so the tooltip never duplicates announcements.
 */
export function ChartTooltip({ model, month, left, top, width, side }: ChartTooltipProps) {
  const rows = model.series.map((series, position) => ({ series, value: month.segments[position]?.value }));
  const breakdown = model.breakdownKind !== undefined;

  return (
    <div
      className={styles['tooltip']}
      style={{ left, top, width }}
      aria-hidden="true"
      data-tooltip-month={month.key}
      data-side={side}
    >
      <p className={styles['tooltipTitle']}>{month.label}</p>
      <dl className={styles['tooltipList']}>
        {rows.map(({ series, value }) => (
          <div key={series.key} className={styles['tooltipRow']}>
            <dt>
              <span className={styles['swatch']} style={{ backgroundColor: series.color }} />
              {series.name}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {breakdown && (
        <dl className={`${styles['tooltipList'] ?? ''} ${styles['tooltipTotals'] ?? ''}`}>
          {month.differs ? (
            <>
              <div className={styles['tooltipRow']}>
                <dt>Sum of breakdown</dt>
                <dd>{month.stackedTotal}</dd>
              </div>
              <div className={styles['tooltipRow']}>
                <dt>Reported total</dt>
                <dd>{month.reportedTotal}</dd>
              </div>
              <div className={styles['tooltipRow']}>
                <dt>Difference</dt>
                <dd>{formatSignedDifference(month.difference)}</dd>
              </div>
            </>
          ) : (
            <div className={styles['tooltipRow']}>
              <dt>Total</dt>
              <dd>{month.reportedTotal}</dd>
            </div>
          )}
        </dl>
      )}
      {breakdown && month.differs && <p className={styles['tooltipNote']}>{explainDifference(month)}</p>}
    </div>
  );
}
