export type StatTone = 'default' | 'spice' | 'water' | 'trust' | 'warn' | 'threat';
export type StatSize = 'sm' | 'md' | 'lg';

export interface StatProps {
  label: string;
  value: string | number;
  unit?: string;
  delta?: string;
  tone?: StatTone;
  size?: StatSize;
  className?: string;
}

const toneClasses: Record<StatTone, string> = {
  default: 'text-text',
  spice: 'text-spice',
  water: 'text-water',
  trust: 'text-trust',
  warn: 'text-warn',
  threat: 'text-threat',
};

const sizeClasses: Record<StatSize, string> = {
  sm: 'text-sm font-mono tabular-nums',
  md: 'text-xl font-mono tabular-nums',
  lg: 'text-3xl font-display tabular-nums',
};

export function Stat({
  label,
  value,
  unit,
  delta,
  tone = 'default',
  size = 'md',
  className = '',
}: StatProps) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`.trim()}>
      <span className="font-sans text-xs uppercase tracking-wide text-text-dim">{label}</span>
      <div className="flex items-baseline gap-1.5">
        <span className={`${sizeClasses[size]} ${toneClasses[tone]} leading-none`}>{value}</span>
        {unit !== undefined && <span className="font-mono text-xs text-text-dim">{unit}</span>}
      </div>
      {delta !== undefined && (
        <span className="font-mono text-xs tabular-nums text-text-dim">{delta}</span>
      )}
    </div>
  );
}
