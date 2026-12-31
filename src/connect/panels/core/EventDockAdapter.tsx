import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { EventDock } from '../../../ui/panels/core/event-dock/EventDock';
import type { InjectEventType } from '../../../ui/panels/core/event-dock/EventDock';
import { backendConfig } from '../../../config/backend.config';
import { connectRuntime } from '../../runtime';
import { mapEventDockProps } from './mappers';

export function EventDockAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.status);
  const source = connectRuntime.getActiveSource();
  const isTapeMode = (source?.mode ?? 'tape') === 'tape';
  const isLive = backendConfig.tapeMode === 'live';
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapEventDockProps(isTapeMode, isMock);

  const handleInject = isLive && source
    ? (type: InjectEventType) => { source.inject?.(type, {}); }
    : undefined;

  return (
    <EventDock
      testId={`panel-${panelId}`}
      {...props}
      onInject={handleInject}
    />
  );
}