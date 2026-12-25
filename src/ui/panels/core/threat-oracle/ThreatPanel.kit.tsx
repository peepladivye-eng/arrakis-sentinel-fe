import { useState } from 'react';
import { ThreatPanel } from './ThreatPanel';
import { threatPanelFixture } from './ThreatPanel.fixtures';

export function ThreatPanelKitEntry() {
  const [calibrated, setCalibrated] = useState(threatPanelFixture.calibrated);
  const [selectedId, setSelectedId] = useState<string | null>(
    threatPanelFixture.hotspots[0]?.id ?? null,
  );

  return (
    <div className="max-w-[340px]">
      <ThreatPanel
        hotspots={threatPanelFixture.hotspots}
        storm={threatPanelFixture.storm}
        calibrated={calibrated}
        selectedHotspotId={selectedId}
        alerts={threatPanelFixture.alerts}
        onToggleCalibration={setCalibrated}
        onSelectHotspot={setSelectedId}
      />
    </div>
  );
}

export const id = 'core-threat-panel';
export const title = 'Core: ThreatPanel';
export const order = 20;
export const component = ThreatPanelKitEntry;
