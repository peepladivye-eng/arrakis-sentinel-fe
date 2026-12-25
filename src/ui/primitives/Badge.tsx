import type { ReactNode } from 'react';
import { RegistryIcon, type IconName } from '../../icons/registry';

export type BadgeTone = 'neutral' | 'spice' | 'water' | 'trust' | 'warn' | 'threat';

export interface BadgeProps {
  tone?: BadgeTone;
  icon?: IconName;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'border-line bg-surface-2 text-text',
  spice: 'border-spice/40 bg-spice/15 text-spice',
  water: 'border-water/40 bg-water/15 text-water',
  trust: 'border-trust/40 bg-trust/15 text-trust',
  warn: 'border-warn/40 bg-warn/15 text-warn',
  threat: 'border-threat/40 bg-threat/15 text-threat',
};

export function Badge({ tone = 'neutral', icon, children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-medium uppercase tracking-wider ${toneClasses[tone]} ${className}`.trim()}
    >
      {icon && <RegistryIcon name={icon} aria-hidden="true" className="h-3 w-3 shrink-0" />}
      <span>{children}</span>
    </span>
  );
}
