import { DEFAULT_GRID_SIZE } from './coords';
import { createSeededRng } from './rng';
import type {
  EntityView,
  HotspotView,
  RouteView,
  ThumperView,
  WormRippleEvent,
} from './types';

export const ENTITIES_LAB_SEED = 2027;

export interface EntitiesLabFixtures {
  seed: number;
  gridSize: number;
  entities: EntityView[];
  routes: RouteView[];
  hotspots: HotspotView[];
  thumpers: ThumperView[];
  wormRipples: WormRippleEvent[];
  riskGrid: Float32Array;
  riskHiGrid: Float32Array;
  stormGrid: Float32Array;
}

function buildRiskGrids(size: number, seed: number): {
  riskGrid: Float32Array;
  riskHiGrid: Float32Array;
} {
  const rng = createSeededRng(seed ^ 0x1a2b3c);
  const riskGrid = new Float32Array(size * size);
  const riskHiGrid = new Float32Array(size * size);

  const peaks: Array<{ x: number; y: number; amp: number; r: number }> = [
    { x: 18, y: 20, amp: 0.92, r: 9.5 },
    { x: 44, y: 38, amp: 0.78, r: 8.5 },
    { x: 26, y: 48, amp: 0.46, r: 7.5 },
  ];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let val = rng() * 0.04;
      for (const peak of peaks) {
        const dx = x - peak.x;
        const dy = y - peak.y;
        val += peak.amp * Math.exp(-(dx * dx + dy * dy) / (2 * peak.r * peak.r));
      }
      const clamped = Math.max(0, Math.min(1, val));
      const idx = y * size + x;
      riskGrid[idx] = clamped;
      // Upper bound is strictly >= point estimate with wider uncertainty on the fringes.
      const margin = 0.08 + 0.14 * Math.sin(clamped * Math.PI);
      riskHiGrid[idx] = Math.max(clamped, Math.min(1, clamped + margin));
    }
  }

  return { riskGrid, riskHiGrid };
}

function buildStormGrid(size: number, seed: number): Float32Array {
  const rng = createSeededRng(seed ^ 0x4d5e6f);
  const grid = new Float32Array(size * size);
  const cx = 46;
  const cy = 18;
  const rx = 12;
  const ry = 9;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const blob = Math.exp(-(dx * dx + dy * dy) * 0.9);
      const val = Math.max(0, Math.min(1, blob + (rng() - 0.5) * 0.04));
      grid[y * size + x] = val;
    }
  }

  return grid;
}

/**
 * Deterministic seeded fixtures covering every entity kind (plus an unknown fallback kind),
 * every status (ok, degraded, quarantined, lost), all three trust tiers, routes, hotspots,
 * thumpers, worm ripple events, risk/riskHi grids, and a storm grid.
 */
export function buildEntitiesLabFixtures(
  seed: number = ENTITIES_LAB_SEED,
  gridSize: number = DEFAULT_GRID_SIZE,
): EntitiesLabFixtures {
  const { riskGrid, riskHiGrid } = buildRiskGrids(gridSize, seed);
  const stormGrid = buildStormGrid(gridSize, seed);

  const entities: EntityView[] = [
    // Known kinds arranged cleanly across the map, covering all 4 statuses & all 3 trust tiers.
    { id: 'outpost-01', kind: 'outpost', pos: [10, 12], trust: 0.95, status: 'ok', heading: 0 },
    { id: 'outpost-02', kind: 'outpost', pos: [52, 50], trust: 0.52, status: 'degraded', heading: 0.6 },
    { id: 'refinery-01', kind: 'refinery', pos: [12, 34], trust: 0.88, status: 'ok', heading: 0.3 },
    { id: 'depot-01', kind: 'depot', pos: [34, 14], trust: 0.78, status: 'ok', heading: 0 },
    { id: 'vendor-01', kind: 'vendor', pos: [36, 50], trust: 0.22, status: 'quarantined', heading: 1.1 },
    { id: 'harvester-01', kind: 'harvester', pos: [20, 28], trust: 0.84, status: 'ok', heading: 0.4 },
    { id: 'harvester-02', kind: 'harvester', pos: [28, 36], trust: 0.46, status: 'degraded', heading: 2.1 },
    { id: 'harvester-03', kind: 'harvester', pos: [18, 20], trust: 0.14, status: 'lost', heading: 1.6 },
    { id: 'carrier-01', kind: 'carrier', pos: [32, 24], trust: 0.91, status: 'ok', heading: 1.2 },
    { id: 'carrier-02', kind: 'carrier', pos: [44, 30], trust: 0.5, status: 'degraded', heading: 2.5 },
    { id: 'sensor-01', kind: 'sensor', pos: [24, 16], trust: 0.96, status: 'ok', heading: 0 },
    { id: 'sensor-02', kind: 'sensor', pos: [46, 20], trust: 0.28, status: 'quarantined', heading: 0 },
    { id: 'rescuer-01', kind: 'rescuer', pos: [16, 44], trust: 0.93, status: 'ok', heading: -0.5 },
    // Unknown kind to verify fallback generic marker rendering.
    { id: 'mystery-01', kind: 'unknown_artifact', pos: [50, 38], trust: 0.42, status: 'ok', heading: 0.8 },
  ];

  const routes: RouteView[] = [
    {
      id: 'route-harv-1',
      owner: 'harvester',
      points: [
        [12, 34],
        [16, 31],
        [20, 28],
        [26, 32],
        [28, 36],
      ],
    },
    {
      id: 'route-harv-abandoned',
      owner: 'harvester',
      dimmed: true,
      points: [
        [12, 34],
        [14, 26],
        [18, 20],
        [28, 16],
        [36, 50],
      ],
    },
    {
      id: 'route-water-1',
      owner: 'carrier',
      points: [
        [34, 14],
        [32, 24],
        [44, 30],
        [48, 40],
        [52, 50],
      ],
    },
    {
      id: 'route-rescue-1',
      owner: 'rescuer',
      points: [
        [16, 44],
        [20, 36],
        [18, 20],
      ],
    },
  ];

  const hotspots: HotspotView[] = [
    { cell: [18, 20], p: 0.92 },
    { cell: [44, 38], p: 0.78 },
    { cell: [26, 48], p: 0.46 },
    { cell: [50, 22], p: 0.24 },
  ];

  const thumpers: ThumperView[] = [
    { id: 'thumper-01', cell: [24, 30], ticksLeft: 9, radius: 6.5 },
    { id: 'thumper-02', cell: [39, 43], ticksLeft: 5, radius: 5.5 },
  ];

  const wormRipples: WormRippleEvent[] = [
    { id: 'worm-01', cell: [18, 20], durationSec: 2.6, maxRadius: 8.5 },
    { id: 'worm-02', cell: [44, 38], durationSec: 3.1, maxRadius: 6.5 },
  ];

  return {
    seed,
    gridSize,
    entities,
    routes,
    hotspots,
    thumpers,
    wormRipples,
    riskGrid,
    riskHiGrid,
    stormGrid,
  };
}
