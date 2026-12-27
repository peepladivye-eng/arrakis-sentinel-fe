import { useState } from 'react';
import type { PanelComponentProps } from '../../../ui/panels/PlaceholderPanel';
import { ThreatPanel } from '../../../ui/panels/core/threat-oracle/ThreatPanel';
import { connectRuntime } from '../../runtime';
import { mapThreatPanelProps } from './mappers';

export function ThreatOracleAdapter({ panelId }: PanelComponentProps) {
  // Subscribe to throttled clock tick so panel refreshes cleanly with zero per-frame React churn.
  connectRuntime.store.useStore((s) => s.clock.tick);
  const showUpperBound = connectRuntime.store.useStore((s) => s.layers.riskHi);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);

  const frame = connectRuntime.store.getFrame();
  const isMock = connectRuntime.isActiveTapeMock();
  const { hotspotCells, ...props } = mapThreatPanelProps(
    frame,
    showUpperBound,
    selectedHotspotId,
    isMock,
  );

  return (
    <ThreatPanel
      testId={`panel-${panelId}`}
      {...props}
      onToggleCalibration={(nextCalibrated) => {
        connectRuntime.store.useStore.getState().setLayer('riskHi', !nextCalibrated);
      }}
      onSelectHotspot={(hotspotId) => {
        setSelectedHotspotId(hotspotId);
        const cell = hotspotCells[hotspotId];
        if (cell) {
          connectRuntime.focusCell(cell);
        }
      }}
    />
  );
}
