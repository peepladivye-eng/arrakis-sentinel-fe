import { scaleLinear } from 'd3-scale';
import { area as d3Area, line as d3Line } from 'd3-shape';

export type SparklineTone = 'spice' | 'water' | 'trust' | 'warn' | 'threat' | 'text';

export interface SparklineProps {
  values: readonly number[];
  width?: number;
  height?: number;
  tone?: SparklineTone;
  showArea?: boolean;
  label?: string;
  className?: string;
}

const toneVars: Record<SparklineTone, string> = {
  spice: 'var(--spice)',
  water: 'var(--water)',
  trust: 'var(--trust)',
  warn: 'var(--warn)',
  threat: 'var(--threat)',
  text: 'var(--text)',
};

export function Sparkline({
  values,
  width = 140,
  height = 36,
  tone = 'trust',
  showArea = true,
  label = 'Trend sparkline',
  className = '',
}: SparklineProps) {
  const pad = 3;
  const safeValues = values.length > 0 ? values : [0];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const domainMin = min === max ? min - 1 : min;
  const domainMax = min === max ? max + 1 : max;

  const xScale = scaleLinear()
    .domain([0, Math.max(1, safeValues.length - 1)])
    .range([pad, width - pad]);
  const yScale = scaleLinear()
    .domain([domainMin, domainMax])
    .range([height - pad, pad]);

  const lineGenerator = d3Line<number>()
    .x((_, i) => xScale(i))
    .y((d) => yScale(d));
  const areaGenerator = d3Area<number>()
    .x((_, i) => xScale(i))
    .y0(height - pad)
    .y1((d) => yScale(d));

  const linePath = lineGenerator(safeValues) ?? '';
  const areaPath = showArea ? (areaGenerator(safeValues) ?? '') : '';
  const lastIndex = safeValues.length - 1;
  const lastVal = safeValues[lastIndex] ?? 0;
  const color = toneVars[tone];

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className={`h-9 w-full ${className}`.trim()}
    >
      {showArea && areaPath && <path d={areaPath} fill={color} opacity={0.14} />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <circle cx={xScale(lastIndex)} cy={yScale(lastVal)} r={2.5} fill={color} />
    </svg>
  );
}
