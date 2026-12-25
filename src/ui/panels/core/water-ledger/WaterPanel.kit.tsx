import { useState } from 'react';
import { WaterPanel } from './WaterPanel';
import { waterPanelFixture } from './WaterPanel.fixtures';

export function WaterPanelKitEntry() {
  const [selectedId, setSelectedId] = useState<string | null>(
    waterPanelFixture[1]?.id ?? null,
  );

  return (
    <div className="max-w-[340px]">
      <WaterPanel
        outposts={waterPanelFixture}
        selectedOutpostId={selectedId}
        onSelectOutpost={setSelectedId}
      />
    </div>
  );
}

export const id = 'core-water-panel';
export const title = 'Core: WaterPanel';
export const order = 30;
export const component = WaterPanelKitEntry;
