import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { LayersPanel } from '../../../ui/panels/core/layers-panel';
import type { LayerToggle } from '../../../ui/panels/core/layers-panel';
import type { LayerName } from '../../../app/store/types';
import { connectRuntime } from '../../runtime';

const LAYER_META: Array<{ id: LayerName; label: string; iconName: string }> = [
  { id: 'risk',     label: 'Threat Risk',  iconName: 'alert-warning'  },
  { id: 'riskHi',  label: 'Upper Bound',  iconName: 'alert-critical' },
  { id: 'routes',  label: 'Routes',       iconName: 'activity'       },
  { id: 'trust',   label: 'Trust Rings',  iconName: 'shield-check'   },
  { id: 'storm',   label: 'Weather',      iconName: 'activity'       },
  { id: 'thumpers',label: 'Thumpers',     iconName: 'playback'       },
];

export function LayersPanelAdapter({ panelId }: PanelComponentProps) {
  const layersState = connectRuntime.store.useStore((s) => s.layers);

  const toggles: LayerToggle[] = LAYER_META.map((m) => ({
    id: m.id,
    label: m.label,
    iconName: m.iconName,
    enabled: layersState[m.id],
  }));

  const activeCount = toggles.filter((l) => l.enabled).length;

  return (
    <LayersPanel
      layers={toggles}
      activeCount={activeCount}
      onToggle={(id) => {
        connectRuntime.store.useStore.getState().toggleLayer(id as LayerName);
      }}
      testId={`panel-${panelId}`}
    />
  );
}
