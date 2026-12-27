import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { EventDock } from '../../../ui/panels/core/event-dock/EventDock';
import { connectRuntime } from '../../runtime';
import { mapEventDockProps } from './mappers';

export function EventDockAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.status);
  const isTapeMode = (connectRuntime.getActiveSource()?.mode ?? 'tape') === 'tape';
  const isMock = connectRuntime.isActiveTapeMock();
  const props = mapEventDockProps(isTapeMode, isMock);

  return <EventDock testId={`panel-${panelId}`} {...props} />;
}
