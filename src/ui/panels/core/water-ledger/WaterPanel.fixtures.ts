import { createSeededRng } from '../shared/seeded';
import type { ForecastPoint } from './WaterPanel';

export interface WaterForecastFixture {
  reserveKl: number;
  reserveStatus: 'stable' | 'low' | 'critical';
  forecastPoints: readonly ForecastPoint[];
  watchKl: number;
  floorKl: number;
  horizonHours: number;
}

export function createWaterPanelFixture(seed = 2027): WaterForecastFixture {
  const rng = createSeededRng(seed);
  const reserveKl = 68.4;
  const baseKl = 68.4;
  const watchKl = 40.0;
  const floorKl = 28.0;
  const horizonHours = 24;

  const hours = [0, 4, 8, 12, 18, 24];
  const forecastPoints: ForecastPoint[] = hours.map((h, i) => {
    const drift = -i * 2.1 + (rng() - 0.5) * 2;
    const p50 = Math.max(floorKl - 5, baseKl + drift);
    const spread = 4 + i * 0.8;
    return {
      offsetH: h,
      p10: Math.max(0, p50 - spread * (1 + rng() * 0.3)),
      p50,
      p90: p50 + spread * (1 + rng() * 0.3),
    };
  });

  return {
    reserveKl,
    reserveStatus: 'stable',
    forecastPoints,
    watchKl,
    floorKl,
    horizonHours,
  };
}

export const waterPanelFixture: WaterForecastFixture = createWaterPanelFixture();
