import { useState } from 'react';
import { LayersPanel, type LayerToggle } from './index';

const SEED_LAYERS: LayerToggle[] = [
  { id: 'risk', label: 'Risk heatmap', iconName: 'layers', enabled: true },
  { id: 'upper-bound', label: 'Upper-bound', iconName: 'layers', enabled: true },
  { id: 'storms', label: 'Storms', iconName: 'alert-warning', enabled: false },
  { id: 'routes', label: 'Routes', iconName: 'map-scale', enabled: true },
  { id: 'trust-rings', label: 'Trust rings', iconName: 'shield-trusted', enabled: true },
  { id: 'thumpers', label: 'Thumpers', iconName: 'north-arrow', enabled: true },
];

export function LayersPanelKitEntry() {
  const [layers, setLayers] = useState(SEED_LAYERS);
  const activeCount = layers.filter((l) => l.enabled).length;

  function handleToggle(id: string) {
    setLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, enabled: !l.enabled } : l)),
    );
  }

  return (
    <div className="max-w-[340px]">
      <LayersPanel layers={layers} activeCount={activeCount} onToggle={handleToggle} />
    </div>
  );
}

export const id = 'core-layers-panel';
export const title = 'Core: LayersPanel';
export const order = 25;
export const component = LayersPanelKitEntry;
