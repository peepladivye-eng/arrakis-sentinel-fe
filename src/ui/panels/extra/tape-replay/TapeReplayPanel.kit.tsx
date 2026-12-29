import { useState } from 'react';
import { TapeReplayPanel } from './TapeReplayPanel';
import { createTapeReplayFixture } from './TapeReplayPanel.fixtures';

export function TapeReplayPanelKitEntry() {
  const fixture = createTapeReplayFixture();
  const [selected, setSelected] = useState(fixture.selectedTapeId);
  return (
    <div className="max-w-[380px]">
      <TapeReplayPanel
        tapes={fixture.tapes}
        selectedTapeId={selected}
        onSelectTape={setSelected}
        durationHHMM={fixture.durationHHMM}
        entityCount={fixture.entityCount}
        alertCount={fixture.alertCount}
        hashVerified={fixture.hashVerified}
        hashShort={fixture.hashShort}
        isMock
      />
    </div>
  );
}

export const id = 'extra-tape-replay';
export const title = 'Extra: TapeReplayPanel';
export const order = 55;
export const component = TapeReplayPanelKitEntry;
