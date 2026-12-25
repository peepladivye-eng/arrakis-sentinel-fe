import { scaleLinear } from 'd3-scale';
import { line as d3Line } from 'd3-shape';
import { extraCopy } from '../../../../config/copy/extra.en';
import { Badge, Panel } from '../../../primitives';

export interface ReplayTickEntry {
  readonly tick: number;
  readonly risk: number;
  readonly drivers: readonly string[];
  readonly routeReplanned: boolean;
  readonly sensorConsistency: number;
  readonly sensorTrust: number;
}

export interface ReplayPanelProps {
  readonly unitLabel?: string;
  readonly entries: readonly ReplayTickEntry[];
  readonly warningTick?: number | null;
  readonly dataSource?: 'mock' | 'measured';
  readonly title?: string;
  readonly className?: string;
}

const copy = extraCopy.extra.replay;
const badgeCopy = extraCopy.extra.badges;

const WARNING_THRESHOLD = 0.45;
const CHART_WIDTH = 420;
const CHART_HEIGHT = 128;
const CHART_MARGIN = { top: 12, right: 12, bottom: 24, left: 32 };

function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function ReplayChart({ entries }: { readonly entries: readonly ReplayTickEntry[] }) {
  const innerWidth = CHART_WIDTH - CHART_MARGIN.left - CHART_MARGIN.right;
  const innerHeight = CHART_HEIGHT - CHART_MARGIN.top - CHART_MARGIN.bottom;
  const ticks = entries.map((e) => e.tick);
  const minTick = Math.min(...ticks);
  const maxTick = Math.max(...ticks);
  const xDomainMax = maxTick === minTick ? minTick + 1 : maxTick;

  const xScale = scaleLinear().domain([minTick, xDomainMax]).range([0, innerWidth]);
  const yScale = scaleLinear().domain([0, 1]).range([innerHeight, 0]);

  const riskLine =
    d3Line<ReplayTickEntry>()
      .x((d) => xScale(d.tick))
      .y((d) => yScale(clampUnit(d.risk)))(entries) ?? '';

  const trustLine =
    d3Line<ReplayTickEntry>()
      .x((d) => xScale(d.tick))
      .y((d) => yScale(clampUnit(d.sensorTrust)))(entries) ?? '';

  const thresholdY = yScale(WARNING_THRESHOLD);
  const yTicks = [0, 0.45, 1];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono uppercase tracking-wider text-text-dim">{copy.windowLabel}</span>
        <div className="flex items-center gap-3 font-mono text-xs text-text-dim">
          <span className="flex items-center gap-1">
            <span className="inline-block h-0.5 w-3 bg-threat" aria-hidden="true" />
            {copy.riskSeriesLabel}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-0.5 w-3 bg-trust" aria-hidden="true" />
            {copy.trustSeriesLabel}
          </span>
        </div>
      </div>

      <svg
        role="img"
        aria-label={copy.chartLabel}
        data-testid="replay-chart"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="h-32 w-full rounded border border-panel-border bg-surface-2/30"
      >
        <g transform={`translate(${CHART_MARGIN.left}, ${CHART_MARGIN.top})`}>
          {yTicks.map((val) => (
            <g key={val}>
              <line
                x1={0}
                x2={innerWidth}
                y1={yScale(val)}
                y2={yScale(val)}
                stroke={val === WARNING_THRESHOLD ? 'var(--warn)' : 'var(--line)'}
                strokeWidth={1}
                strokeDasharray={val === WARNING_THRESHOLD ? '4 3' : undefined}
              />
              <text
                x={-6}
                y={yScale(val) + 3}
                textAnchor="end"
                fill={val === WARNING_THRESHOLD ? 'var(--warn)' : 'var(--text-dim)'}
                fontSize={10}
                fontFamily="var(--font-mono)"
              >
                {val.toFixed(2)}
              </text>
            </g>
          ))}

          {trustLine && (
            <path
              d={trustLine}
              fill="none"
              stroke="var(--trust)"
              strokeWidth={1.5}
              strokeDasharray="3 2"
              opacity={0.85}
            />
          )}

          {riskLine && (
            <path
              d={riskLine}
              fill="none"
              stroke="var(--threat)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {entries.map((entry) => {
            const cx = xScale(entry.tick);
            const cy = yScale(clampUnit(entry.risk));
            if (entry.routeReplanned) {
              return (
                <rect
                  key={entry.tick}
                  x={cx - 3}
                  y={cy - 3}
                  width={6}
                  height={6}
                  fill="var(--spice)"
                  stroke="var(--bg)"
                  strokeWidth={1}
                />
              );
            }
            if (entry.risk >= WARNING_THRESHOLD) {
              return (
                <circle
                  key={entry.tick}
                  cx={cx}
                  cy={cy}
                  r={2.5}
                  fill="var(--threat)"
                />
              );
            }
            return null;
          })}

          <text
            x={0}
            y={innerHeight + 16}
            fill="var(--text-dim)"
            fontSize={10}
            fontFamily="var(--font-mono)"
          >
            t{minTick}
          </text>
          <text
            x={innerWidth}
            y={innerHeight + 16}
            textAnchor="end"
            fill="var(--text-dim)"
            fontSize={10}
            fontFamily="var(--font-mono)"
          >
            t{maxTick}
          </text>
          <text
            x={innerWidth}
            y={thresholdY - 4}
            textAnchor="end"
            fill="var(--warn)"
            fontSize={9}
            fontFamily="var(--font-mono)"
          >
            {copy.thresholdLabel}
          </text>
        </g>
      </svg>
    </div>
  );
}

export function ReplayPanel({
  unitLabel,
  entries,
  warningTick = null,
  dataSource,
  title = copy.title,
  className = '',
}: ReplayPanelProps) {
  const displayTitle = unitLabel ? `${title} · ${unitLabel}` : title;
  const action = dataSource ? (
    <Badge
      tone={dataSource === 'measured' ? 'trust' : 'warn'}
      icon={dataSource === 'measured' ? 'shield-check' : 'alert-triangle'}
    >
      {dataSource === 'measured' ? badgeCopy.measured : badgeCopy.mock}
    </Badge>
  ) : undefined;

  const isEmpty = entries.length === 0;
  const headline =
    !isEmpty && warningTick !== null
      ? `${copy.warningHeadlinePrefix} t${warningTick}`
      : copy.noWarning;

  return (
    <Panel
      title={displayTitle}
      action={action}
      data-testid="panel-replay-content"
      className={className}
    >
      <div className="flex flex-col gap-3">
        <div
          data-testid="replay-headline"
          className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
            warningTick !== null && !isEmpty
              ? 'border-warn/50 bg-warn/10 text-warn'
              : 'border-line bg-surface-2/40 text-text-dim'
          }`}
        >
          <span className="font-mono">{headline}</span>
          {!isEmpty && warningTick !== null && (
            <Badge tone="warn" icon="alert-triangle">
              t{warningTick}
            </Badge>
          )}
        </div>

        {isEmpty ? (
          <p data-testid="replay-empty" className="py-6 text-center font-sans text-xs text-text-dim">
            {copy.emptyHint}
          </p>
        ) : (
          <>
            <ReplayChart entries={entries} />

            <div className="max-h-60 overflow-auto rounded border border-panel-border">
              <table className="w-full border-collapse text-left font-mono text-xs">
                <thead className="sticky top-0 bg-surface-2 text-text-dim">
                  <tr>
                    <th className="border-b border-panel-border px-2 py-1.5 font-medium">
                      {copy.columns.tick}
                    </th>
                    <th className="border-b border-panel-border px-2 py-1.5 font-medium">
                      {copy.columns.risk}
                    </th>
                    <th className="border-b border-panel-border px-2 py-1.5 font-medium">
                      {copy.columns.drivers}
                    </th>
                    <th className="border-b border-panel-border px-2 py-1.5 font-medium">
                      {copy.columns.replan}
                    </th>
                    <th className="border-b border-panel-border px-2 py-1.5 font-medium">
                      {copy.columns.consistency}
                    </th>
                    <th className="border-b border-panel-border px-2 py-1.5 font-medium">
                      {copy.columns.trust}
                    </th>
                  </tr>
                </thead>
                <tbody data-testid="replay-rows">
                  {entries.map((entry) => {
                    const highRisk = entry.risk >= WARNING_THRESHOLD;
                    return (
                      <tr
                        key={entry.tick}
                        data-testid={`replay-row-${entry.tick}`}
                        className="border-b border-panel-border/50 last:border-b-0"
                      >
                        <td className="px-2 py-1 tabular-nums text-text-dim">t{entry.tick}</td>
                        <td
                          className={`px-2 py-1 tabular-nums ${
                            highRisk ? 'text-threat' : 'text-text'
                          }`}
                        >
                          {entry.risk.toFixed(2)}
                        </td>
                        <td className="px-2 py-1 font-sans text-text">
                          {entry.drivers.length > 0 ? entry.drivers.join(', ') : '—'}
                        </td>
                        <td className="px-2 py-1">
                          {entry.routeReplanned ? (
                            <Badge tone="spice">{copy.replannedYes}</Badge>
                          ) : (
                            <span className="text-text-dim">{copy.replannedNo}</span>
                          )}
                        </td>
                        <td className="px-2 py-1 tabular-nums text-text">
                          {entry.sensorConsistency.toFixed(2)}
                        </td>
                        <td
                          className={`px-2 py-1 tabular-nums ${
                            entry.sensorTrust < 0.35
                              ? 'text-threat'
                              : entry.sensorTrust < 0.6
                                ? 'text-warn'
                                : 'text-trust'
                          }`}
                        >
                          {entry.sensorTrust.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
