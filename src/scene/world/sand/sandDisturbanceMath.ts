import { Vector4 } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import type { DisturbanceBuffer, DisturbanceKind, DisturbanceSource } from '../types';

export const DISTURBANCE_KIND_CODE: Readonly<Record<DisturbanceKind, number>> = {
  worm: 0,
  thumper: 1,
  vehicle: 2,
  storm: 3,
} as const;

export const MAX_SAND_DISTURBANCES = worldConfig.disturbance.maxSources;

export function kindToDisturbanceCode(kind: DisturbanceKind): number {
  return DISTURBANCE_KIND_CODE[kind];
}

/**
 * Deterministic 0..1 hash derived from a disturbance source id so per-source
 * wave phases remain stable across frames without Math.random().
 */
export function hashDisturbanceId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

/**
 * Algebraic C1 soft-clamp strictly bounded to (-maxAbs, +maxAbs).
 * Matches the GLSL helper `sandSoftClamp(s, maxAbs)` exactly.
 */
export function softClampHeight(value: number, maxAbs: number): number {
  const safeMax = Math.max(0, maxAbs);
  if (safeMax === 0) return 0;
  return (value * safeMax) / (safeMax + Math.abs(value));
}

export interface DisturbanceSampleParams {
  x: number;
  z: number;
  radius: number;
  strength: number;
  kindCode: number;
  headingRad: number;
  phase: number;
}

/**
 * CPU mirror of the GLSL per-source disturbance height function.
 * Returns 0 immediately when distance >= effectiveRadius or kind is storm (3).
 */
export function evaluateSingleDisturbanceHeight(
  worldX: number,
  worldZ: number,
  src: DisturbanceSampleParams,
  timeSec: number,
): number {
  const kinds = worldConfig.sand.kinds;
  const kindCode = Math.round(src.kindCode);
  if (kindCode === DISTURBANCE_KIND_CODE.storm) return 0;

  let radiusScale: number;
  let strengthScale: number;
  if (kindCode === DISTURBANCE_KIND_CODE.worm) {
    radiusScale = kinds.worm.radiusScale;
    strengthScale = kinds.worm.strengthScale;
  } else if (kindCode === DISTURBANCE_KIND_CODE.thumper) {
    radiusScale = kinds.thumper.radiusScale;
    strengthScale = kinds.thumper.strengthScale;
  } else if (kindCode === DISTURBANCE_KIND_CODE.vehicle) {
    radiusScale = kinds.vehicle.radiusScale;
    strengthScale = kinds.vehicle.strengthScale;
  } else {
    return 0;
  }

  const effRadius = Math.max(0.001, src.radius * radiusScale);
  const dx = worldX - src.x;
  const dz = worldZ - src.z;
  const distSq = dx * dx + dz * dz;
  const radSq = effRadius * effRadius;
  if (distSq >= radSq) return 0;

  const strength = Math.max(0, Math.min(1, src.strength * strengthScale));
  if (strength <= 0) return 0;

  const invR = 1 / effRadius;
  const dist = Math.sqrt(distSq);
  const u = dist * invR;
  const env = 1 - smoothstep(0.62, 1.0, u);
  if (env <= 0) return 0;

  const relX = dx * invR;
  const relZ = dz * invR;
  const dirX = Math.cos(src.headingRad);
  const dirZ = Math.sin(src.headingRad);
  const along = relX * dirX + relZ * dirZ;
  const across = -relX * dirZ + relZ * dirX;

  if (kindCode === DISTURBANCE_KIND_CODE.worm) {
    const cfg = kinds.worm;
    const mound = Math.exp(-(across * across * 3.8 + (along - 0.08) * (along - 0.08) * 1.4)) * cfg.moundWeight;
    const rawRing = timeSec * cfg.speed * 0.22 + src.phase;
    const fracRing = rawRing - Math.floor(rawRing);
    const ringWave = Math.sin((u - fracRing) * 12.0) * 0.5 + 0.5;
    const craterInner = -Math.exp(-Math.pow((u - 0.22) * 5.2, 2)) * cfg.craterDepth;
    const craterRim = Math.exp(-Math.pow((u - 0.48) * 4.8, 2)) * cfg.rimHeight * (0.72 + 0.28 * ringWave);
    const absAcross = Math.abs(across);
    const cascade =
      Math.sin(absAcross * 16.0 - timeSec * cfg.speed * 3.5 + along * 5.0) *
      Math.exp(-absAcross * 2.4) *
      smoothstep(0.08, 0.35, absAcross) *
      cfg.cascadeAmp;
    return (mound + craterInner + craterRim + cascade) * env * strength * cfg.heightScale;
  }

  if (kindCode === DISTURBANCE_KIND_CODE.thumper) {
    const cfg = kinds.thumper;
    const wave = Math.sin(u * cfg.ringFrequency - timeSec * cfg.speed * Math.PI * 2 + src.phase * Math.PI * 2);
    const damping = Math.exp(-u * cfg.decay) * env;
    const centerDimple = -Math.exp(-u * u * 18.0) * 0.35;
    return (wave * 0.7 + centerDimple) * damping * strength * cfg.heightScale;
  }

  // vehicle: faint wake groove
  const cfg = kinds.vehicle;
  const behindMask = smoothstep(0.2, -0.05, along) * (1 - smoothstep(-0.45, -1.0, along));
  const absAcross = Math.abs(across);
  const trackOffset = absAcross - 0.22;
  const groove = -Math.exp(-trackOffset * trackOffset * 42.0) * cfg.grooveDepth;
  const bermOffset = absAcross - 0.38;
  const berm = Math.exp(-bermOffset * bermOffset * 32.0) * cfg.bermHeight;
  const raw = (groove + berm) * behindMask * env * strength * cfg.heightScale;
  return raw === 0 ? 0 : raw;
}

/**
 * Evaluates the soft-clamped aggregate sand displacement height at (worldX, worldZ).
 */
export function evaluateSandDisturbanceHeight(
  worldX: number,
  worldZ: number,
  sources: readonly DisturbanceSampleParams[],
  timeSec: number,
  maxHeight: number = worldConfig.sand.maxHeight,
): number {
  let total = 0;
  const limit = Math.min(sources.length, MAX_SAND_DISTURBANCES);
  for (let i = 0; i < limit; i += 1) {
    const s = sources[i];
    if (!s) continue;
    total += evaluateSingleDisturbanceHeight(worldX, worldZ, s, timeSec);
  }
  return softClampHeight(total, maxHeight);
}

/**
 * Finite-difference XZ height slope (dh/dx, dh/dz) matching the GLSL gradient helper.
 */
export function evaluateSandDisturbanceSlope(
  worldX: number,
  worldZ: number,
  sources: readonly DisturbanceSampleParams[],
  timeSec: number,
  epsilon: number = worldConfig.sand.normalEpsilon,
  maxHeight: number = worldConfig.sand.maxHeight,
): [number, number] {
  const e = Math.max(0.01, epsilon);
  const inv2e = 0.5 / e;
  const hx0 = evaluateSandDisturbanceHeight(worldX - e, worldZ, sources, timeSec, maxHeight);
  const hx1 = evaluateSandDisturbanceHeight(worldX + e, worldZ, sources, timeSec, maxHeight);
  const hz0 = evaluateSandDisturbanceHeight(worldX, worldZ - e, sources, timeSec, maxHeight);
  const hz1 = evaluateSandDisturbanceHeight(worldX, worldZ + e, sources, timeSec, maxHeight);
  return [(hx1 - hx0) * inv2e, (hz1 - hz0) * inv2e];
}

export interface HeadingTrackerSlot {
  id: string;
  x: number;
  z: number;
  headingRad: number;
  phase: number;
  spawnTimeSec: number;
  active: boolean;
}

export interface SandHeadingTracker {
  readonly slots: HeadingTrackerSlot[];
  readonly maxCount: number;
  frameStamp: number;
}

export function createSandHeadingTracker(maxCount: number = MAX_SAND_DISTURBANCES): SandHeadingTracker {
  const defaultHeading = Math.atan2(worldConfig.wind.dir[1], worldConfig.wind.dir[0]);
  const safeMax = Math.max(1, Math.floor(maxCount));
  const slots: HeadingTrackerSlot[] = Array.from({ length: safeMax }, () => ({
    id: '',
    x: 0,
    z: 0,
    headingRad: defaultHeading,
    phase: 0,
    spawnTimeSec: 0,
    active: false,
  }));
  return {
    slots,
    maxCount: safeMax,
    frameStamp: 0,
  };
}

function findOrCreateHeadingSlot(
  tracker: SandHeadingTracker,
  source: DisturbanceSource,
  timeSec: number,
): HeadingTrackerSlot {
  const defaultHeading = Math.atan2(worldConfig.wind.dir[1], worldConfig.wind.dir[0]);
  let freeSlot: HeadingTrackerSlot | null = null;
  for (let i = 0; i < tracker.maxCount; i += 1) {
    const slot = tracker.slots[i];
    if (!slot) continue;
    if (slot.id === source.id && source.id.length > 0) {
      const dx = source.x - slot.x;
      const dz = source.z - slot.z;
      const moveSq = dx * dx + dz * dz;
      if (moveSq > 1e-6) {
        slot.headingRad = Math.atan2(dz, dx);
        slot.x = source.x;
        slot.z = source.z;
      }
      slot.active = true;
      return slot;
    }
    if (!slot.active && freeSlot === null) {
      freeSlot = slot;
    }
  }
  const target = freeSlot ?? tracker.slots[0];
  if (!target) {
    return {
      id: source.id,
      x: source.x,
      z: source.z,
      headingRad: defaultHeading,
      phase: hashDisturbanceId(source.id),
      spawnTimeSec: timeSec,
      active: true,
    };
  }
  target.id = source.id;
  target.x = source.x;
  target.z = source.z;
  target.headingRad = defaultHeading;
  target.phase = hashDisturbanceId(source.id);
  target.spawnTimeSec = timeSec;
  target.active = true;
  return target;
}

/**
 * Resolves the active disturbance cap for a quality tier, always bounded by maxSources.
 */
export function resolveDisturbanceCap(qualityTier?: QualityTierName): number {
  const hardMax = worldConfig.disturbance.maxSources;
  if (!qualityTier) return hardMax;
  return Math.max(0, Math.min(hardMax, worldConfig.sand.tiers[qualityTier].maxDisturbances));
}

/**
 * Packs a DisturbanceBuffer into pre-allocated GPU uniform arrays with zero heap allocations.
 * Safely clamps overflow counts, skips storm sources (storm = none), and preserves travel headings.
 * Returns the number of active entries written.
 */
export function packDisturbanceUniforms(
  buffer: DisturbanceBuffer,
  posRadOut: Vector4[],
  metaOut: Vector4[],
  tracker: SandHeadingTracker,
  timeSec: number,
  maxActive: number = MAX_SAND_DISTURBANCES,
): number {
  const arrayCap = Math.min(posRadOut.length, metaOut.length, MAX_SAND_DISTURBANCES);
  const effectiveCap = Math.max(0, Math.min(arrayCap, maxActive));
  const rawCount = Number.isFinite(buffer.count) ? Math.floor(buffer.count) : 0;
  const clampedCount = Math.max(0, Math.min(rawCount, buffer.items.length));

  for (let i = 0; i < tracker.maxCount; i += 1) {
    const slot = tracker.slots[i];
    if (slot) slot.active = false;
  }

  let written = 0;
  for (let i = 0; i < clampedCount && written < effectiveCap; i += 1) {
    const item = buffer.items[i];
    if (!item) continue;
    // Storm emits zero sand disturbance; skip packing so GPU loops skip it entirely.
    if (item.kind === 'storm') continue;
    if (!Number.isFinite(item.x) || !Number.isFinite(item.z) || !Number.isFinite(item.radius)) {
      continue;
    }
    const kindCfg = worldConfig.sand.kinds[item.kind];
    const effRadius = Math.max(0.001, item.radius * kindCfg.radiusScale);
    const effStrength = Math.max(0, Math.min(1, item.strength * kindCfg.strengthScale));
    if (effStrength <= 0) continue;

    const tracked = findOrCreateHeadingSlot(tracker, item, timeSec);
    const posRad = posRadOut[written];
    const meta = metaOut[written];
    if (!posRad || !meta) break;

    posRad.set(item.x, item.z, effRadius, effRadius * effRadius);
    meta.set(effStrength, kindToDisturbanceCode(item.kind), tracked.headingRad, tracked.phase);
    written += 1;
  }

  // Clear trailing unused slots for cleanliness & deterministic GPU reads.
  for (let i = written; i < arrayCap; i += 1) {
    const posRad = posRadOut[i];
    const meta = metaOut[i];
    if (posRad) posRad.set(0, 0, 0.001, 0);
    if (meta) meta.set(0, DISTURBANCE_KIND_CODE.storm, 0, 0);
  }

  return written;
}

export interface SandEmitterState {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
  kind: DisturbanceKind;
  headingRad: number;
  spawnTimeSec: number;
  phase: number;
  active: boolean;
}

export interface SandEmitterPool {
  readonly items: SandEmitterState[];
  readonly maxCount: number;
  readonly tracker: SandHeadingTracker;
  count: number;
}

export function createSandEmitterPool(maxCount: number = worldConfig.sand.maxEmitters): SandEmitterPool {
  const safeMax = Math.max(1, Math.floor(maxCount));
  const defaultHeading = Math.atan2(worldConfig.wind.dir[1], worldConfig.wind.dir[0]);
  const items: SandEmitterState[] = Array.from({ length: safeMax }, () => ({
    id: '',
    x: 0,
    y: 0,
    z: 0,
    radius: 0,
    strength: 0,
    kind: 'worm',
    headingRad: defaultHeading,
    spawnTimeSec: 0,
    phase: 0,
    active: false,
  }));
  return {
    items,
    maxCount: safeMax,
    tracker: createSandHeadingTracker(MAX_SAND_DISTURBANCES),
    count: 0,
  };
}

/**
 * Extracts active emitter states from a DisturbanceBuffer in place (zero allocations).
 * `includeThumpers = false` is used by TremorRidge so it is driven solely by worm sources.
 */
export function syncSandEmittersFromDisturbances(
  pool: SandEmitterPool,
  buffer: DisturbanceBuffer,
  timeSec: number,
  includeThumpers: boolean,
  sampleWorldHeight?: (worldX: number, worldZ: number) => number,
): number {
  const rawCount = Number.isFinite(buffer.count) ? Math.floor(buffer.count) : 0;
  const clampedCount = Math.max(0, Math.min(rawCount, buffer.items.length));

  for (let i = 0; i < pool.tracker.maxCount; i += 1) {
    const slot = pool.tracker.slots[i];
    if (slot) slot.active = false;
  }

  let written = 0;
  for (let i = 0; i < clampedCount && written < pool.maxCount; i += 1) {
    const item = buffer.items[i];
    if (!item) continue;
    const allowed = item.kind === 'worm' || (includeThumpers && item.kind === 'thumper');
    if (!allowed) continue;
    if (item.strength <= 0 || item.radius <= 0) continue;

    const tracked = findOrCreateHeadingSlot(pool.tracker, item, timeSec);
    const dst = pool.items[written];
    if (!dst) break;

    dst.id = item.id;
    dst.x = item.x;
    dst.y = sampleWorldHeight ? sampleWorldHeight(item.x, item.z) : 0;
    dst.z = item.z;
    dst.radius = item.radius;
    dst.strength = Math.max(0, Math.min(1, item.strength));
    dst.kind = item.kind;
    dst.headingRad = tracked.headingRad;
    dst.spawnTimeSec = tracked.spawnTimeSec;
    dst.phase = tracked.phase;
    dst.active = true;
    written += 1;
  }

  for (let i = written; i < pool.maxCount; i += 1) {
    const dst = pool.items[i];
    if (dst) dst.active = false;
  }

  pool.count = written;
  return written;
}

/**
 * Convenience helper to sample a DisturbanceBuffer on CPU for tests and tooling.
 */
export function buildSampleParamsFromBuffer(
  buffer: DisturbanceBuffer,
  tracker: SandHeadingTracker = createSandHeadingTracker(),
  timeSec = 0,
): DisturbanceSampleParams[] {
  const out: DisturbanceSampleParams[] = [];
  const rawCount = Math.max(0, Math.min(Math.floor(buffer.count), buffer.items.length, MAX_SAND_DISTURBANCES));
  for (let i = 0; i < rawCount; i += 1) {
    const item = buffer.items[i];
    if (!item) continue;
    const tracked = findOrCreateHeadingSlot(tracker, item, timeSec);
    out.push({
      x: item.x,
      z: item.z,
      radius: item.radius,
      strength: item.strength,
      kindCode: kindToDisturbanceCode(item.kind),
      headingRad: tracked.headingRad,
      phase: tracked.phase,
    });
  }
  return out;
}
