import type { ChartSeries } from '../../domain/chartModel';
import styles from './ClientsChart.module.css';

export interface ChartLegendProps {
  readonly series: readonly ChartSeries[];
}

/** Informational legend: the series shown, in stack order (bottom to top). Not interactive. */
export function ChartLegend({ series }: ChartLegendProps) {
  return (
    <ul className={styles['legend']} aria-label="Legend">
      {series.map((item) => (
        <li key={item.key} className={styles['legendItem']}>
          <span className={styles['swatch']} style={{ backgroundColor: item.color }} aria-hidden="true" />
          {item.name}
        </li>
      ))}
    </ul>
  );
}
