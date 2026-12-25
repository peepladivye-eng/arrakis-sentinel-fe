import { copy } from '../../../../config/copy';
import { Badge, Panel } from '../../../primitives';
import type { PanelComponentProps } from '../../PlaceholderPanel';

export function TopBarPanel({ panelId, tick, role }: PanelComponentProps) {
  return (
    <Panel variant="default" data-testid={`panel-${panelId}`} className="h-full w-full">
      <div className="flex h-full items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-display text-xl tracking-wide text-text">{copy.app.title}</span>
          <Badge tone="warn" icon="alert-triangle">
            {copy.app.mockBadge}
          </Badge>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 font-mono text-xs text-text-dim">
            <span>{copy.app.roleLabel}</span>
            <span className="uppercase text-text">{role}</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-xs text-text-dim">
            <span>{copy.app.tickLabel}</span>
            <span data-testid="mock-tick" className="tabular-nums text-spice">
              {tick}
            </span>
          </div>
          {import.meta.env.DEV && (
            <div className="flex items-center gap-2">
              <a
                href="/kit"
                className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs text-text transition-colors duration-fast hover:border-spice hover:text-spice"
              >
                {copy.app.kitLinkLabel}
              </a>
              <a
                href="/lab"
                className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs text-text transition-colors duration-fast hover:border-water hover:text-water"
              >
                {copy.app.labLinkLabel}
              </a>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
