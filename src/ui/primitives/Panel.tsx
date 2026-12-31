import type { ReactNode } from 'react';

export type PanelVariant = 'default' | 'raised' | 'transparent';

export interface PanelProps {
  title?: string;
  action?: ReactNode;
  variant?: PanelVariant;
  className?: string;
  contentClassName?: string;
  children?: ReactNode;
  'data-testid'?: string;
}

const variantClasses: Record<PanelVariant, string> = {
  default: 'bg-panel-bg border border-panel-border backdrop-blur-panel rounded-panel',
  raised: 'bg-surface-2/90 border border-line backdrop-blur-panel rounded-panel',
  transparent: 'bg-transparent border border-transparent rounded-panel',
};

export function Panel({
  title,
  action,
  variant = 'default',
  className = '',
  contentClassName = 'p-3',
  children,
  'data-testid': testId,
}: PanelProps) {
  return (
    <section
      data-testid={testId}
      className={`pointer-events-auto flex flex-col overflow-hidden text-text transition-colors duration-base ease-out ${variantClasses[variant]} ${className}`.trim()}
    >
      {(title !== undefined || action !== undefined) && (
        <header className="flex items-center justify-between gap-2 border-b border-panel-border px-3 py-2">
          {title !== undefined && (
            <h2 className="font-mono text-xs font-medium uppercase tracking-wider text-text-dim">
              {title}
            </h2>
          )}
          {action !== undefined && <div className="flex items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={`flex-1 overflow-auto ${contentClassName}`}>{children}</div>
    </section>
  );
}
