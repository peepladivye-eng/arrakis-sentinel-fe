import type { TapeEntry } from './TapeReplayPanel';

export interface TapeReplayFixture {
  tapes: readonly TapeEntry[];
  selectedTapeId: string;
  durationHHMM: string;
  entityCount: number;
  alertCount: number;
  hashVerified: boolean;
  hashShort: string;
}

export function createTapeReplayFixture(): TapeReplayFixture {
  const tapes: TapeEntry[] = [
    { id: 'tape-04', index: 4, label: 'Shield Basin incident', durationHHMM: '01:12', captured: true },
    { id: 'tape-03', index: 3, label: 'Carrier reroute', durationHHMM: '00:48', captured: false },
    { id: 'tape-02', index: 2, label: 'Storm sweep', durationHHMM: '01:30', captured: false },
  ];
  return {
    tapes,
    selectedTapeId: 'tape-04',
    durationHHMM: '01:12',
    entityCount: 6,
    alertCount: 5,
    hashVerified: true,
    hashShort: '7c19…e2af',
  };
}

export const tapeReplayFixture: TapeReplayFixture = createTapeReplayFixture();
