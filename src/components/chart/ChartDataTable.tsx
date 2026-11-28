import type { ChartModel } from '../../domain/chartModel';

export interface ChartDataTableProps {
  readonly model: ChartModel;
}

/**
 * The chart's values as a table, for assistive technology only (visually hidden). With a
 * breakdown it lists each series, the stacked sum and the scope's reported total per month, so
 * discrepancies are explicit; without one it lists the scope's own values.
 */
export function ChartDataTable({ model }: ChartDataTableProps) {
  const breakdown = model.breakdownKind !== undefined;

  return (
    <table className="visually-hidden">
      <caption>Chart data for {model.scope.name}</caption>
      <thead>
        <tr>
          <th scope="col">Month</th>
          {model.series.map((series) => (
            <th key={series.key} scope="col">
              {series.name}
            </th>
          ))}
          {breakdown && (
            <>
              <th scope="col">Sum of breakdown</th>
              <th scope="col">Reported total for {model.scope.name}</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {model.months.map((month) => (
          <tr key={month.key}>
            <th scope="row">{month.label}</th>
            {month.segments.map((segment) => (
              <td key={segment.seriesKey}>{segment.value}</td>
            ))}
            {breakdown && (
              <>
                <td>{month.stackedTotal}</td>
                <td>
                  {month.reportedTotal}
                  {month.differs ? ' (differs)' : ''}
                </td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
