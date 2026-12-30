import { describe, expect, it } from 'vitest';
import { encodeGrid, GRID_SIZE } from '../api/decode';
import type { Snapshot } from '../api/types';
import { worldConfig } from '../config/world.config';
import {
  createWorldStormCache,
  updateDisturbancesFromSnapshot,
  updateWorldEnvFromSnapshot,
} from '../connect/scene/worldAdapter';
import { cameraPathsConfig } from '../scene/camera/cameraPaths.config';
import {
  createDefaultWorldEnv,
  createDisturbanceBuffer,
} from '../scene/world/types';
import { shouldRenderLegacyTerrain } from '../scene/world/legacy';

function makeStormGrid(value: number): string {
  const arr = new Float32Array(GRID_SIZE * GRID_SIZE);
  arr.fill(value);
  return encodeGrid(arr, GRID_SIZE);
}

const EMPTY_KPIS = {
  spice_delivered_t: 0,
  harvesters_lost: 0,
  lost_worm: 0,
  lost_storm: 0,
  water_shortage_hours: 0,
  harvesters_saved: 0,
  thumpers_deployed: 0,
  spoofs_caught: 0,
  replans_risk: 0,
  worm_events: 0,
  strandings: 0,
  harvesters_active: 0,
  min_water_days: 0,
  mission_health: 95,
  sensors_quarantined: 0,
  sensors_offline: 0,
  fraud_loss: 0,
  flagged: 0,
  blocked: 0,
  escrow_held: 0,
  escrow_released: 0,
  escrow_frozen: 0,
} as const;

const EMPTY_SOLARI = {
  revenue: 0,
  fuel: 0,
  replacement: 0,
  thumpers: 0,
  water_purchase: 0,
  shortage_penalty: 0,
  rescue: 0,
  net_profit: 0,
  harvesters_saved: 0,
  water_per_kg: 0,
  recycling_index: 0.92,
} as const;

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    tick: 120,
    sim_time: 1800,
    speed: 1,
    policy: 'sentinel_full',
    seed: 2027,
    risk_b64: makeStormGrid(0),
    storm_b64: makeStormGrid(0),
    entities: [
      {
        id: 'harv-1',
        kind: 'harvester',
        name: 'Harvester 1',
        pos: [20, 40],
        trust: 0.9,
        status: 'ok',
      },
      {
        id: 'outpost-1',
        kind: 'outpost',
        name: 'Outpost 1',
        pos: [10, 10],
        trust: 0.95,
        status: 'ok',
      },
      {
        id: 'harv-lost',
        kind: 'harvester',
        name: 'Harvester Lost',
        pos: [15, 15],
        trust: 0.8,
        status: 'lost',
      },
    ],
    hotspots: [
      {
        cell: [32, 32],
        p: 0.8,
        r: 1,
        eta_ticks: 3,
        drivers: ['seismic'],
        label: 'H1',
      },
    ],
    shipments: [],
    alerts: [],
    kpis: { ...EMPTY_KPIS },
    kpis_solari: { ...EMPTY_SOLARI },
    active_events: [
      { id: 'ev-storm', type: 'storm_front', params: {}, start: 100, end: 200, target: null, scripted: true },
    ],
    worm_events: [],
    storms: [],
    thumpers: [{ id: 'thump-1', cell: [40, 24], ticks_left: 8, saving: null }],
    rescue: { assignments: [], unsaved: [] },
    pareto: [],
    imputed_cells: [],
    sensor_sites: [],
    assumptions: {
      spice_price: 1200,
      machine_value: 72000,
      gamma: 0.0061,
      c_fuel: 9,
      recycling_index: 0.92,
      thumper_cost: 300,
      shortage_penalty_per_hour: 250,
    },
    model: { risk: 'hgb+isotonic', water: 'quantile-hgb+cqr' },
    flagged_tx: [],
    ledger_head: { index: 119, hash: 'abc', ok: true, first_bad: null },
    chain: [],
    ...overrides,
  };
}

describe('worldAdapter & camera limits integration', () => {
  it('updates worldEnvRef in place with decoded stormField and weather visibility', () => {
    const envRef = { current: createDefaultWorldEnv() };
    const cache = createWorldStormCache();

    const calm = makeSnapshot({ tick: 10, storm_b64: makeStormGrid(0), active_events: [] });
    updateWorldEnvFromSnapshot(envRef, calm, 1.5, cache);
    expect(envRef.current.timeSec).toBe(1.5);
    expect(envRef.current.weather.stormField).toBeInstanceOf(Float32Array);
    expect(envRef.current.weather.stormField?.length).toBe(GRID_SIZE * GRID_SIZE);
    const calmVis = envRef.current.weather.visibilityM;

    const storm = makeSnapshot({
      tick: 120,
      storm_b64: makeStormGrid(0.7),
      active_events: [
        { id: 'ev-storm', type: 'storm_front', params: { intensity: 0.8 }, start: 100, end: 200, target: null, scripted: true },
      ],
    });
    updateWorldEnvFromSnapshot(envRef, storm, 2.5, cache);
    expect(envRef.current.weather.density01).toBeGreaterThan(0.7);
    expect(envRef.current.weather.visibilityM).toBeLessThan(calmVis);
    expect(envRef.current.weather.visibilityM).toBeGreaterThanOrEqual(
      worldConfig.weather.stormMinVisibilityM,
    );
  });

  it('fills fixed-size disturbanceRef without exceeding maxSources', () => {
    const buf = createDisturbanceBuffer(4);
    const disturbanceRef = { current: buf };
    const cache = createWorldStormCache();

    const snap = makeSnapshot({
      entities: Array.from({ length: 10 }, (_, idx) => ({
        id: `harv-${idx}`,
        kind: 'harvester' as const,
        name: `Harvester ${idx}`,
        pos: [10 + idx, 20] as [number, number],
        trust: 0.9,
        status: 'ok' as const,
      })),
    });

    const count = updateDisturbancesFromSnapshot(disturbanceRef, snap, cache);
    expect(count).toBe(4);
    expect(disturbanceRef.current).toBe(buf);
    expect(buf.count).toBe(4);
    expect(buf.items[0]?.kind).toBe('worm');
    expect(buf.items[1]?.kind).toBe('thumper');
    expect(buf.items[2]?.kind).toBe('storm');
    expect(buf.items[3]?.kind).toBe('vehicle');
    expect(buf.items[0]?.x).toBe(0);
    expect(buf.items[0]?.z).toBe(0);
  });

  it('places storm disturbances from real storm centres and skips the peak-cell fallback', () => {
    const disturbanceRef = { current: createDisturbanceBuffer(8) };
    const snap = makeSnapshot({
      hotspots: [],
      thumpers: [],
      active_events: [],
      storms: [{ id: 1, cx: 33.3, cy: 24.6, radius: 10.3, intensity: 0.8 }],
    });

    const count = updateDisturbancesFromSnapshot(disturbanceRef, snap);
    const kinds = Array.from({ length: count }, (_, i) => disturbanceRef.current.items[i]?.kind);
    expect(kinds).toContain('storm');
    expect(kinds).not.toContain('worm');
    const storm = disturbanceRef.current.items.find((item) => item.kind === 'storm');
    expect(storm).toBeDefined();
    expect(storm?.id).toBe('storm-1');
  });

  it('excludes lost vehicles and non-moving entities from disturbances', () => {
    const disturbanceRef = { current: createDisturbanceBuffer() };
    const snap = makeSnapshot({ hotspots: [], thumpers: [], active_events: [], storms: [] });
    const count = updateDisturbancesFromSnapshot(disturbanceRef, snap);
    expect(count).toBe(1);
    expect(disturbanceRef.current.items[0]?.id).toBe('harv-1');
  });

  it('uses WorldTerrain by default and honors useLegacyTerrain switch back', () => {
    expect(shouldRenderLegacyTerrain(false)).toBe(false);
    expect(shouldRenderLegacyTerrain(true)).toBe(true);
  });

  it('propagates world.config camera limits through cameraPathsConfig.limits', () => {
    expect(cameraPathsConfig.limits.maxDistance).toBe(worldConfig.camera.maxDistance);
    expect(cameraPathsConfig.limits.minDistance).toBe(worldConfig.camera.minDistance);
    expect(cameraPathsConfig.limits.minHeightAboveGround).toBe(
      worldConfig.camera.minHeightAboveGround,
    );
    expect(cameraPathsConfig.limits.minPolarAngleRad).toBe(worldConfig.camera.minPolarAngleRad);
    expect(cameraPathsConfig.limits.maxPolarAngleRad).toBe(worldConfig.camera.maxPolarAngleRad);
    expect(cameraPathsConfig.limits.near).toBe(worldConfig.camera.near);
    expect(cameraPathsConfig.limits.far).toBe(worldConfig.camera.far);
  });
});

