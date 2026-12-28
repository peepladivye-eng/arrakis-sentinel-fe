import { worldConfig, type WorldConfig } from '../../../config/world.config';
import { smoothstep } from './clipmap';
import type { WorldTerrainGrids } from './WorldTerrain';

/**
 * Deterministic CPU + GLSL heightfield shared by clipmap vertex displacement,
 * analytic macro normals, heightfield soft-shadow raymarching, and entity grounding.
 * Zero Three.js dependency so unit tests execute directly in Node/Vitest.
 */

export interface ProceduralMatchStats {
  /** Mean height of the tape play region (world Y units). */
  readonly tapeMean: number;
  /** Vertical amplitude scale matching the tape grid relief. */
  readonly tapeAmp: number;
  /** Mean height of the raw procedural field sampled across the play region. */
  readonly procMean: number;
  /** Amplitude factor multiplying the centered procedural field to match tape relief. */
  readonly procAmpScale: number;
}

export interface HeightfieldSample {
  /** Final world Y height (base + clamped detail + rock outcrop outside region). */
  readonly height: number;
  /** Base elevation without crest ripple micro-detail. */
  readonly baseHeight: number;
  /** Detail term strictly clamped to [-detailAmp, +detailAmp] inside the play region. */
  readonly detailHeight: number;
  /** Smoothstep blend factor [0 = tape interior, 1 = procedural field]. */
  readonly regionBlend: number;
  /** Rock mask [0..1] blending tape rock inside and cellular outcrops outside. */
  readonly rockMask: number;
  /** Dune mask [0..1] (high on wind-sculpted sand, low on rock). */
  readonly duneMask: number;
  /** Spice concentration [0..1] (present inside the play region only). */
  readonly spice: number;
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function clamp(v: number, min: number, max: number): number {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

function fract(x: number): number {
  return x - Math.floor(x);
}

/**
 * Deterministic 2D hash matching the GLSL `wtHash21` function below.
 */
function hash21(px: number, py: number, seed: number): number {
  const qx = px + seed * 17.31;
  const qy = py - seed * 11.73;
  const d = qx * 127.1 + qy * 311.7;
  return fract(Math.sin(d) * 43758.5453123);
}

function hash22(px: number, py: number, seed: number): [number, number] {
  const sx = px + seed * 13.37;
  const sy = py + seed * 7.91;
  const hx = fract(Math.sin(sx * 127.1 + sy * 311.7) * 43758.5453123);
  const hy = fract(Math.sin(sx * 269.5 + sy * 183.3) * 43758.5453123);
  return [hx, hy];
}

function valueNoise(px: number, py: number, seed: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash21(ix, iy, seed);
  const b = hash21(ix + 1, iy, seed);
  const c = hash21(ix, iy + 1, seed);
  const d = hash21(ix + 1, iy + 1, seed);

  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}

/**
 * Domain-warped ridged fBM in [0, 1].
 */
function ridgedFbm(
  px: number,
  py: number,
  octaves: number,
  lacunarity: number,
  gain: number,
  warpFreq: number,
  warpStrength: number,
  seed: number,
): number {
  const wx = valueNoise(px * warpFreq + 3.1, py * warpFreq + 1.7, seed) * 2 - 1;
  const wy = valueNoise(px * warpFreq - 5.3, py * warpFreq + 8.9, seed + 19.0) * 2 - 1;
  let x = px + wx * warpStrength * 26.0;
  let y = py + wy * warpStrength * 26.0;

  let sum = 0;
  let norm = 0;
  let amp = 0.5;
  let freq = 1.0;
  const count = Math.max(1, Math.min(6, Math.round(octaves)));

  for (let i = 0; i < count; i += 1) {
    const n = valueNoise(x * freq, y * freq, seed + i * 7.13);
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    sum += ridge * ridge * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
    // Slight octave rotation to avoid axis-aligned artifacts.
    const nx = x * 0.8 - y * 0.6 + 11.3;
    const ny = x * 0.6 + y * 0.8 - 7.1;
    x = nx;
    y = ny;
  }

  return norm > 0 ? sum / norm : 0;
}

/**
 * Cellular (Worley) noise returning F2 - F1 edge distance inverted into outcrop peaks in [0, 1].
 */
export function cellularOutcropMask(
  worldX: number,
  worldZ: number,
  scale: number,
  threshold: number,
  softness: number,
  seed: number,
): number {
  const sx = worldX / Math.max(1, scale);
  const sz = worldZ / Math.max(1, scale);
  const ix = Math.floor(sx);
  const iz = Math.floor(sz);
  const fx = sx - ix;
  const fz = sz - iz;

  let minDist = 8.0;
  for (let oz = -1; oz <= 1; oz += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const [jx, jz] = hash22(ix + ox, iz + oz, seed + 41.0);
      const dx = ox + jx * 0.85 - fx;
      const dz = oz + jz * 0.85 - fz;
      const d = Math.hypot(dx, dz);
      if (d < minDist) minDist = d;
    }
  }

  // Peak at cell centers with sparse distribution controlled by threshold.
  const core = clamp01(1.0 - minDist * 1.15);
  const modulator = valueNoise(worldX * 0.014, worldZ * 0.014, seed + 73.0);
  const combined = core * (0.65 + 0.55 * modulator);
  return smoothstep(threshold - softness, threshold + softness, combined);
}

/**
 * Asymmetric wind-aligned dune wave in [0, 1]: gentle windward ramp up to crest,
 * steep leeward slip face dropping rapidly down into the trough.
 */
export function asymmetricDuneWave(
  phase01: number,
  crestBias: number,
  windwardPower: number,
  slipFacePower: number,
): number {
  const p = fract(phase01);
  const bias = clamp(crestBias, 0.25, 0.88);
  if (p < bias) {
    const t = p / bias;
    return Math.pow(clamp01(t), windwardPower);
  }
  const t = (1.0 - p) / (1.0 - bias);
  return Math.pow(clamp01(t), slipFacePower);
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Exact separable Catmull-Rom bicubic sampling of a row-major square grid.
 * Input coords are cell-space `[0, size - 1]`. Output is clamped to `[0, 1]`.
 */
export function sampleBicubicGrid(
  grid: Float32Array,
  size: number,
  cellX: number,
  cellY: number,
): number {
  const maxIdx = size - 1;
  const cx = clamp(cellX, 0, maxIdx);
  const cy = clamp(cellY, 0, maxIdx);
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const tx = cx - ix;
  const ty = cy - iy;

  const at = (x: number, y: number): number => {
    const sx = clamp(x, 0, maxIdx);
    const sy = clamp(y, 0, maxIdx);
    return grid[sy * size + sx] ?? 0;
  };

  const rows: [number, number, number, number] = [0, 0, 0, 0];
  for (let r = 0; r < 4; r += 1) {
    const y = iy + r - 1;
    rows[r] = catmullRom(at(ix - 1, y), at(ix, y), at(ix + 1, y), at(ix + 2, y), tx);
  }
  return clamp01(catmullRom(rows[0], rows[1], rows[2], rows[3], ty));
}

function sampleRawProceduralHeight(
  worldX: number,
  worldZ: number,
  cfg: WorldConfig,
  seed: number,
): { raw: number; duneShape: number; ridgeSharp: number; outcrop: number } {
  const { dunes, wind, terrain } = cfg;
  const wx = wind.dir[0];
  const wz = wind.dir[1];
  const px = -wz;
  const pz = wx;

  const along = worldX * wx + worldZ * wz;
  const across = worldX * px + worldZ * pz;

  // Domain warp bends dune ridges organically along windward/crosswind axes.
  const warp =
    (valueNoise(worldX * terrain.ridgeWarpFreq, worldZ * terrain.ridgeWarpFreq, seed + 3.0) * 2 - 1) *
    dunes.domainWarp;
  const warpFine =
    (valueNoise(
      worldX * terrain.ridgeWarpFreq * 2.1 + 7.4,
      worldZ * terrain.ridgeWarpFreq * 2.1 - 4.2,
      seed + 11.0,
    ) *
      2 -
      1) *
    (dunes.domainWarp * 0.35);

  // Primary asymmetric wind-aligned dune ridges stretched across wind.
  const primaryPhase =
    along / Math.max(1, dunes.wavelength) +
    Math.sin(across / Math.max(1, dunes.wavelength * dunes.windAnisotropy)) * 0.28 +
    warp * 0.85;
  const primaryWave = asymmetricDuneWave(
    primaryPhase,
    terrain.asymCrestBias,
    terrain.asymWindwardPower,
    terrain.asymSlipFacePower,
  );

  // Secondary cross-dunes for medium-scale desert relief.
  const secondaryPhase =
    (along * 0.92 + across * 0.39) / Math.max(1, dunes.secondaryWavelength) + warpFine * 0.95;
  const secondaryWave = asymmetricDuneWave(
    secondaryPhase,
    terrain.asymCrestBias,
    terrain.asymWindwardPower,
    terrain.asymSlipFacePower,
  );

  // Domain-warped ridged fBM sharpens dune crests and adds sweeping erg macro-relief.
  const ridged = ridgedFbm(
    along / Math.max(1, dunes.wavelength * 1.4),
    across / Math.max(1, dunes.wavelength * dunes.windAnisotropy * 1.15),
    terrain.ridgeOctaves,
    terrain.ridgeLacunarity,
    terrain.ridgeGain,
    1.1,
    dunes.domainWarp,
    seed,
  );
  const ridgeSharp = Math.pow(clamp01(ridged), dunes.ridgeSharpness);

  // Sparse low rock outcrops from cellular noise.
  const outcrop = cellularOutcropMask(
    worldX,
    worldZ,
    terrain.rockOutcropScale,
    terrain.rockOutcropThreshold,
    terrain.rockOutcropSoftness,
    seed,
  );

  const duneShape = clamp01(primaryWave * 0.62 + ridgeSharp * 0.28 + secondaryWave * 0.1);
  const duneRaw =
    primaryWave * dunes.amplitude * 1.1 +
    secondaryWave * dunes.secondaryAmplitude +
    ridgeSharp * dunes.amplitude * 0.95;
  const raw = duneRaw * (1.0 - outcrop * 0.55) + outcrop * terrain.rockOutcropHeight;

  return { raw, duneShape, ridgeSharp, outcrop };
}

/**
 * Computes play-region elevation mean and relief statistics so the outer procedural dune field
 * blends seamlessly across the border with matched mean and amplitude (zero cliff/seam).
 */
export function computePlayRegionMatchStats(
  grids: WorldTerrainGrids,
  cfg: WorldConfig = worldConfig,
  seed: number = cfg.terrain.defaultSeed,
): ProceduralMatchStats {
  const size = cfg.region.size;
  const half = size * 0.5;
  const hScale = cfg.region.heightScale;
  const dScale = cfg.region.duneReliefScale;

  // Sample border-ring cells of the tape grid so mean & amplitude match right at the seam.
  let tapeSum = 0;
  let tapeSqSum = 0;
  let tapeCount = 0;
  let procSum = 0;
  let procSqSum = 0;
  let procCount = 0;

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const idx = y * size + x;
      const h = (grids.heights[idx] ?? 0) * hScale + (grids.dune[idx] ?? 0) * (1 - (grids.rock[idx] ?? 0)) * dScale;
      tapeSum += h;
      tapeSqSum += h * h;
      tapeCount += 1;

      const wx = x - half;
      const wz = y - half;
      const p = sampleRawProceduralHeight(wx, wz, cfg, seed).raw;
      procSum += p;
      procSqSum += p * p;
      procCount += 1;
    }
  }

  const tapeMean = tapeCount > 0 ? tapeSum / tapeCount : hScale * 0.5;
  const tapeVar = tapeCount > 0 ? Math.max(0.05, tapeSqSum / tapeCount - tapeMean * tapeMean) : 1.0;
  const tapeAmp = Math.sqrt(tapeVar);

  const procMean = procCount > 0 ? procSum / procCount : 1.0;
  const procVar = procCount > 0 ? Math.max(0.05, procSqSum / procCount - procMean * procMean) : 1.0;
  const procStd = Math.sqrt(procVar);

  // Match procedural relief scale smoothly to tape relief while keeping broad dunes readable.
  const procAmpScale = clamp(tapeAmp / procStd, 0.72, 1.38);

  return {
    tapeMean,
    tapeAmp,
    procMean,
    procAmpScale,
  };
}

/**
 * Evaluates the crest ripple micro-detail height term strictly bounded in [-detailAmp, +detailAmp].
 */
export function evaluateCrestRippleDetail(
  worldX: number,
  worldZ: number,
  duneShape: number,
  rockMask: number,
  cfg: WorldConfig = worldConfig,
): number {
  const { wind, terrain, detailAmp } = cfg;
  const along = worldX * wind.dir[0] + worldZ * wind.dir[1];
  const across = -worldX * wind.dir[1] + worldZ * wind.dir[0];
  const crestGate = smoothstep(0.42, 0.86, duneShape) * (1.0 - rockMask);
  const ripple = Math.sin(along * terrain.crestRippleFreq + Math.sin(across * 0.24) * 1.4);
  const boundedAmp = Math.min(Math.max(0, terrain.crestRippleAmp), Math.max(0, detailAmp));
  return clamp(ripple * crestGate * boundedAmp, -detailAmp, detailAmp);
}

/**
 * Evaluates the unified endless desert heightfield at centered world `(worldX, worldZ)`.
 */
export function sampleWorldHeightfield(
  worldX: number,
  worldZ: number,
  grids: WorldTerrainGrids,
  stats: ProceduralMatchStats,
  cfg: WorldConfig = worldConfig,
  seed: number = cfg.terrain.defaultSeed,
): HeightfieldSample {
  const size = cfg.region.size;
  const half = size * 0.5;
  const maxIdx = size - 1;
  const cellX = (worldX + half) / cfg.region.worldUnitsPerCell;
  const cellZ = (worldZ + half) / cfg.region.worldUnitsPerCell;

  // Smoothstep blend band straddling the inside edge of the play region.
  const edgeDist = Math.max(Math.abs(worldX), Math.abs(worldZ));
  const blendInner = Math.max(0, half - cfg.terrain.blendWidth);
  const regionBlend = smoothstep(blendInner, half, edgeDist);

  // Bicubic tape elevation grid inside the play region (clamped beyond edge).
  const clampedX = clamp(cellX, 0, maxIdx);
  const clampedZ = clamp(cellZ, 0, maxIdx);
  const tH = sampleBicubicGrid(grids.heights, size, clampedX, clampedZ);
  const tDune = sampleBicubicGrid(grids.dune, size, clampedX, clampedZ);
  const tRock = sampleBicubicGrid(grids.rock, size, clampedX, clampedZ);
  const tSpice = sampleBicubicGrid(grids.spice, size, clampedX, clampedZ);
  const tapeHeight =
    tH * cfg.region.heightScale + tDune * (1.0 - tRock) * cfg.region.duneReliefScale;

  // Procedural endless field matched in mean and amplitude to the tape region.
  const proc = sampleRawProceduralHeight(worldX, worldZ, cfg, seed);
  const procHeight = stats.tapeMean + (proc.raw - stats.procMean) * stats.procAmpScale;

  const baseHeight = tapeHeight + (procHeight - tapeHeight) * regionBlend;
  const rockMask = tRock + (proc.outcrop - tRock) * regionBlend;
  const duneMask = (tDune * (1.0 - tRock)) + (proc.duneShape * (1.0 - proc.outcrop) - tDune * (1.0 - tRock)) * regionBlend;
  const spice = tSpice * (1.0 - regionBlend) * (1.0 - rockMask);

  const detailHeight = evaluateCrestRippleDetail(worldX, worldZ, duneMask, rockMask, cfg);
  return {
    height: baseHeight + detailHeight,
    baseHeight,
    detailHeight,
    regionBlend,
    rockMask,
    duneMask,
    spice,
  };
}

/**
 * Creates a world-space height sampler `(worldX, worldZ) -> worldY`.
 */
export function createWorldHeightSampler(
  grids: WorldTerrainGrids,
  cfg: WorldConfig = worldConfig,
  seed: number = cfg.terrain.defaultSeed,
): (worldX: number, worldZ: number) => number {
  const stats = computePlayRegionMatchStats(grids, cfg, seed);
  return (worldX: number, worldZ: number): number =>
    sampleWorldHeightfield(worldX, worldZ, grids, stats, cfg, seed).height;
}

/**
 * Creates a cell-space height sampler `(cellX, cellY) -> worldY` compatible with `Entities.tsx`.
 */
export function createCellHeightSampler(
  grids: WorldTerrainGrids,
  cfg: WorldConfig = worldConfig,
  seed: number = cfg.terrain.defaultSeed,
): (cellX: number, cellY: number) => number {
  const half = cfg.region.size * 0.5;
  const cellScale = cfg.region.worldUnitsPerCell;
  const sampleWorld = createWorldHeightSampler(grids, cfg, seed);
  return (cellX: number, cellY: number): number =>
    sampleWorld(cellX * cellScale - half, cellY * cellScale - half);
}

/**
 * Shared GLSL heightfield matching the TypeScript functions above for vertex displacement,
 * analytic macro normals, curvature cavity AO, and heightfield soft self-shadow raymarching.
 */
export const HEIGHTFIELD_GLSL = /* glsl */ `
uniform sampler2D uTapeGrid;
uniform float uRegionSize;
uniform float uWorldUnitsPerCell;
uniform float uHeightScale;
uniform float uDuneReliefScale;
uniform float uBlendWidth;
uniform float uWorldSeed;
uniform vec2 uWindDir;
uniform float uDuneWavelength;
uniform float uDuneAmplitude;
uniform float uWindAnisotropy;
uniform float uDomainWarp;
uniform float uSecondaryWavelength;
uniform float uSecondaryAmplitude;
uniform float uRidgeSharpness;
uniform float uRidgeOctaves;
uniform float uRidgeLacunarity;
uniform float uRidgeGain;
uniform float uRidgeWarpFreq;
uniform float uAsymWindwardPower;
uniform float uAsymSlipFacePower;
uniform float uAsymCrestBias;
uniform float uCrestRippleFreq;
uniform float uCrestRippleAmp;
uniform float uDetailAmp;
uniform float uRockOutcropScale;
uniform float uRockOutcropThreshold;
uniform float uRockOutcropSoftness;
uniform float uRockOutcropHeight;
uniform float uProcMean;
uniform float uProcAmpScale;
uniform float uTapeMean;

float wtHash21( vec2 p, float seed ) {
  vec2 q = p + vec2( seed * 17.31, -seed * 11.73 );
  return fract( sin( dot( q, vec2( 127.1, 311.7 ) ) ) * 43758.5453123 );
}

vec2 wtHash22( vec2 p, float seed ) {
  vec2 s = p + vec2( seed * 13.37, seed * 7.91 );
  return vec2(
    fract( sin( dot( s, vec2( 127.1, 311.7 ) ) ) * 43758.5453123 ),
    fract( sin( dot( s, vec2( 269.5, 183.3 ) ) ) * 43758.5453123 )
  );
}

float wtValueNoise( vec2 p, float seed ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  float a = wtHash21( i, seed );
  float b = wtHash21( i + vec2( 1.0, 0.0 ), seed );
  float c = wtHash21( i + vec2( 0.0, 1.0 ), seed );
  float d = wtHash21( i + vec2( 1.0, 1.0 ), seed );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

float wtRidgedFbm( vec2 p, float seed ) {
  vec2 warp = vec2(
    wtValueNoise( p * uRidgeWarpFreq + vec2( 3.1, 1.7 ), seed ) * 2.0 - 1.0,
    wtValueNoise( p * uRidgeWarpFreq + vec2( -5.3, 8.9 ), seed + 19.0 ) * 2.0 - 1.0
  );
  vec2 q = p + warp * uDomainWarp * 26.0;
  float sum = 0.0;
  float norm = 0.0;
  float amp = 0.5;
  float freq = 1.0;
  for ( int i = 0; i < 6; i ++ ) {
    if ( float( i ) >= uRidgeOctaves ) break;
    float n = wtValueNoise( q * freq, seed + float( i ) * 7.13 );
    float ridge = 1.0 - abs( n * 2.0 - 1.0 );
    sum += ridge * ridge * amp;
    norm += amp;
    amp *= uRidgeGain;
    freq *= uRidgeLacunarity;
    q = vec2( q.x * 0.8 - q.y * 0.6 + 11.3, q.x * 0.6 + q.y * 0.8 - 7.1 );
  }
  return norm > 0.0 ? sum / norm : 0.0;
}

float wtCellularOutcrop( vec2 worldXZ, float seed ) {
  vec2 s = worldXZ / max( 1.0, uRockOutcropScale );
  vec2 ip = floor( s );
  vec2 fp = fract( s );
  float minDist = 8.0;
  for ( int oz = -1; oz <= 1; oz ++ ) {
    for ( int ox = -1; ox <= 1; ox ++ ) {
      vec2 g = vec2( float( ox ), float( oz ) );
      vec2 j = wtHash22( ip + g, seed + 41.0 );
      vec2 d = g + j * 0.85 - fp;
      float dist = length( d );
      if ( dist < minDist ) minDist = dist;
    }
  }
  float core = clamp( 1.0 - minDist * 1.15, 0.0, 1.0 );
  float modN = wtValueNoise( worldXZ * 0.014, seed + 73.0 );
  float combined = core * ( 0.65 + 0.55 * modN );
  return smoothstep( uRockOutcropThreshold - uRockOutcropSoftness, uRockOutcropThreshold + uRockOutcropSoftness, combined );
}

float wtAsymmetricWave( float phase01 ) {
  float p = fract( phase01 );
  float bias = clamp( uAsymCrestBias, 0.25, 0.88 );
  if ( p < bias ) {
    return pow( clamp( p / bias, 0.0, 1.0 ), uAsymWindwardPower );
  }
  return pow( clamp( ( 1.0 - p ) / ( 1.0 - bias ), 0.0, 1.0 ), uAsymSlipFacePower );
}

vec4 wtCatmullRomVec4( vec4 p0, vec4 p1, vec4 p2, vec4 p3, float t ) {
  float t2 = t * t;
  float t3 = t2 * t;
  return 0.5 * (
    2.0 * p1 +
    ( -p0 + p2 ) * t +
    ( 2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3 ) * t2 +
    ( -p0 + 3.0 * p1 - 3.0 * p2 + p3 ) * t3
  );
}

vec4 wtSampleTapeTexel( float x, float y ) {
  float maxIdx = uRegionSize - 1.0;
  vec2 uv = ( clamp( vec2( x, y ), vec2( 0.0 ), vec2( maxIdx ) ) + 0.5 ) / uRegionSize;
  return texture2D( uTapeGrid, uv );
}

vec4 wtSampleTapeBicubic( vec2 cellPos ) {
  float maxIdx = uRegionSize - 1.0;
  vec2 c = clamp( cellPos, vec2( 0.0 ), vec2( maxIdx ) );
  vec2 i = floor( c );
  vec2 f = c - i;
  vec4 r0 = wtCatmullRomVec4(
    wtSampleTapeTexel( i.x - 1.0, i.y - 1.0 ),
    wtSampleTapeTexel( i.x, i.y - 1.0 ),
    wtSampleTapeTexel( i.x + 1.0, i.y - 1.0 ),
    wtSampleTapeTexel( i.x + 2.0, i.y - 1.0 ),
    f.x
  );
  vec4 r1 = wtCatmullRomVec4(
    wtSampleTapeTexel( i.x - 1.0, i.y ),
    wtSampleTapeTexel( i.x, i.y ),
    wtSampleTapeTexel( i.x + 1.0, i.y ),
    wtSampleTapeTexel( i.x + 2.0, i.y ),
    f.x
  );
  vec4 r2 = wtCatmullRomVec4(
    wtSampleTapeTexel( i.x - 1.0, i.y + 1.0 ),
    wtSampleTapeTexel( i.x, i.y + 1.0 ),
    wtSampleTapeTexel( i.x + 1.0, i.y + 1.0 ),
    wtSampleTapeTexel( i.x + 2.0, i.y + 1.0 ),
    f.x
  );
  vec4 r3 = wtCatmullRomVec4(
    wtSampleTapeTexel( i.x - 1.0, i.y + 2.0 ),
    wtSampleTapeTexel( i.x, i.y + 2.0 ),
    wtSampleTapeTexel( i.x + 1.0, i.y + 2.0 ),
    wtSampleTapeTexel( i.x + 2.0, i.y + 2.0 ),
    f.x
  );
  return clamp( wtCatmullRomVec4( r0, r1, r2, r3, f.y ), 0.0, 1.0 );
}

struct WTHeightSample {
  float height;
  float baseHeight;
  float regionBlend;
  float rockMask;
  float duneMask;
  float spice;
};

WTHeightSample wtEvaluateHeight( vec2 worldXZ ) {
  float halfSize = uRegionSize * 0.5;
  vec2 cellPos = ( worldXZ + vec2( halfSize ) ) / max( 0.001, uWorldUnitsPerCell );
  float edgeDist = max( abs( worldXZ.x ), abs( worldXZ.y ) );
  float blendInner = max( 0.0, halfSize - uBlendWidth );
  float regionBlend = smoothstep( blendInner, halfSize, edgeDist );

  vec4 tapeData = vec4( 0.0 );
  float tapeHeight = uTapeMean;
  if ( regionBlend < 0.999 ) {
    tapeData = wtSampleTapeBicubic( cellPos );
    tapeHeight = tapeData.r * uHeightScale + tapeData.g * ( 1.0 - tapeData.b ) * uDuneReliefScale;
  }

  vec2 wDir = normalize( uWindDir );
  vec2 wPerp = vec2( -wDir.y, wDir.x );
  float along = dot( worldXZ, wDir );
  float across = dot( worldXZ, wPerp );

  float warp = ( wtValueNoise( worldXZ * uRidgeWarpFreq, uWorldSeed + 3.0 ) * 2.0 - 1.0 ) * uDomainWarp;
  float warpFine = ( wtValueNoise( worldXZ * uRidgeWarpFreq * 2.1 + vec2( 7.4, -4.2 ), uWorldSeed + 11.0 ) * 2.0 - 1.0 ) * ( uDomainWarp * 0.35 );

  float primaryPhase = along / max( 1.0, uDuneWavelength )
    + sin( across / max( 1.0, uDuneWavelength * uWindAnisotropy ) ) * 0.28
    + warp * 0.85;
  float primaryWave = wtAsymmetricWave( primaryPhase );

  float secondaryPhase = ( along * 0.92 + across * 0.39 ) / max( 1.0, uSecondaryWavelength ) + warpFine * 0.95;
  float secondaryWave = wtAsymmetricWave( secondaryPhase );

  float ridged = wtRidgedFbm(
    vec2(
      along / max( 1.0, uDuneWavelength * 1.4 ),
      across / max( 1.0, uDuneWavelength * uWindAnisotropy * 1.15 )
    ),
    uWorldSeed
  );
  float ridgeSharp = pow( clamp( ridged, 0.0, 1.0 ), uRidgeSharpness );

  float outcrop = 0.0;
  if ( regionBlend > 0.001 ) {
    outcrop = wtCellularOutcrop( worldXZ, uWorldSeed );
  }

  float duneShape = clamp( primaryWave * 0.62 + ridgeSharp * 0.28 + secondaryWave * 0.1, 0.0, 1.0 );
  float duneRaw = primaryWave * uDuneAmplitude * 1.1
    + secondaryWave * uSecondaryAmplitude
    + ridgeSharp * uDuneAmplitude * 0.95;
  float procRaw = duneRaw * ( 1.0 - outcrop * 0.55 ) + outcrop * uRockOutcropHeight;
  float procHeight = uTapeMean + ( procRaw - uProcMean ) * uProcAmpScale;

  WTHeightSample res;
  res.baseHeight = mix( tapeHeight, procHeight, regionBlend );
  res.regionBlend = regionBlend;
  res.rockMask = mix( tapeData.b, outcrop, regionBlend );
  res.duneMask = mix( tapeData.g * ( 1.0 - tapeData.b ), duneShape * ( 1.0 - outcrop ), regionBlend );
  res.spice = tapeData.a * ( 1.0 - regionBlend ) * ( 1.0 - res.rockMask );

  float crestGate = smoothstep( 0.42, 0.86, res.duneMask ) * ( 1.0 - res.rockMask );
  float ripple = sin( along * uCrestRippleFreq + sin( across * 0.24 ) * 1.4 );
  float boundedAmp = min( max( 0.0, uCrestRippleAmp ), max( 0.0, uDetailAmp ) );
  float detail = clamp( ripple * crestGate * boundedAmp, -uDetailAmp, uDetailAmp );
  res.height = res.baseHeight + detail;
  return res;
}

float wtSampleHeightFast( vec2 worldXZ ) {
  return wtEvaluateHeight( worldXZ ).height;
}
`;
