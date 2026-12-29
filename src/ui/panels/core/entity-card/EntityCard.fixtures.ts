import { createSeededRng } from '../shared/seeded';
import type { EntityCardData } from './EntityCard';

export function createEntityCardFixture(seed = 2027): EntityCardData {
  const rng = createSeededRng(seed);
  const history = Array.from({ length: 12 }, (_, idx) => {
    const val = 0.88 - idx * 0.058 + (rng() - 0.5) * 0.04;
    return Number(Math.max(0.12, Math.min(0.98, val)).toFixed(2));
  });

  return {
    id: 'carrier-c12',
    name: 'Carrier C-12',
    kindLabel: 'Carrier',
    status: 'ok',
    trust: 0.94,
    trustHistory: history,
    reasonCodes: [],
    entityArtIcon: 'layers',
    route: 'CARRIER / ROUTE B',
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
      { label: 'Route ETA', value: '08 min' },
    ],
  };
}

export const entityCardFixture: EntityCardData = createEntityCardFixture();
