import { scaleLinear } from 'd3-scale';
import { arc as d3Arc } from 'd3-shape';

export type GaugeTone = 'trust' | 'spice' | 'water' | 'warn' | 'threat';

export interface GaugeProps {
  value: number;
  min?: number;
  max?: number;
  size?: number;
  tone?: GaugeTone;
  label?: string;
  unit?: string;
  className?: string;
}

const toneVars: Record<GaugeTone, string> = {
  trust: 'var(--trust)',
  spice: 'var(--spice)',
  water: 'var(--water)',
  warn: 'var(--warn)',
  threat: 'var(--threat)',
};

export function Gauge({
  value,
  min = 0,
  max = 100,
  size = 56,
  tone = 'trust',
  label = 'Gauge',
  unit,
  className = '',
}: GaugeProps) {
  const startAngle = -Math.PI * 0.75;
  const endAngle = Math.PI * 0.75;
  const angleScale = scaleLinear().domain([min, max]).range([startAngle, endAngle]).clamp(true);
  const currentAngle = angleScale(value);

  const outerRadius = size / 2 - 2;
  const innerRadius = outerRadius - 5;

  const trackArc =
    d3Arc<unknown>()
      .innerRadius(innerRadius)
      .outerRadius(outerRadius)
      .startAngle(startAngle)
      .endAngle(endAngle)
      .cornerRadius(3)({}) ?? '';

  const valueArc =
    d3Arc<unknown>()
      .innerRadius(innerRadius)
      .outerRadius(outerRadius)
      .startAngle(startAngle)
      .endAngle(currentAngle)
      .cornerRadius(3)({}) ?? '';

  const color = toneVars[tone];

  return (
    <div className={`inline-flex flex-col items-center gap-0.5 ${className}`.trim()}>
      <svg
        role="img"
        aria-label={`${label}: ${value}${unit ? ` ${unit}` : ''}`}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
      >
        <g transform={`translate(${size / 2}, ${size / 2})`}>
          <path d={trackArc} fill="var(--surface-2)" />
          <path d={valueArc} fill={color} />
          <text
            y={4}
            textAnchor="middle"
            fill="var(--text)"
            className="font-mono text-xs tabular-nums"
          >
            {Math.round(value)}
          </text>
        </g>
      </svg>
      {label && <span className="font-sans text-xs text-text-dim">{label}</span>}
    </div>
  );
}
