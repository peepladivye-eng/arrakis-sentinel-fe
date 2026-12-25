import { scaleLinear, scaleSqrt } from 'd3-scale';
import { extraCopy } from '../../../../config/copy/extra.en';
import { Badge, Panel, Stat } from '../../../primitives';

export interface ParetoWeights {
  readonly beta: number;
  readonly profit: number;
}

export interface ParetoPlan {
  readonly id: string;
  readonly label?: string;
  readonly weights: ParetoWeights;
  readonly expTonnes: number;
  readonly expLoss: number;
  readonly waterUse: number;
  readonly selected?: boolean;
}

export interface ParetoPanelProps {
  readonly plans: readonly ParetoPlan[];
  readonly selectedId?: string;
  readonly onSelect?: (plan: ParetoPlan) => void;
  readonly dataSource?: 'mock' | 'measured';
  readonly title?: string;
  readonly className?: string;
}

const copy = extraCopy.extra.pareto;
const badgeCopy = extraCopy.extra.badges;

const PLOT_WIDTH = 440;
const PLOT_HEIGHT = 240;
const PLOT_MARGIN = { top: 18, right: 22, bottom: 40, left: 56 };

function computeDomain(values: readonly number[], padFraction: number): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    const pad = Math.abs(min) * padFraction || 1;
    return [Math.max(0, min - pad), max + pad];
  }
  const pad = (max - min) * padFraction;
  return [Math.max(0, min - pad), max + pad];
}

export function ParetoPanel({
  plans,
  selectedId,
  onSelect,
  dataSource,
  title = copy.title,
  className = '',
}: ParetoPanelProps) {
  const action = dataSource ? (
    <Badge
      tone={dataSource === 'measured' ? 'trust' : 'warn'}
      icon={dataSource === 'measured' ? 'shield-check' : 'alert-triangle'}
    >
      {dataSource === 'measured' ? badgeCopy.measured : badgeCopy.mock}
    </Badge>
  ) : undefined;

  const activePlan =
    plans.find((p) => (selectedId !== undefined ? p.id === selectedId : p.selected)) ?? null;

  const innerWidth = PLOT_WIDTH - PLOT_MARGIN.left - PLOT_MARGIN.right;
  const innerHeight = PLOT_HEIGHT - PLOT_MARGIN.top - PLOT_MARGIN.bottom;

  const xValues = plans.map((p) => p.expTonnes);
  const yValues = plans.map((p) => p.expLoss);
  const waterValues = plans.map((p) => p.waterUse);

  const xDomain = plans.length > 0 ? computeDomain(xValues, 0.12) : [0, 100];
  const yDomain = plans.length > 0 ? computeDomain(yValues, 0.15) : [0, 100];
  const wMin = plans.length > 0 ? Math.min(...waterValues) : 0;
  const wMax = plans.length > 0 ? Math.max(...waterValues) : 1;

  const xScale = scaleLinear().domain(xDomain).range([0, innerWidth]);
  const yScale = scaleLinear().domain(yDomain).range([innerHeight, 0]);
  const rScale = scaleSqrt()
    .domain([wMin === wMax ? 0 : wMin, Math.max(1, wMax)])
    .range([6, 16]);

  const xTicks = xScale.ticks(4);
  const yTicks = yScale.ticks(4);

  return (
    <Panel
      title={title}
      action={action}
      data-testid="panel-pareto-content"
      className={className}
    >
      {plans.length === 0 ? (
        <p data-testid="pareto-empty" className="py-6 text-center font-sans text-xs text-text-dim">
          {copy.empty}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-end gap-2 font-mono text-xs text-text-dim">
            <span>{copy.sizeLegend}</span>
          </div>

          <svg
            role="img"
            aria-label={copy.chartLabel}
            data-testid="pareto-scatter"
            viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`}
            className="h-60 w-full rounded border border-panel-border bg-surface-2/30"
          >
            <g transform={`translate(${PLOT_MARGIN.left}, ${PLOT_MARGIN.top})`}>
              {yTicks.map((t) => (
                <g key={`y-${t}`}>
                  <line
                    x1={0}
                    x2={innerWidth}
                    y1={yScale(t)}
                    y2={yScale(t)}
                    stroke="var(--line)"
                    strokeWidth={1}
                  />
                  <text
                    x={-8}
                    y={yScale(t) + 3}
                    textAnchor="end"
                    fill="var(--text-dim)"
                    fontSize={10}
                    fontFamily="var(--font-mono)"
                  >
                    {Math.round(t)}
                  </text>
                </g>
              ))}

              {xTicks.map((t) => (
                <g key={`x-${t}`}>
                  <line
                    x1={xScale(t)}
                    x2={xScale(t)}
                    y1={0}
                    y2={innerHeight}
                    stroke="var(--line)"
                    strokeWidth={1}
                    strokeDasharray="2 3"
                  />
                  <text
                    x={xScale(t)}
                    y={innerHeight + 16}
                    textAnchor="middle"
                    fill="var(--text-dim)"
                    fontSize={10}
                    fontFamily="var(--font-mono)"
                  >
                    {Math.round(t)}
                  </text>
                </g>
              ))}

              <text
                x={innerWidth / 2}
                y={innerHeight + 33}
                textAnchor="middle"
                fill="var(--text-dim)"
                fontSize={11}
                fontFamily="var(--font-sans)"
              >
                {copy.xAxisLabel}
              </text>

              <text
                transform={`translate(${-42}, ${innerHeight / 2}) rotate(-90)`}
                textAnchor="middle"
                fill="var(--text-dim)"
                fontSize={11}
                fontFamily="var(--font-sans)"
              >
                {copy.yAxisLabel}
              </text>

              {plans.map((plan) => {
                const cx = xScale(plan.expTonnes);
                const cy = yScale(plan.expLoss);
                const r = rScale(plan.waterUse);
                const isSelected = activePlan?.id === plan.id;
                const pointLabel = `${plan.label ?? plan.id}: ${plan.expTonnes.toFixed(1)} t, ${Math.round(plan.expLoss)} sol, ${Math.round(plan.waterUse)} kL`;

                return (
                  <g
                    key={plan.id}
                    role="button"
                    tabIndex={0}
                    aria-label={pointLabel}
                    aria-pressed={isSelected}
                    data-testid={`pareto-point-${plan.id}`}
                    className="cursor-pointer focus:outline-none"
                    onClick={() => onSelect?.(plan)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelect?.(plan);
                      }
                    }}
                  >
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r + 4}
                        fill="none"
                        stroke="var(--spice)"
                        strokeWidth={1.5}
                        strokeDasharray="3 2"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={isSelected ? 'var(--spice)' : 'var(--water)'}
                      fillOpacity={isSelected ? 0.85 : 0.45}
                      stroke={isSelected ? 'var(--text)' : 'var(--water)'}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />
                  </g>
                );
              })}
            </g>
          </svg>

          {activePlan && (
            <div
              data-testid="pareto-selected"
              className="rounded border border-spice/40 bg-surface-2/60 p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-wider text-text-dim">
                  {copy.selectedHeading}
                </span>
                <Badge tone="spice" icon="spice">
                  {activePlan.label ?? activePlan.id}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <Stat
                  label={copy.fields.yield}
                  value={activePlan.expTonnes.toFixed(1)}
                  unit="t"
                  tone="spice"
                  size="sm"
                />
                <Stat
                  label={copy.fields.loss}
                  value={Math.round(activePlan.expLoss).toLocaleString('en-US')}
                  unit="sol"
                  tone="threat"
                  size="sm"
                />
                <Stat
                  label={copy.fields.water}
                  value={Math.round(activePlan.waterUse).toLocaleString('en-US')}
                  unit="kL"
                  tone="water"
                  size="sm"
                />
                <Stat
                  label={copy.fields.beta}
                  value={activePlan.weights.beta.toFixed(2)}
                  size="sm"
                />
                <Stat
                  label={copy.fields.profit}
                  value={activePlan.weights.profit.toFixed(2)}
                  size="sm"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
