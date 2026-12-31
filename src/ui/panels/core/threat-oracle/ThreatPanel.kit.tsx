import { useState } from 'react';
import { ThreatPanel } from './ThreatPanel';
import { createThreatPanelFixture } from './ThreatPanel.fixtures';

export function ThreatPanelKitEntry() {
  const fixture = createThreatPanelFixture();
  const [calibrated, setCalibrated] = useState(fixture.calibrated);
  const [upperBound, setUpperBound] = useState(fixture.upperBound);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="max-w-[380px]">
      <ThreatPanel
        hotspots={fixture.hotspots}
        storm={fixture.storm}
        calibrated={calibrated}
        upperBound={upperBound}
        selectedHotspotId={selected}
        alerts={fixture.alerts}
        isMock
        onToggleCalibration={setCalibrated}
        onToggleUpperBound={setUpperBound}
        onSelectHotspot={setSelected}
      />
    </div>
  );
}

export const id = 'core-threat-panel';
export const title = 'Core: ThreatPanel';
export const order = 10;
export const component = ThreatPanelKitEntry;
