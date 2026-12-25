import { createSeededRng } from '../shared/seeded';
import type { OutpostWaterRow } from './WaterPanel';

const OUTPOST_NAMES = [
  'Sietch Tabr',
  'Arrakeen North',
  'Carthag East',
  'Red Wall',
  'Basin Seven',
] as const;

export function createWaterPanelFixture(seed = 2027): readonly OutpostWaterRow[] {
  const rng = createSeededRng(seed);
  return OUTPOST_NAMES.map((label, idx) => {
    const capacityKl = 400 + idx * 50;
    const baseFrac = idx === 1 ? 0.14 : idx === 3 ? 0.22 : 0.42 + rng() * 0.4;
    const p50 = Math.max(0.05, Math.min(0.95, baseFrac - 0.04 + (rng() - 0.5) * 0.06));
    const p10 = Math.max(0.02, p50 - 0.12 - rng() * 0.06);
    const p90 = Math.min(0.98, p50 + 0.1 + rng() * 0.06);
    const tankKl = Math.round(capacityKl * baseFrac);
    return {
      id: `outpost-${idx + 1}`,
      label,
      tankKl,
      capacityKl,
      p10: Number(p10.toFixed(2)),
      p50: Number(p50.toFixed(2)),
      p90: Number(p90.toFixed(2)),
      shortage: p10 < 0.15,
    };
  });
}

export const waterPanelFixture: readonly OutpostWaterRow[] = createWaterPanelFixture();
