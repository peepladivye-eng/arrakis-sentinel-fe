import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { MapKeyPanel } from '../../../ui/panels/core/map-key';
import type { MapKeyItem } from '../../../ui/panels/core/map-key';
import { connectRuntime } from '../../runtime';

// Mock key items for now
const items: MapKeyItem[] = [
  { iconName: 'harvester-icon', label: 'Harvester' },
  { iconName: 'outpost-icon', label: 'Outpost' },
  { iconName: 'sensor-icon', label: 'Sensor' },
];

export function MapKeyAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);

  return (
    <MapKeyPanel
      items={items}
      testId={`panel-${panelId}`}
    />
  );
}
