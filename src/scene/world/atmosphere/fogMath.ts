import { Color } from 'three';
import { worldConfig } from '../../../config/world.config';
import { getFogTokenColor, getSkyTokenColor } from '../sky/colorSpace';

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Computes effective atmospheric fog density from weather `density01` and `visibilityM`.
 * Strictly monotonic in `density01`, antitone in `visibilityM`, and bounded in
 * `[clearMinDensity, stormMaxDensity]`.
 */
export function densityFromWeather(density01: number, visibilityM: number): number {
  const { clearVisibilityM, stormMinVisibilityM } = worldConfig.weather;
  const { clearMinDensity, stormMaxDensity, densityCurvePower } = worldConfig.fog;

  const span = Math.max(1, clearVisibilityM - stormMinVisibilityM);
  const clampedVis = Number.isFinite(visibilityM) ? visibilityM : clearVisibilityM;
  const visT = 1 - clamp01((clampedVis - stormMinVisibilityM) / span);
  const dT = clamp01(density01);

  const combined = Math.max(dT, visT);
  const shaped = Math.pow(combined, densityCurvePower);
  return clearMinDensity + (stormMaxDensity - clearMinDensity) * shaped;
}

/**
 * Computes the height-exponential + distance atmospheric fog factor in `[0, maxDistanceFactor]`.
 * Mirrors the GLSL calculation in `applyWorldFog.ts`.
 */
export function computeHeightExpFogFactor(
  distance: number,
  worldY: number,
  cameraY: number,
  density: number,
  stormMultiplier = 1,
): number {
  const { heightBase, heightFalloff, heightScale, maxDistanceFactor } = worldConfig.fog;
  const d = Math.max(0, Number.isFinite(distance) ? distance : 0);
  const effDensity = Math.max(0, density * Math.max(0, stormMultiplier));

  const avgY = 0.5 * (worldY + cameraY) - heightBase;
  const heightAtten = Math.exp(-Math.max(0, avgY) * heightFalloff * heightScale);
  const opticalDepth = effDensity * d * (0.35 + 0.65 * heightAtten);
  const factor = 1 - Math.exp(-opticalDepth * opticalDepth * 1.4 - opticalDepth * 0.85);
  return Math.max(0, Math.min(maxDistanceFactor, factor));
}

/**
 * Henyey-Greenstein Mie forward-scattering phase lobe used for sun in-scatter.
 * Peaks strictly when `viewDir` points directly toward `sunDir`.
 */
export function computeMieInScatter(
  viewDir: readonly [number, number, number],
  sunDir: readonly [number, number, number],
  g: number = worldConfig.fog.inScatterG,
  strength: number = worldConfig.fog.inScatterStrength,
): number {
  const vl = Math.hypot(viewDir[0], viewDir[1], viewDir[2]) || 1;
  const sl = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
  const cosTheta =
    (viewDir[0] * sunDir[0] + viewDir[1] * sunDir[1] + viewDir[2] * sunDir[2]) / (vl * sl);

  const clampedG = Math.max(-0.95, Math.min(0.95, g));
  const g2 = clampedG * clampedG;
  const denom = Math.max(0.001, 1 + g2 - 2 * clampedG * cosTheta);
  const hg = (1 - g2) / (4 * Math.PI * Math.pow(denom, 1.5));
  return Math.max(0, Math.min(1.5, hg * strength * 0.42));
}

/**
 * Bilinearly samples the centered 64x64 storm field at world `(worldX, worldZ)` and
 * maps it to a density multiplier `>= 1.0`. Returns `1.0` when outside the active region
 * or when `stormField` is null.
 */
export function sampleStormFieldDensityMultiplier(
  stormField: Float32Array | null,
  size: number,
  worldX: number,
  worldZ: number,
  multiplier: number = worldConfig.fog.stormFieldMultiplier,
): number {
  if (!stormField || stormField.length < size * size || size < 2) return 1;

  const half = size * 0.5;
  const u = (worldX + half) / size;
  const v = (worldZ + half) / size;
  if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return 1;

  // Smooth fade near the border of the tracked weather grid so it blends into endless dunes.
  const edgeX = Math.min(u, 1 - u);
  const edgeZ = Math.min(v, 1 - v);
  const edgeFade = clamp01(Math.min(edgeX, edgeZ) / 0.12);

  const fx = u * (size - 1);
  const fz = v * (size - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(size - 1, x0 + 1);
  const z1 = Math.min(size - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;

  const v00 = stormField[z0 * size + x0] ?? 0;
  const v10 = stormField[z0 * size + x1] ?? 0;
  const v01 = stormField[z1 * size + x0] ?? 0;
  const v11 = stormField[z1 * size + x1] ?? 0;

  const top = v00 * (1 - tx) + v10 * tx;
  const bot = v01 * (1 - tx) + v11 * tx;
  const sample = clamp01(top * (1 - tz) + bot * tz) * edgeFade;
  return 1 + sample * Math.max(0, multiplier);
}

/**
 * Packs a 64x64 Float32 storm field `[0, 1]` into a pre-allocated Uint8Array (`RedFormat`).
 */
export function packStormFieldTextureData(
  stormField: Float32Array | null,
  target: Uint8Array,
): void {
  if (!stormField) {
    target.fill(0);
    return;
  }
  const len = Math.min(stormField.length, target.length);
  for (let i = 0; i < len; i += 1) {
    target[i] = Math.round(clamp01(stormField[i] ?? 0) * 255);
  }
  if (len < target.length) {
    target.fill(0, len);
  }
}

const _tmpSkyHorizon = new Color();
const _tmpFogHorizon = new Color();
const _tmpFogStorm = new Color();

/**
 * Computes the linear horizon haze color matching `SkyDome`'s horizon band identically.
 */
export function computeHorizonFogColor(density01: number, target: Color = new Color()): Color {
  const sky = worldConfig.sky;
  const fog = worldConfig.fog;
  getSkyTokenColor(sky.horizonToken, _tmpSkyHorizon);
  getFogTokenColor(fog.horizonToken, _tmpFogHorizon);
  getFogTokenColor(fog.stormToken, _tmpFogStorm);

  const stormT = clamp01((density01 - worldConfig.weather.baseDensity) / 0.92);
  target.copy(_tmpSkyHorizon).lerp(_tmpFogHorizon, fog.skyMatchHorizonBlend);
  target.lerp(_tmpFogStorm, stormT * sky.stormHazeDesat);
  return target;
}

/**
 * Computes deterministic storm-wall placement segments along the active edge of a
 * 64x64 storm field. Returns an empty array when the field peak is below `activeThreshold`.
 */
export interface StormWallSegment {
  readonly x: number;
  readonly z: number;
  readonly yawRad: number;
  readonly intensity: number;
  readonly layerIndex: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

export function extractStormWallSegments(
  stormField: Float32Array | null,
  size: number,
  windDir: readonly [number, number],
): StormWallSegment[] {
  if (!stormField || stormField.length < size * size || size < 4) return [];

  const { activeThreshold, wallCount, layerCount } = worldConfig.dust;
  let peak = 0;
  let sumW = 0;
  let sumX = 0;
  let sumZ = 0;
  const half = size * 0.5;

  for (let z = 0; z < size; z += 1) {
    for (let x = 0; x < size; x += 1) {
      const v = clamp01(stormField[z * size + x] ?? 0);
      if (v > peak) peak = v;
      if (v >= activeThreshold) {
        sumW += v;
        sumX += (x - half) * v;
        sumZ += (z - half) * v;
      }
    }
  }

  if (peak < activeThreshold || sumW <= 1e-4) return [];

  const cx = sumX / sumW;
  const cz = sumZ / sumW;

  // Estimate weighted radius of the storm front to place walls along the outer edge.
  let radiusAccum = 0;
  for (let z = 0; z < size; z += 1) {
    for (let x = 0; x < size; x += 1) {
      const v = clamp01(stormField[z * size + x] ?? 0);
      if (v >= activeThreshold) {
        const dx = x - half - cx;
        const dz = z - half - cz;
        radiusAccum += Math.hypot(dx, dz) * v;
      }
    }
  }
  const frontRadius = Math.max(8, (radiusAccum / sumW) * 1.15);

  const wl = Math.hypot(windDir[0], windDir[1]) || 1;
  const wx = windDir[0] / wl;
  const wz = windDir[1] / wl;
  const baseAngle = Math.atan2(wz, wx);

  const segments: StormWallSegment[] = [];
  for (let w = 0; w < wallCount; w += 1) {
    // Fan sheets across the leading/flanking arc of the storm front.
    const arcFrac = wallCount > 1 ? w / (wallCount - 1) - 0.5 : 0;
    const angle = baseAngle + arcFrac * Math.PI * 1.05;
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    const yawRad = Math.atan2(nx, nz);

    for (let l = 0; l < layerCount; l += 1) {
      const layerFrac = layerCount > 1 ? l / (layerCount - 1) : 0;
      const dist = frontRadius + (layerFrac - 0.4) * 9.5;
      segments.push({
        x: cx + nx * dist,
        z: cz + nz * dist,
        yawRad,
        intensity: peak * (0.7 + 0.3 * (1 - Math.abs(arcFrac))),
        layerIndex: l,
        scaleX: 0.85 + layerFrac * 0.45,
        scaleY: 0.78 + layerFrac * 0.4,
      });
    }
  }

  return segments;
}
