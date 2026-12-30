import { decodeGrid, GRID_SIZE } from '../../api/decode';
import type { EntityKind, Snapshot } from '../../api/types';
import { worldConfig } from '../../config/world.config';
import { cellToWorld } from '../../scene/entities/coords';
import {
  type DisturbanceBuffer,
  pushDisturbance,
  type DisturbanceRef,
  type WorldEnvRef,
} from '../../scene/world/types';

const MOVING_VEHICLE_KINDS: ReadonlySet<EntityKind> = new Set<EntityKind>([
  'harvester',
  'carrier',
  'rescuer',
]);

export interface WorldStormCache {
  lastTick: number;
  lastStormB64: string;
  stormField: Float32Array | null;
  peakValue: number;
  peakCell: [number, number];
  meanValue: number;
}

export function createWorldStormCache(): WorldStormCache {
  return {
    lastTick: -1,
    lastStormB64: '',
    stormField: null,
    peakValue: 0,
    peakCell: [GRID_SIZE * 0.5, GRID_SIZE * 0.5],
    meanValue: 0,
  };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function computeStormMetrics(field: Float32Array, size: number): {
  meanValue: number;
  peakValue: number;
  peakCell: [number, number];
} {
  let sum = 0;
  let peak = 0;
  let peakIdx = 0;
  const count = field.length;
  for (let i = 0; i < count; i += 1) {
    const v = field[i] ?? 0;
    sum += v;
    if (v > peak) {
      peak = v;
      peakIdx = i;
    }
  }
  const py = Math.floor(peakIdx / size);
  const px = peakIdx - py * size;
  return {
    meanValue: count > 0 ? sum / count : 0,
    peakValue: peak,
    peakCell: [px, py],
  };
}

function hasActiveStormEvent(snapshot: Snapshot): boolean {
  return snapshot.active_events.some((ev) => ev.type.toLowerCase().includes('storm'));
}

function refreshStormCache(cache: WorldStormCache, snapshot: Snapshot): WorldStormCache {
  if (cache.lastTick === snapshot.tick && cache.lastStormB64 === snapshot.storm_b64) {
    return cache;
  }
  const size = worldConfig.weather.gridSize;
  let field: Float32Array | null = null;
  if (snapshot.storm_b64) {
    field = decodeGrid(snapshot.storm_b64, size);
  }
  cache.lastTick = snapshot.tick;
  cache.lastStormB64 = snapshot.storm_b64;
  cache.stormField = field;
  if (field) {
    const metrics = computeStormMetrics(field, size);
    cache.meanValue = metrics.meanValue;
    cache.peakValue = metrics.peakValue;
    cache.peakCell = metrics.peakCell;
  } else {
    cache.meanValue = 0;
    cache.peakValue = 0;
    cache.peakCell = [size * 0.5, size * 0.5];
  }
  return cache;
}

/**
 * Updates `worldEnvRef` in place from a `Snapshot` inside `useFrame` (zero React re-renders, F9).
 * Uses `cache` so `storm_b64` is decoded at most once per snapshot tick.
 */
export function updateWorldEnvFromSnapshot(
  envRef: WorldEnvRef,
  snapshot: Snapshot | null,
  timeSec: number,
  cache: WorldStormCache,
): void {
  const env = envRef.current;
  env.sun.dir[0] = worldConfig.sun.dir[0];
  env.sun.dir[1] = worldConfig.sun.dir[1];
  env.sun.dir[2] = worldConfig.sun.dir[2];
  env.sun.colorToken = worldConfig.sun.colorToken;
  env.sun.intensity = worldConfig.sun.intensity;

  env.wind.dir[0] = worldConfig.wind.dir[0];
  env.wind.dir[1] = worldConfig.wind.dir[1];
  env.wind.speed = worldConfig.wind.speed;
  env.timeSec = timeSec;

  if (!snapshot) {
    env.weather.stormField = null;
    env.weather.density01 = worldConfig.weather.baseDensity;
    env.weather.visibilityM = worldConfig.weather.clearVisibilityM;
    return;
  }

  refreshStormCache(cache, snapshot);
  const stormActive = hasActiveStormEvent(snapshot);
  const rawDensity =
    worldConfig.weather.baseDensity +
    cache.meanValue * 0.8 +
    cache.peakValue * 0.25 +
    (stormActive ? worldConfig.weather.stormEventBoost : 0);
  const density01 = clamp01(rawDensity);

  const clearVis = worldConfig.weather.clearVisibilityM;
  const stormVis = worldConfig.weather.stormMinVisibilityM;
  const visibilityM = clearVis + (stormVis - clearVis) * density01;

  env.weather.stormField = cache.stormField;
  env.weather.density01 = density01;
  env.weather.visibilityM = visibilityM;
}

/**
 * Updates `disturbanceRef` in place with zero heap allocations.
 * Sources priority: worm hotspots -> thumpers -> active storm events -> moving entities.
 */
export function updateDisturbancesFromSnapshot(
  disturbanceRef: DisturbanceRef,
  snapshot: Snapshot | null,
  cache?: WorldStormCache,
): number {
  const buffer = disturbanceRef.current;
  buffer.count = 0;
  if (!snapshot) return 0;

  const gridSize = worldConfig.region.size;
  const {
    wormRadius,
    wormStrength,
    thumperRadius,
    thumperStrength,
    vehicleRadius,
    vehicleStrength,
    stormRadius,
    stormStrength,
  } = worldConfig.disturbance;

  // 1. Worm hotspots
  for (let i = 0; i < snapshot.hotspots.length; i += 1) {
    const hs = snapshot.hotspots[i];
    if (!hs) continue;
    const [wx, , wz] = cellToWorld(hs.cell[0], hs.cell[1], gridSize);
    const strength = clamp01(hs.p * wormStrength);
    const radius = wormRadius * (0.6 + 0.55 * clamp01(hs.p));
    if (!pushDisturbance(buffer, `worm-${i}`, wx, wz, radius, strength, 'worm')) {
      return buffer.count;
    }
  }

  // 2. Active thumpers
  if (snapshot.thumpers) {
    for (let i = 0; i < snapshot.thumpers.length; i += 1) {
      const th = snapshot.thumpers[i];
      if (!th || th.ticks_left <= 0) continue;
      const [wx, , wz] = cellToWorld(th.cell[0], th.cell[1], gridSize);
      if (!pushDisturbance(buffer, th.id, wx, wz, thumperRadius, thumperStrength, 'thumper')) {
        return buffer.count;
      }
    }
  }

  // 3a. Real backend storm fronts: disturb around each storm centre (docs/CONTRACT.md section 1).
  if (snapshot.storms.length > 0) {
    for (let i = 0; i < snapshot.storms.length; i += 1) {
      const storm = snapshot.storms[i];
      if (!storm) continue;
      const [wx, , wz] = cellToWorld(storm.cx, storm.cy, gridSize);
      const strength = clamp01(storm.intensity) * stormStrength;
      const radius = stormRadius * (0.6 + 0.8 * clamp01(storm.intensity));
      if (!pushDisturbance(buffer, `storm-${storm.id}`, wx, wz, radius, strength, 'storm')) {
        return buffer.count;
      }
    }
    return advanceAfterStorms(buffer, snapshot, gridSize);
  }

  // 3b. Mock fallback: active storm event centered on peak storm cell (or region center)
  if (hasActiveStormEvent(snapshot)) {
    const stormCell: [number, number] = cache?.peakCell ?? [gridSize * 0.5, gridSize * 0.5];
    const [wx, , wz] = cellToWorld(stormCell[0], stormCell[1], gridSize);
    const strength = clamp01(Math.max(0.45, cache?.peakValue ?? 0.65) * stormStrength);
    if (!pushDisturbance(buffer, 'storm-front', wx, wz, stormRadius, strength, 'storm')) {
      return buffer.count;
    }
  }

  // 4. Moving entities (harvesters, carriers, rescuers)
  for (let i = 0; i < snapshot.entities.length; i += 1) {
    const entity = snapshot.entities[i];
    if (!entity || entity.status === 'lost' || !MOVING_VEHICLE_KINDS.has(entity.kind)) {
      continue;
    }
    const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize);
    if (!pushDisturbance(buffer, entity.id, wx, wz, vehicleRadius, vehicleStrength, 'vehicle')) {
      return buffer.count;
    }
  }

  return buffer.count;
}


/**
 * Continues disturbance filling with moving vehicles after real storm fronts
 * have consumed the storm disturbance budget (AGENTS.md F9, zero allocations).
 */
function advanceAfterStorms(
  buffer: DisturbanceBuffer,
  snapshot: Snapshot,
  gridSize: number,
): number {
  const { vehicleRadius, vehicleStrength } = worldConfig.disturbance;
  for (let i = 0; i < snapshot.entities.length; i += 1) {
    const entity = snapshot.entities[i];
    if (!entity || entity.status === 'lost' || !MOVING_VEHICLE_KINDS.has(entity.kind)) {
      continue;
    }
    const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize);
    if (!pushDisturbance(buffer, entity.id, wx, wz, vehicleRadius, vehicleStrength, 'vehicle')) {
      return buffer.count;
    }
  }
  return buffer.count;
}




