import { createSeededRng } from '../shared/seeded';
import type { EntityCardData } from './EntityCard';

export function createEntityCardFixture(seed = 2027): EntityCardData {
  const rng = createSeededRng(seed);
  const history = Array.from({ length: 12 }, (_, idx) => {
    const val = 0.88 - idx * 0.058 + (rng() - 0.5) * 0.04;
    return Number(Math.max(0.12, Math.min(0.98, val)).toFixed(2));
  });
  const latest = history[history.length - 1] ?? 0.24;

  return {
    id: 'vendor-k7',
    name: 'Vendor K7',
    kindLabel: 'Vendor',
    status: 'quarantined',
    trust: latest,
    trustHistory: history,
    reasonCodes: ['ledger_break', 'phantom_harvest', 'escrow_hold'],
    entityArtIcon: 'layers',
    route: 'VENDOR / ESCROW',
    gpsHours: 126.4,
    cargoTonnes: 18.6,
    fuelPercent: 67,
    lastFixLabel: 'Last fix 14:32:18 UTC \u00b7 Link nominal',
    quickActions: [
      { id: 'focus-map', icon: 'activity', label: 'Focus on map' },
      { id: 'inspect-tape', icon: 'layers', label: 'Inspect tape' },
      { id: 'view-ledger', icon: 'shield-check', label: 'View ledger' },
    ],
    telemetry: [
      { label: 'Last Tick', value: 154 },
      { label: 'Flagged TX', value: 4 },
      { label: 'Cargo Delta', value: '-7.9', unit: 't' },
      { label: 'Held Escrow', value: 4200, unit: 'SOL' },
    ],
  };
}

export const entityCardFixture: EntityCardData = createEntityCardFixture();
