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

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    tick: 120,
    sim_time: 'D2 06:00',
    speed: 1,
    policy: 'sentinel_full',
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
    hotspots: [{ cell: [32, 32], p: 0.8, eta_ticks: 3, drivers: ['seismic'] }],
    shipments: [],
    alerts: [],
    flagged_tx: [],
    ledger_head: { index: 120, hash: 'abc', ok: true, first_bad: null },
    kpis: {
      spice_delivered: 100,
      harvesters_lost: 0,
      water_shortage_hours: 0,
      fraud_loss: 0,
      mission_health: 95,
    },
    active_events: [],
    thumpers: [{ id: 'thump-1', cell: [40, 24], ticks_left: 8 }],
    ...overrides,
  };
}

describe('worldAdapter & camera limits integration', () => {
  it('updates worldEnvRef in place with decoded stormField and weather visibility', () => {
    const envRef = { current: createDefaultWorldEnv() };
    const cache = createWorldStormCache();

    const calm = makeSnapshot({ tick: 10, storm_b64: makeStormGrid(0) });
    updateWorldEnvFromSnapshot(envRef, calm, 1.5, cache);
    expect(envRef.current.timeSec).toBe(1.5);
    expect(envRef.current.weather.stormField).toBeInstanceOf(Float32Array);
    expect(envRef.current.weather.stormField?.length).toBe(GRID_SIZE * GRID_SIZE);
    const calmVis = envRef.current.weather.visibilityM;

    const storm = makeSnapshot({
      tick: 120,
      storm_b64: makeStormGrid(0.7),
      active_events: [{ type: 'storm_front', params: { intensity: 0.8 } }],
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
      active_events: [{ type: 'storm_front', params: {} }],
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
    // Verify cell [32, 32] maps to centered world (0, 0).
    expect(buf.items[0]?.x).toBe(0);
    expect(buf.items[0]?.z).toBe(0);
  });

  it('excludes lost vehicles and non-moving entities from disturbances', () => {
    const disturbanceRef = { current: createDisturbanceBuffer() };
    const snap = makeSnapshot({ hotspots: [], thumpers: [], active_events: [] });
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
