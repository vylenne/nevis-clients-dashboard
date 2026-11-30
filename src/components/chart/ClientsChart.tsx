import { useId, useRef } from 'react';
import { describeChart, NEGATIVE_VALUES_MESSAGE, type ChartModel, type ChartMonth } from '../../domain/chartModel';
import { ChartDataTable } from './ChartDataTable';
import { ChartLegend } from './ChartLegend';
import { ChartTooltip } from './ChartTooltip';
import styles from './ClientsChart.module.css';
import { TOOLTIP_WIDTH, useChartTooltip } from './useChartTooltip';

export interface ClientsChartProps {
  readonly model: ChartModel;
}

/** Share of a month's slot taken by its bar (Figma: ≈87.5px bars in ≈111px slots). */
const BAR_WIDTH_RATIO = 0.8;
const BAR_CORNER_RADIUS = 4;
const SLOT_PERCENT = 100;

export const DISCREPANCY_NOTE =
  'Dashed markers and labels show reported totals where they differ from the sum of the breakdown.';

/**
 * Stacked bar chart of a prepared `ChartModel`. Purely presentational: scope, series, colours,
 * discrepancies and the axis all come from the model.
 *
 * Bars, grid and markers are SVG drawn in percentages of the plot, so the chart fills any width
 * without measuring; labels are HTML. The drawing is hidden from assistive technology, which
 * gets a summary and the chart's values as a table instead. On narrow screens the bars scroll
 * horizontally inside a keyboard-focusable region while the value axis stays in view.
 *
 * Each differing month has a persistent label with its reported total. A tooltip shows a month's
 * values on hover, tap, or the Left/Right arrow keys while the chart region has focus (see
 * `useChartTooltip`); Escape dismisses it.
 */
export function ClientsChart({ model }: ClientsChartProps) {
  const captionId = useId();
  const summaryId = useId();
  const clipPrefix = useId();
  const figureRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const active = useChartTooltip(figureRef, scrollerRef, model.scope.id);
  const slot = SLOT_PERCENT / model.months.length;
  const barWidth = slot * BAR_WIDTH_RATIO;
  const toY = (value: number) => (1 - value / model.axis.max) * 100;
  const hasDifferences = model.differingMonths.length > 0 && !model.hasNegativeValues;
  const activeMonth = active === undefined ? undefined : model.months[active.index];

  return (
    <figure ref={figureRef} className={styles['chart']} aria-labelledby={captionId}>
      {/* Visible scope name (useful when the selected row is scrolled away); the hidden prefix
          keeps the figure's accessible name "Clients per month: {scope}". */}
      <figcaption id={captionId} className={styles['heading']}>
        <span className="visually-hidden">Clients per month:</span> {model.scope.name}
      </figcaption>
      <p id={summaryId} className="visually-hidden">
        {describeChart(model)}
      </p>
      <div
        ref={scrollerRef}
        className={styles['scroller']}
        role="region"
        aria-labelledby={captionId}
        aria-describedby={summaryId}
        tabIndex={0}
      >
        {model.hasNegativeValues ? (
          <p className={styles['unsupported']}>{NEGATIVE_VALUES_MESSAGE}</p>
        ) : (
          <div className={styles['canvas']} aria-hidden="true">
            <div className={styles['yAxis']} data-y-axis="">
              <div className={styles['yTicks']}>
                {model.axis.ticks.map((tick) => (
                  <span key={tick} className={styles['yTick']} style={{ top: `${String(toY(tick))}%` }}>
                    {tick}
                  </span>
                ))}
              </div>
            </div>
            <div className={styles['plotArea']}>
              <svg className={styles['plot']} width="100%" height="100%" focusable="false">
                {active !== undefined && (
                  <rect
                    className={styles['activeBand']}
                    x={`${String(active.index * slot)}%`}
                    y="0"
                    width={`${String(slot)}%`}
                    height="100%"
                  />
                )}
                {model.axis.ticks.map((tick) => (
                  <line
                    key={tick}
                    className={styles['gridLine']}
                    x1="0"
                    x2="100%"
                    y1={`${String(toY(tick))}%`}
                    y2={`${String(toY(tick))}%`}
                  />
                ))}
                {model.months.map((month) => (
                  <Bar
                    key={month.key}
                    month={month}
                    colors={model.series.map((series) => series.color)}
                    x={month.index * slot + (slot - barWidth) / 2}
                    width={barWidth}
                    toY={toY}
                    clipId={`${clipPrefix}-bar-${String(month.index)}`}
                  />
                ))}
              </svg>
              {/* Reported totals where they differ, above the higher of the marker and the bar. */}
              {model.months
                .filter((month) => month.differs)
                .map((month) => (
                  <span
                    key={month.key}
                    className={styles['reportedLabel']}
                    data-reported-label={month.key}
                    style={{
                      left: `${String(month.index * slot + slot / 2)}%`,
                      top: `max(${String(toY(Math.max(month.reportedTotal, month.stackedTotal)))}%, var(--chart-label-clearance))`,
                    }}
                  >
                    {month.reportedTotal}
                  </span>
                ))}
            </div>
            <ol className={styles['xLabels']}>
              {model.months.map((month) => (
                <li key={month.key} data-month-slot={month.key}>
                  {month.label}
                </li>
              ))}
            </ol>
          </div>
        )}
        <ChartDataTable model={model} />
      </div>
      <ChartLegend series={model.series} />
      {hasDifferences && (
        <p className={styles['note']}>
          <svg className={styles['noteMarker']} width="16" height="8" aria-hidden="true" focusable="false">
            <line x1="0" x2="16" y1="4" y2="4" />
          </svg>
          {DISCREPANCY_NOTE}
        </p>
      )}
      {active !== undefined && activeMonth !== undefined && !model.hasNegativeValues && (
        <ChartTooltip
          model={model}
          month={activeMonth}
          left={active.left}
          top={active.top}
          width={TOOLTIP_WIDTH}
          side={active.side}
        />
      )}
    </figure>
  );
}

interface BarProps {
  readonly month: ChartMonth;
  readonly colors: readonly string[];
  /** Left edge and width, in percent of the plot width. */
  readonly x: number;
  readonly width: number;
  /** Value → percent from the top of the plot. */
  readonly toY: (value: number) => number;
  readonly clipId: string;
}

/** One month: the stacked segments (rounded as a whole) and, if it differs, the reported total. */
function Bar({ month, colors, x, width, toY, clipId }: BarProps) {
  const pct = (value: number) => `${String(value)}%`;
  const top = toY(month.stackedTotal);

  return (
    <g data-month={month.key}>
      <clipPath id={clipId}>
        <rect x={pct(x)} y={pct(top)} width={pct(width)} height={pct(100 - top)} rx={BAR_CORNER_RADIUS} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        {month.segments.map((segment, position) =>
          segment.value > 0 ? (
            <rect
              key={segment.seriesKey}
              className={styles['segment']}
              data-series={segment.seriesKey}
              x={pct(x)}
              y={pct(toY(segment.start + segment.value))}
              width={pct(width)}
              height={pct(100 - toY(segment.value))}
              fill={colors[position]}
            />
          ) : null,
        )}
      </g>
      {month.differs && (
        <g data-reported={month.reportedTotal}>
          {/* A light halo keeps the dashes visible where they cross a dark segment. */}
          {['reportedHalo', 'reportedMarker'].map((className) => (
            <line
              key={className}
              className={styles[className]}
              x1={pct(x)}
              x2={pct(x + width)}
              y1={pct(toY(month.reportedTotal))}
              y2={pct(toY(month.reportedTotal))}
            />
          ))}
        </g>
      )}
    </g>
  );
}
