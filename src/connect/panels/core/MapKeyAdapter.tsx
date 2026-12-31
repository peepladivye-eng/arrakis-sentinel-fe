import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { MapKeyPanel } from '../../../ui/panels/core/map-key';
import type { MapKeyItem } from '../../../ui/panels/core/map-key';
import { connectRuntime } from '../../runtime';

const items: MapKeyItem[] = [
  { iconName: 'entity-harvester', label: 'Harvester' },
  { iconName: 'entity-outpost',   label: 'Outpost'   },
  { iconName: 'entity-sensor',    label: 'Sensor'    },
  { iconName: 'entity-carrier',   label: 'Carrier'   },
  { iconName: 'alert-warning',    label: 'Risk zone' },
  { iconName: 'shield-trusted',   label: 'Trust ring'},
];

export function MapKeyAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);
  return <MapKeyPanel items={items} testId={`panel-${panelId}`} />;
}