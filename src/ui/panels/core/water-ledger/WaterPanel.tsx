import { scaleLinear } from 'd3-scale';
import { area as d3Area, line as d3Line } from 'd3-shape';
import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, Panel, Stat } from '../../../primitives';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

/** @deprecated Use WaterForecastProps instead. */
export interface OutpostWaterRow {
  id: string;
  label: string;
  tankKl: number;
  capacityKl: number;
  p10: number;
  p50: number;
  p90: number;
  shortage: boolean;
}

export interface ForecastPoint {
  offsetH: number;
  p10: number;
  p50: number;
  p90: number;
}

/** @deprecated compat shim – use WaterForecastProps directly */
export interface WaterPanelCompatProps {
  outposts?: readonly OutpostWaterRow[];
  selectedOutpostId?: string | null;
  onSelectOutpost?: (id: string) => void;
}

export interface WaterForecastProps extends WaterPanelCompatProps {
  reserveKl?: number;
  reserveStatus?: 'stable' | 'low' | 'critical';
  forecastPoints?: readonly ForecastPoint[];
  watchKl?: number;
  floorKl?: number;
  horizonHours?: number;
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
}

/** @deprecated */
export type WaterPanelProps = WaterForecastProps;

const CHART_W = 420;
const CHART_H = 180;
const MARGIN = { top: 12, right: 16, bottom: 32, left: 44 };

function statusTone(s: 'stable' | 'low' | 'critical'): 'trust' | 'warn' | 'threat' {
  if (s === 'stable') return 'trust';
  if (s === 'low') return 'warn';
  return 'threat';
}

function statusLabel(s: 'stable' | 'low' | 'critical'): string {
  if (s === 'stable') return coreCopy.core.water.stable;
  if (s === 'low') return coreCopy.core.water.low;
  return coreCopy.core.water.critical;
}

function statusIcon(s: 'stable' | 'low' | 'critical'): 'shield-check' | 'alert-triangle' | 'shield-x' {
  if (s === 'stable') return 'shield-check';
  if (s === 'low') return 'alert-triangle';
  return 'shield-x';
}

export function WaterPanel({
  reserveKl = 0,
  reserveStatus = 'stable' as const,
  forecastPoints = [],
  watchKl = 40,
  floorKl = 20,
  horizonHours = 24,
  isMock = false,
  error = null,
  onRetry,
  testId = 'panel-water-forecast',
}: WaterForecastProps) {
  const title = coreCopy.core.water.forecastTitle;

  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
      <Badge tone={statusTone(reserveStatus)} icon={statusIcon(reserveStatus)}>
        {statusLabel(reserveStatus)}
      </Badge>
    </div>
  );

  const innerW = CHART_W - MARGIN.left - MARGIN.right;
  const innerH = CHART_H - MARGIN.top - MARGIN.bottom;

  const allKl = forecastPoints.flatMap((p) => [p.p10, p.p50, p.p90, watchKl, floorKl]);
  const minKl = allKl.length > 0 ? Math.min(...allKl) : 0;
  const maxKl = allKl.length > 0 ? Math.max(...allKl) : 100;
  const pad = (maxKl - minKl) * 0.12 || 5;

  const xScale = scaleLinear().domain([0, horizonHours]).range([0, innerW]);
  const yScale = scaleLinear().domain([Math.max(0, minKl - pad), maxKl + pad]).range([innerH, 0]);

  const bandPath =
    forecastPoints.length > 1
      ? (d3Area<ForecastPoint>()
          .x((d) => xScale(d.offsetH))
          .y0((d) => yScale(d.p10))
          .y1((d) => yScale(d.p90))(forecastPoints as ForecastPoint[]) ?? '')
      : '';

  const medianPath =
    forecastPoints.length > 1
      ? (d3Line<ForecastPoint>()
          .x((d) => xScale(d.offsetH))
          .y((d) => yScale(d.p50))(forecastPoints as ForecastPoint[]) ?? '')
      : '';

  const watchY = yScale(watchKl);
  const floorY = yScale(floorKl);

  const xTicks = [0, horizonHours * 0.25, horizonHours * 0.5, horizonHours * 0.75, horizonHours];
  const yTicks = yScale.ticks(4);

  function xLabel(h: number): string {
    if (h === 0) return coreCopy.core.water.nowLabel;
    return `+${Math.round(h)}h`;
  }

  return (
    <Panel title={title} action={action} data-testid={testId} className="h-full w-full">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="water-error" />
      ) : (
        <div className="flex flex-col gap-3">
          {/* Reserve headline */}
          <div className="flex items-baseline gap-3">
            <Stat
              label={coreCopy.core.water.reserveLabel}
              value={reserveKl.toFixed(1)}
              unit={coreCopy.core.common.kilolitresSuffix}
              tone={statusTone(reserveStatus)}
              size="lg"
            />
          </div>

          {forecastPoints.length === 0 ? (
            <PanelEmptyState message={coreCopy.core.water.empty} testId="water-empty" />
          ) : (
            <>
              <svg
                role="img"
                aria-label={`${title} chart: reserve forecast with watch and floor lines`}
                data-testid="water-forecast-chart"
                viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                className="w-full"
              >
                <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
                  {/* Grid lines */}
                  {yTicks.map((v) => (
                    <line
                      key={v}
                      x1={0} x2={innerW}
                      y1={yScale(v)} y2={yScale(v)}
                      stroke="var(--line)" strokeWidth={1}
                    />
                  ))}
                  {/* y-axis labels */}
                  {yTicks.map((v) => (
                    <text
                      key={v}
                      x={-6} y={yScale(v) + 3}
                      textAnchor="end"
                      fill="var(--text-dim)"
                      fontSize={10}
                      fontFamily="var(--font-mono)"
                    >
                      {Math.round(v)}
                    </text>
                  ))}

                  {/* P10–P90 band */}
                  {bandPath && (
                    <path d={bandPath} fill="var(--water)" fillOpacity={0.18} stroke="none" />
                  )}

                  {/* Watch line */}
                  <line
                    x1={0} x2={innerW}
                    y1={watchY} y2={watchY}
                    stroke="var(--warn)" strokeWidth={1} strokeDasharray="4 3"
                    aria-label={coreCopy.core.water.watchLabel}
                  />
                  <text
                    x={innerW + 3} y={watchY + 3}
                    fill="var(--warn)" fontSize={9}
                    fontFamily="var(--font-mono)"
                  >
                    {coreCopy.core.water.watchLabel}
                  </text>

                  {/* Floor line */}
                  <line
                    x1={0} x2={innerW}
                    y1={floorY} y2={floorY}
                    stroke="var(--threat)" strokeWidth={1} strokeDasharray="4 3"
                    aria-label={coreCopy.core.water.floorLabel}
                  />
                  <text
                    x={innerW + 3} y={floorY + 3}
                    fill="var(--threat)" fontSize={9}
                    fontFamily="var(--font-mono)"
                  >
                    {coreCopy.core.water.floorLabel}
                  </text>

                  {/* Median line */}
                  {medianPath && (
                    <path
                      d={medianPath}
                      fill="none"
                      stroke="var(--water)"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={0.85}
                    />
                  )}

                  {/* x-axis labels */}
                  {xTicks.map((h) => (
                    <text
                      key={h}
                      x={xScale(h)}
                      y={innerH + 20}
                      textAnchor="middle"
                      fill="var(--text-dim)"
                      fontSize={10}
                      fontFamily="var(--font-mono)"
                    >
                      {xLabel(h)}
                    </text>
                  ))}
                </g>
              </svg>

              {/* Legend */}
              <div className="flex flex-wrap gap-3 font-mono text-xs text-text-dim">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-0.5 w-4 bg-[color:var(--water)] opacity-85" aria-hidden="true" />
                  {coreCopy.core.water.bandLabel}
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-0.5 w-4 border-t border-dashed border-[color:var(--warn)]" aria-hidden="true" />
                  {coreCopy.core.water.watchLabel} {watchKl.toFixed(1)} {coreCopy.core.common.kilolitresSuffix}
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-0.5 w-4 border-t border-dashed border-[color:var(--threat)]" aria-hidden="true" />
                  {coreCopy.core.water.floorLabel} {floorKl.toFixed(1)} {coreCopy.core.common.kilolitresSuffix}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
