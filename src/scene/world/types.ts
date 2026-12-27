import { worldConfig, type SkyColorToken } from '../../config/world.config';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export interface MutableRef<T> {
  current: T;
}

export interface WorldSunEnv {
  /** Normalized direction vector pointing toward the sun. */
  dir: Vec3;
  /** Token key under `theme.scene.sky`. */
  colorToken: SkyColorToken;
  /** Linear directional sun intensity multiplier. */
  intensity: number;
}

export interface WorldWindEnv {
  /** Normalized XZ wind direction vector. */
  dir: Vec2;
  /** Wind speed in meters per second. */
  speed: number;
}

export interface WorldWeatherEnv {
  /** Decoded 64x64 storm intensity grid from `storm_b64` in [0, 1], or null before first frame. */
  stormField: Float32Array | null;
  /** Aggregate atmospheric dust/storm density in [0, 1]. */
  density01: number;
  /** Horizontal meteorological visibility in meters. */
  visibilityM: number;
}

/**
 * Per-frame shared environment contract consumed inside `useFrame` via `WorldEnvRef`.
 * Never stored in React state (AGENTS.md F9).
 */
export interface WorldEnv {
  sun: WorldSunEnv;
  wind: WorldWindEnv;
  weather: WorldWeatherEnv;
  timeSec: number;
}

export type DisturbanceKind = 'worm' | 'thumper' | 'vehicle' | 'storm';

/**
 * Sand/seismic disturbance emitter in centered world XZ coordinates.
 */
export interface DisturbanceSource {
  id: string;
  x: number;
  z: number;
  radius: number;
  strength: number;
  kind: DisturbanceKind;
}

/**
 * Fixed-capacity, pre-allocated disturbance buffer mutated in place by `src/connect/`
 * adapters so per-frame updates perform zero heap allocations.
 */
export interface DisturbanceBuffer {
  readonly items: DisturbanceSource[];
  readonly maxCount: number;
  count: number;
}

export type WorldEnvRef = MutableRef<WorldEnv>;
export type DisturbanceRef = MutableRef<DisturbanceBuffer>;

/**
 * Optional world-space terrain height lookup (worldX, worldZ) -> worldY.
 */
export type WorldHeightSampler = (worldX: number, worldZ: number) => number;

/**
 * Creates a fresh mutable `WorldEnv` initialized strictly from `worldConfig`.
 */
export function createDefaultWorldEnv(): WorldEnv {
  return {
    sun: {
      dir: [worldConfig.sun.dir[0], worldConfig.sun.dir[1], worldConfig.sun.dir[2]],
      colorToken: worldConfig.sun.colorToken,
      intensity: worldConfig.sun.intensity,
    },
    wind: {
      dir: [worldConfig.wind.dir[0], worldConfig.wind.dir[1]],
      speed: worldConfig.wind.speed,
    },
    weather: {
      stormField: null,
      density01: worldConfig.weather.baseDensity,
      visibilityM: worldConfig.weather.clearVisibilityM,
    },
    timeSec: 0,
  };
}

/**
 * Creates a pre-allocated fixed-size disturbance buffer sized from `worldConfig.disturbance.maxSources`.
 */
export function createDisturbanceBuffer(
  maxCount: number = worldConfig.disturbance.maxSources,
): DisturbanceBuffer {
  const safeMax = Math.max(0, Math.floor(maxCount));
  const items: DisturbanceSource[] = Array.from({ length: safeMax }, () => ({
    id: '',
    x: 0,
    z: 0,
    radius: 0,
    strength: 0,
    kind: 'vehicle' as DisturbanceKind,
  }));
  return {
    items,
    maxCount: safeMax,
    count: 0,
  };
}

/**
 * Writes a single disturbance entry into the pre-allocated buffer if capacity remains.
 * Returns true if written, false if the buffer is full.
 */
export function pushDisturbance(
  buffer: DisturbanceBuffer,
  id: string,
  x: number,
  z: number,
  radius: number,
  strength: number,
  kind: DisturbanceKind,
): boolean {
  if (buffer.count >= buffer.maxCount) return false;
  const slot = buffer.items[buffer.count];
  if (!slot) return false;
  slot.id = id;
  slot.x = x;
  slot.z = z;
  slot.radius = radius;
  slot.strength = strength;
  slot.kind = kind;
  buffer.count += 1;
  return true;
}
