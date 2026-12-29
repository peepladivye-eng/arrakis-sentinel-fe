import { createSeededRng, seededInt } from '../shared/seeded';
import type { ThreatAlert, ThreatHotspot, ThreatStormInfo } from './ThreatPanel';

export interface ThreatPanelFixture {
  hotspots: readonly ThreatHotspot[];
  storm: ThreatStormInfo;
  calibrated: boolean;
  upperBound: boolean;
  alerts: readonly ThreatAlert[];
}

const DRIVER_POOL = ['high_seismic', 'dune_depth', 'harvester_noise', 'storm_load'] as const;
const CELLS = [
  { id: 'r04', label: 'R-04 · Refinery perimeter', desc: 'Sabotage shockwave' },
  { id: 'd07', label: 'D-07 · Dune corridor', desc: 'Storm edge with route exposure' },
  { id: 't02', label: 'T-02 · Thumper radius', desc: 'Wormsign near beacon' },
] as const;

export function createThreatPanelFixture(seed = 2027): ThreatPanelFixture {
  const rng = createSeededRng(seed);
  const hotspots: ThreatHotspot[] = CELLS.map((cell, idx) => {
    const baseProb = Math.max(0.18, Math.min(0.92, 0.88 - idx * 0.14 + (rng() - 0.5) * 0.08));
    const etaMinutes = seededInt(rng, 22 + idx * 14, 38 + idx * 18);
    const score = 92 - idx * 14;
    const first = DRIVER_POOL[idx % DRIVER_POOL.length] ?? 'high_seismic';
    const second = DRIVER_POOL[(idx + 1) % DRIVER_POOL.length] ?? 'dune_depth';
    return {
      id: cell.id,
      cellLabel: cell.label,
      probability: Number(baseProb.toFixed(2)),
      score,
      etaMinutes,
      drivers: idx < 2 ? [first, second] : [first],
    };
  });

  const top = hotspots[0];
  return {
    hotspots,
    storm: { active: true, etaMinutes: 42, heading: 'D-07 · Southeast drift · 82 km/h gusts · crossing in 06 min' },
    calibrated: true,
    upperBound: true,
    alerts: top
      ? [
          {
            id: 'al-worm-r04',
            severity: 'critical',
            text: `Worm risk ${top.probability.toFixed(2)} at ${top.cellLabel}, ETA ${top.etaMinutes} min`,
          },
        ]
      : [],
  };
}

export const threatPanelFixture: ThreatPanelFixture = createThreatPanelFixture();
