import { createSeededRng, seededInt } from '../shared/seeded';
import type { ThreatAlert, ThreatHotspot, ThreatStormInfo } from './ThreatPanel';

export interface ThreatPanelFixture {
  hotspots: readonly ThreatHotspot[];
  storm: ThreatStormInfo;
  calibrated: boolean;
  alerts: readonly ThreatAlert[];
}

const DRIVER_POOL = ['high_seismic', 'dune_depth', 'harvester_noise', 'storm_load'] as const;
const CELLS = ['D4', 'F7', 'B9', 'G3', 'E6'] as const;

export function createThreatPanelFixture(seed = 2027): ThreatPanelFixture {
  const rng = createSeededRng(seed);
  const hotspots: ThreatHotspot[] = CELLS.map((cell, idx) => {
    const baseProb = Math.max(0.18, Math.min(0.92, 0.78 - idx * 0.14 + (rng() - 0.5) * 0.08));
    const etaMinutes = seededInt(rng, 22 + idx * 14, 38 + idx * 18);
    const first = DRIVER_POOL[idx % DRIVER_POOL.length] ?? 'high_seismic';
    const second = DRIVER_POOL[(idx + 1) % DRIVER_POOL.length] ?? 'dune_depth';
    return {
      id: `hs-${cell.toLowerCase()}`,
      cellLabel: cell,
      probability: Number(baseProb.toFixed(2)),
      etaMinutes,
      drivers: idx < 3 ? [first, second] : [first],
    };
  });

  const top = hotspots[0];
  return {
    hotspots,
    storm: {
      active: true,
      etaMinutes: 42,
      heading: 'NE 28 km/h',
    },
    calibrated: true,
    alerts: top
      ? [
          {
            id: 'al-worm-d4',
            severity: 'critical',
            text: `Worm risk ${top.probability.toFixed(2)} at ${top.cellLabel}, ETA ${top.etaMinutes} min`,
          },
          {
            id: 'al-storm-ne',
            severity: 'warn',
            text: 'Storm front NE, ETA 42 min',
          },
        ]
      : [],
  };
}

export const threatPanelFixture: ThreatPanelFixture = createThreatPanelFixture();
