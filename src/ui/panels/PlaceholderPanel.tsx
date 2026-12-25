import { copy } from '../../config/copy.en';
import { Badge, Panel } from '../primitives';

export interface PanelComponentProps {
  panelId: string;
  tick: number;
  role: string;
}

export function PlaceholderPanel({ panelId }: PanelComponentProps) {
  const title =
    panelId in copy.panels
      ? copy.panels[panelId as keyof typeof copy.panels]
      : panelId;

  return (
    <Panel title={title} data-testid={`panel-${panelId}`} className="h-full w-full">
      <div className="flex h-full flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-text">{panelId}</span>
          <Badge tone="neutral">{copy.app.mockBadge}</Badge>
        </div>
        <p className="font-sans text-xs text-text-dim">{copy.app.placeholderHint}</p>
      </div>
    </Panel>
  );
}
