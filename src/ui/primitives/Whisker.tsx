import { scaleLinear } from 'd3-scale';

export type WhiskerTone = 'water' | 'spice' | 'trust' | 'warn' | 'threat';

export interface WhiskerProps {
  value: number;
  p10: number;
  p50: number;
  p90: number;
  min?: number;
  max?: number;
  tone?: WhiskerTone;
  label?: string;
  className?: string;
}

const toneStrokeVars: Record<WhiskerTone, string> = {
  water: 'var(--water)',
  spice: 'var(--spice)',
  trust: 'var(--trust)',
  warn: 'var(--warn)',
  threat: 'var(--threat)',
};

export function Whisker({
  value,
  p10,
  p50,
  p90,
  min = 0,
  max = 1,
  tone = 'water',
  label = 'Range whisker',
  className = '',
}: WhiskerProps) {
  const width = 180;
  const height = 24;
  const pad = 6;
  const scale = scaleLinear().domain([min, max]).range([pad, width - pad]).clamp(true);

  const xVal = scale(value);
  const xP10 = scale(p10);
  const xP50 = scale(p50);
  const xP90 = scale(p90);
  const color = toneStrokeVars[tone];

  return (
    <svg
      role="img"
      aria-label={`${label}: value ${value.toFixed(2)}, band ${p10.toFixed(2)} to ${p90.toFixed(2)}`}
      viewBox={`0 0 ${width} ${height}`}
      className={`h-6 w-full ${className}`.trim()}
    >
      <rect
        x={pad}
        y={9}
        width={width - pad * 2}
        height={6}
        rx={3}
        fill="var(--surface-2)"
        stroke="var(--line)"
        strokeWidth={1}
      />
      <rect
        x={pad}
        y={9}
        width={Math.max(0, xVal - pad)}
        height={6}
        rx={3}
        fill={color}
        opacity={0.75}
      />
      <line x1={xP10} y1={12} x2={xP90} y2={12} stroke="var(--text)" strokeWidth={1.5} />
      <line x1={xP10} y1={6} x2={xP10} y2={18} stroke="var(--text)" strokeWidth={1.5} />
      <line x1={xP90} y1={6} x2={xP90} y2={18} stroke="var(--text)" strokeWidth={1.5} />
      <circle cx={xP50} cy={12} r={3} fill="var(--bg)" stroke="var(--text)" strokeWidth={1.5} />
    </svg>
  );
}
