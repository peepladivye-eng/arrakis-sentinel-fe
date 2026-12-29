import { worldConfig } from '../../../config/world.config';
import { createFxSeededRng } from '../../fx/rng';
import type { DisturbanceBuffer } from '../types';
import { pushDisturbance } from '../types';

export interface ScriptedThumperSite {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly phase: number;
  readonly strength: number;
}

export interface SandLabFixtureSpec {
  readonly seed: number;
  readonly wormPoints: readonly (readonly [number, number])[];
  readonly thumpers: readonly ScriptedThumperSite[];
  readonly vehicleStart: readonly [number, number];
  readonly vehicleEnd: readonly [number, number];
  readonly stormCenter: readonly [number, number];
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Deterministic seeded fixtures for `sand.lab.tsx` and sand dynamics tests.
 * Reuses Lane FX's Mulberry32 PRNG (`createFxSeededRng`) — no `Math.random()`.
 */
export function buildSandLabFixtures(
  seed: number = worldConfig.sand.defaultSeed,
): SandLabFixtureSpec {
  const rng = createFxSeededRng(seed);
  const lateralJitter = (rng() - 0.5) * 4;
  const zOffset = (rng() - 0.5) * 3;

  const wormPoints: readonly (readonly [number, number])[] = [
    [-22, 10 + zOffset],
    [-10, 2 + lateralJitter],
    [2, -4 - zOffset * 0.5],
    [13, 3 + lateralJitter * 0.6],
    [22, -7 - zOffset * 0.3],
  ];

  const thumpers: ScriptedThumperSite[] = [
    {
      id: 'sand-lab-thumper-0',
      x: -8 + (rng() - 0.5) * 2.5,
      z: -11 + (rng() - 0.5) * 2.5,
      radius: worldConfig.disturbance.thumperRadius,
      phase: rng(),
      strength: worldConfig.disturbance.thumperStrength,
    },
    {
      id: 'sand-lab-thumper-1',
      x: 11 + (rng() - 0.5) * 2.5,
      z: 10 + (rng() - 0.5) * 2.5,
      radius: worldConfig.disturbance.thumperRadius * 0.92,
      phase: rng(),
      strength: worldConfig.disturbance.thumperStrength * 0.9,
    },
  ];

  return {
    seed,
    wormPoints,
    thumpers,
    vehicleStart: [-16, -15 + (rng() - 0.5) * 2],
    vehicleEnd: [16, -12 + (rng() - 0.5) * 2],
    stormCenter: [0, 14],
  };
}

/**
 * Evaluates a smooth piecewise Catmull-Rom position along the scripted worm path.
 */
export function sampleWormPath(
  points: readonly (readonly [number, number])[],
  progress: number,
): [number, number] {
  const n = points.length;
  if (n === 0) return [0, 0];
  const first = points[0];
  if (n === 1 || !first) return first ? [first[0], first[1]] : [0, 0];

  const t = clamp01(progress) * (n - 1);
  const seg = Math.min(n - 2, Math.floor(t));
  const u = t - seg;

  const p0 = points[Math.max(0, seg - 1)] ?? first;
  const p1 = points[seg] ?? first;
  const p2 = points[Math.min(n - 1, seg + 1)] ?? p1;
  const p3 = points[Math.min(n - 1, seg + 2)] ?? p2;

  const u2 = u * u;
  const u3 = u2 * u;

  const interp = (a: number, b: number, c: number, d: number): number =>
    0.5 *
    (2 * b +
      (-a + c) * u +
      (2 * a - 5 * b + 4 * c - d) * u2 +
      (-a + 3 * b - 3 * c + d) * u3);

  return [interp(p0[0], p1[0], p2[0], p3[0]), interp(p0[1], p1[1], p2[1], p3[1])];
}

/**
 * Populates a pre-allocated DisturbanceBuffer from scripted worm, thumper, vehicle,
 * and storm fixtures at normalized `progress` in [0, 1].
 */
export function populateSandLabDisturbances(
  buffer: DisturbanceBuffer,
  fixture: SandLabFixtureSpec,
  progress: number,
): void {
  const p = clamp01(progress);
  buffer.count = 0;

  const [wx, wz] = sampleWormPath(fixture.wormPoints, p);
  pushDisturbance(
    buffer,
    'sand-lab-worm-0',
    wx,
    wz,
    worldConfig.disturbance.wormRadius,
    worldConfig.disturbance.wormStrength,
    'worm',
  );

  for (let i = 0; i < fixture.thumpers.length; i += 1) {
    const th = fixture.thumpers[i];
    if (!th) continue;
    const pulse = 0.5 + 0.5 * Math.sin((p * 3 + th.phase) * Math.PI * 2);
    const strength = th.strength * (0.35 + 0.65 * pulse);
    pushDisturbance(buffer, th.id, th.x, th.z, th.radius, strength, 'thumper');
  }

  const vx = fixture.vehicleStart[0] + (fixture.vehicleEnd[0] - fixture.vehicleStart[0]) * p;
  const vz = fixture.vehicleStart[1] + (fixture.vehicleEnd[1] - fixture.vehicleStart[1]) * p;
  pushDisturbance(
    buffer,
    'sand-lab-vehicle-0',
    vx,
    vz,
    worldConfig.disturbance.vehicleRadius * 1.6,
    worldConfig.disturbance.vehicleStrength,
    'vehicle',
  );

  // Included intentionally so the lab confirms storm produces zero sand displacement.
  pushDisturbance(
    buffer,
    'sand-lab-storm-0',
    fixture.stormCenter[0],
    fixture.stormCenter[1],
    worldConfig.disturbance.stormRadius,
    worldConfig.disturbance.stormStrength,
    'storm',
  );
}
