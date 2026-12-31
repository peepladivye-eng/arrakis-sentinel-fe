import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { LayersPanel } from '../../../ui/panels/core/layers-panel';
import type { LayerToggle } from '../../../ui/panels/core/layers-panel';
import { connectRuntime } from '../../runtime';

// Mock layers for now
const layers: LayerToggle[] = [
  { id: 'entities', label: 'Entities', iconName: 'entity-pin', enabled: true },
  { id: 'terrain', label: 'Terrain', iconName: 'terrain-grid', enabled: true },
  { id: 'weather', label: 'Weather', iconName: 'weather-cloud', enabled: false },
];

export function LayersPanelAdapter({ panelId }: PanelComponentProps) {
  connectRuntime.store.useStore((s) => s.clock.tick);

  const activeCount = layers.filter((l) => l.enabled).length;

  return (
    <LayersPanel
      layers={layers}
      activeCount={activeCount}
      onToggle={(id) => {
        // TODO: Implement layer toggle in store
        console.log('Toggle layer:', id);
      }}
      testId={`panel-${panelId}`}
    />
  );
}
