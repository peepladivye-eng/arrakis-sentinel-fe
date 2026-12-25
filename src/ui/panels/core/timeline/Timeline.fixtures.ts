import { createSeededRng } from '../shared/seeded';
import type { TimelineEventMarker, TimelineLanePoint } from './Timeline';

export interface TimelineFixture {
  minTick: number;
  maxTick: number;
  currentTick: number;
  playing: boolean;
  markers: readonly TimelineEventMarker[];
  lane: readonly TimelineLanePoint[];
}

export function createTimelineFixture(seed = 2027): TimelineFixture {
  const rng = createSeededRng(seed);
  const minTick = 0;
  const maxTick = 288;
  const currentTick = 154;

  const lane: TimelineLanePoint[] = Array.from({ length: 25 }, (_, idx) => {
    const tick = idx * 12;
    const base = 0.25 + 0.45 * Math.sin((idx / 24) * Math.PI);
    const forecast = Number(Math.max(0.05, Math.min(0.95, base + (rng() - 0.5) * 0.08)).toFixed(3));
    const actual =
      tick <= currentTick
        ? Number(Math.max(0.05, Math.min(0.95, forecast + (rng() - 0.45) * 0.14)).toFixed(3))
        : null;
    return { tick, forecast, actual };
  });

  const markers: TimelineEventMarker[] = [
    { id: 'mk-storm', tick: 120, label: 'Storm front NE', severity: 'warn' },
    { id: 'mk-worm', tick: 150, label: 'Worm surge D4', severity: 'critical' },
    { id: 'mk-spoof', tick: 200, label: 'Sensor spoof S3', severity: 'critical' },
    { id: 'mk-fraud', tick: 230, label: 'Fraud burst', severity: 'warn' },
    { id: 'mk-tamper', tick: 260, label: 'Ledger tamper', severity: 'critical' },
  ];

  return {
    minTick,
    maxTick,
    currentTick,
    playing: true,
    markers,
    lane,
  };
}

export const timelineFixture: TimelineFixture = createTimelineFixture();
