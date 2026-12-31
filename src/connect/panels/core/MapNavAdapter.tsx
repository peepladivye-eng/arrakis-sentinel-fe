import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { MapNavPanel } from '../../../ui/panels/core/map-nav';
import { connectRuntime } from '../../runtime';

export function MapNavAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);

  return <MapNavPanel testId={`panel-${panelId}`} />;
}
