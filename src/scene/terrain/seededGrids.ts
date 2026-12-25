import { clamp01 } from './bicubic';

export interface SeededTerrainGrids {
  readonly heights: Float32Array;
  readonly dune: Float32Array;
  readonly rock: Float32Array;
  readonly spice: Float32Array;
  readonly size: number;
}

/**
 * Mulberry32 deterministic PRNG — zero Math.random usage (AGENTS.md S4).
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeWhiteNoise(size: number, rng: () => number): Float32Array {
  const out = new Float32Array(size * size);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = rng() * 2 - 1;
  }
  return out;
}

/**
 * Separable Gaussian blur mirroring scipy.ndimage.gaussian_filter with reflect-clamped edges.
 */
function gaussianBlur(grid: Float32Array, size: number, sigma: number): Float32Array {
  if (sigma <= 0.05) return new Float32Array(grid);

  const radius = Math.max(1, Math.min(size - 1, Math.ceil(sigma * 2.5)));
  const kernel = new Float32Array(radius * 2 + 1);
  let sum = 0;
  const twoSigmaSq = 2 * sigma * sigma;

  for (let i = -radius; i <= radius; i += 1) {
    const w = Math.exp(-(i * i) / twoSigmaSq);
    kernel[i + radius] = w;
    sum += w;
  }
  for (let i = 0; i < kernel.length; i += 1) {
    kernel[i] = (kernel[i] ?? 0) / sum;
  }

  const temp = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * size;
    for (let x = 0; x < size; x += 1) {
      let acc = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sx = Math.max(0, Math.min(size - 1, x + k));
        acc += (grid[row + sx] ?? 0) * (kernel[k + radius] ?? 0);
      }
      temp[row + x] = acc;
    }
  }

  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * size;
    for (let x = 0; x < size; x += 1) {
      let acc = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sy = Math.max(0, Math.min(size - 1, y + k));
        acc += (temp[sy * size + x] ?? 0) * (kernel[k + radius] ?? 0);
      }
      out[row + x] = acc;
    }
  }

  return out;
}

function normalizeGrid(grid: Float32Array): Float32Array {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < grid.length; i += 1) {
    const v = grid[i] ?? 0;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const out = new Float32Array(grid.length);
  for (let i = 0; i < grid.length; i += 1) {
    out[i] = clamp01(((grid[i] ?? 0) - min) / span);
  }
  return out;
}

/**
 * Generates deterministic 64x64 procedural fixture grids matching docs/PLAN.md section 6.1:
 * - heights: sum k=0..4 of 0.5^k * Gaussian(white noise, sigma = 16 / 2^k), normalized [0,1]
 * - rock: highest ~18% of elevation cells (soft mask)
 * - dune: 0.5 + 0.5 * sin(0.9 * (x cos t + y sin t) + 3 * w), t = 0.6 rad, zero on rock
 * - spice: smoothed noise blobs on sand only, scaled to [0,1] with veins exceeding 0.6
 */
export function generateSeededTerrainGrids(seed = 2027, size = 64): SeededTerrainGrids {
  const rng = createSeededRng(seed);
  const count = size * size;

  // Elevation fBM
  const rawHeight = new Float32Array(count);
  for (let k = 0; k <= 4; k += 1) {
    const amp = Math.pow(0.5, k);
    const sigma = 16 / Math.pow(2, k);
    const octave = gaussianBlur(makeWhiteNoise(size, rng), size, sigma);
    for (let i = 0; i < count; i += 1) {
      rawHeight[i] = (rawHeight[i] ?? 0) + amp * (octave[i] ?? 0);
    }
  }
  const heights = normalizeGrid(rawHeight);

  // Rock mask: highest ~18% of elevation cells
  const sortedHeights = Array.from(heights).sort((a, b) => a - b);
  const rockThresholdIndex = Math.floor(count * 0.82);
  const rockCutoff = sortedHeights[rockThresholdIndex] ?? 0.72;
  const rockSoft = 0.04;
  const rock = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const h = heights[i] ?? 0;
    const t = clamp01((h - (rockCutoff - rockSoft)) / (rockSoft * 2));
    rock[i] = t * t * (3 - 2 * t);
  }

  // Dune depth: wind-aligned ridges, zero on rock
  const windAngle = 0.6;
  const cosT = Math.cos(windAngle);
  const sinT = Math.sin(windAngle);
  const duneWarp = gaussianBlur(makeWhiteNoise(size, rng), size, 6);
  const dune = new Float32Array(count);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const w = duneWarp[i] ?? 0;
      const wave = 0.5 + 0.5 * Math.sin(0.9 * (x * cosT + y * sinT) + 3.0 * w);
      const sandFactor = 1 - (rock[i] ?? 0);
      dune[i] = clamp01(wave * sandFactor);
    }
  }

  // Spice blobs on sand only, scaled so strong deposits clearly exceed 0.6 threshold
  const rawSpice = gaussianBlur(makeWhiteNoise(size, rng), size, 3.8);
  const spiceDetail = gaussianBlur(makeWhiteNoise(size, rng), size, 1.4);
  const combinedSpice = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    combinedSpice[i] = (rawSpice[i] ?? 0) * 0.82 + (spiceDetail[i] ?? 0) * 0.18;
  }
  const normalizedSpice = normalizeGrid(combinedSpice);
  const spice = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const rockMask = rock[i] ?? 0;
    if (rockMask >= 0.45) {
      spice[i] = 0;
      continue;
    }
    const base = normalizedSpice[i] ?? 0;
    const blob = clamp01((base - 0.46) / 0.42);
    const reshaped = Math.pow(blob, 0.85) * (1 - rockMask * 1.4);
    spice[i] = clamp01(reshaped);
  }

  return { heights, dune, rock, spice, size };
}
