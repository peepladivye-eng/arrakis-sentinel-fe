import type { ReactNode } from 'react';

export type ChipTone = 'neutral' | 'spice' | 'water' | 'trust' | 'warn' | 'threat';

export interface ChipProps {
  active?: boolean;
  tone?: ChipTone;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  title?: string;
}

const activeToneClasses: Record<ChipTone, string> = {
  neutral: 'border-text/40 bg-surface-2 text-text',
  spice: 'border-spice bg-spice/20 text-spice',
  water: 'border-water bg-water/20 text-water',
  trust: 'border-trust bg-trust/20 text-trust',
  warn: 'border-warn bg-warn/20 text-warn',
  threat: 'border-threat bg-threat/20 text-threat',
};

const inactiveClasses =
  'border-line bg-surface-1 text-text-dim hover:border-text-dim/60 hover:text-text';

export function Chip({
  active = false,
  tone = 'neutral',
  disabled = false,
  onClick,
  children,
  className = '',
  title,
}: ChipProps) {
  const interactive = onClick !== undefined;
  const baseClasses = `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs transition-colors duration-fast ease-out ${
    active ? activeToneClasses[tone] : inactiveClasses
  } ${disabled ? 'cursor-not-allowed opacity-50' : ''} ${className}`.trim();

  if (interactive) {
    return (
      <button type="button" title={title} disabled={disabled} onClick={onClick} className={baseClasses}>
        {children}
      </button>
    );
  }

  return <span title={title} className={baseClasses}>{children}</span>;
}
