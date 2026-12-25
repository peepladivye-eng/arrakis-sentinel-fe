/**
 * Pure separable Catmull-Rom bicubic interpolation for 64x64 -> 256x256 terrain grids.
 * Zero Three.js dependency so it can be unit-tested directly.
 */

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampIndex(index: number, size: number): number {
  if (index <= 0) return 0;
  if (index >= size - 1) return size - 1;
  return index;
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

interface AxisSample {
  readonly i0: number;
  readonly i1: number;
  readonly i2: number;
  readonly i3: number;
  readonly t: number;
}

function buildAxisSamples(srcSize: number, dstSize: number): AxisSample[] {
  const samples: AxisSample[] = new Array(dstSize);
  const scale = dstSize > 1 ? (srcSize - 1) / (dstSize - 1) : 0;

  for (let d = 0; d < dstSize; d += 1) {
    const pos = d * scale;
    const base = Math.floor(pos);
    samples[d] = {
      i0: clampIndex(base - 1, srcSize),
      i1: clampIndex(base, srcSize),
      i2: clampIndex(base + 1, srcSize),
      i3: clampIndex(base + 2, srcSize),
      t: pos - base,
    };
  }

  return samples;
}

/**
 * Bicubically upsamples a square row-major Float32Array grid from `srcSize x srcSize`
 * to `dstSize x dstSize`. Output values are clamped to `[0, 1]`.
 */
export function upsampleBicubic(
  src: Float32Array,
  srcSize = 64,
  dstSize = 256,
): Float32Array {
  const expected = srcSize * srcSize;
  if (src.length !== expected) {
    throw new Error(
      `Expected grid of length ${expected} (${srcSize}x${srcSize}), received ${src.length}.`,
    );
  }

  const samples = buildAxisSamples(srcSize, dstSize);
  const horizontal = new Float32Array(srcSize * dstSize);

  // Horizontal pass: srcSize rows x dstSize cols
  for (let y = 0; y < srcSize; y += 1) {
    const srcRowOffset = y * srcSize;
    const dstRowOffset = y * dstSize;
    for (let dx = 0; dx < dstSize; dx += 1) {
      const s = samples[dx];
      if (!s) continue;
      horizontal[dstRowOffset + dx] = catmullRom(
        src[srcRowOffset + s.i0] ?? 0,
        src[srcRowOffset + s.i1] ?? 0,
        src[srcRowOffset + s.i2] ?? 0,
        src[srcRowOffset + s.i3] ?? 0,
        s.t,
      );
    }
  }

  // Vertical pass: dstSize rows x dstSize cols
  const output = new Float32Array(dstSize * dstSize);
  for (let dy = 0; dy < dstSize; dy += 1) {
    const s = samples[dy];
    if (!s) continue;
    const r0 = s.i0 * dstSize;
    const r1 = s.i1 * dstSize;
    const r2 = s.i2 * dstSize;
    const r3 = s.i3 * dstSize;
    const outRow = dy * dstSize;

    for (let dx = 0; dx < dstSize; dx += 1) {
      output[outRow + dx] = clamp01(
        catmullRom(
          horizontal[r0 + dx] ?? 0,
          horizontal[r1 + dx] ?? 0,
          horizontal[r2 + dx] ?? 0,
          horizontal[r3 + dx] ?? 0,
          s.t,
        ),
      );
    }
  }

  return output;
}

/**
 * Packs four upsampled `[0..1]` grids into an interleaved RGBA Uint8Array for WebGL
 * `UnsignedByteType` linear-filtered DataTexture sampling (universal across WebGL2/SwiftShader).
 * R = height, G = dune, B = rock, A = spice.
 */
export function packTerrainDataTexture(
  heights: Float32Array,
  dune: Float32Array,
  rock: Float32Array,
  spice: Float32Array,
): Uint8Array {
  const count = heights.length;
  const rgba = new Uint8Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const offset = i * 4;
    rgba[offset] = Math.round(clamp01(heights[i] ?? 0) * 255);
    rgba[offset + 1] = Math.round(clamp01(dune[i] ?? 0) * 255);
    rgba[offset + 2] = Math.round(clamp01(rock[i] ?? 0) * 255);
    rgba[offset + 3] = Math.round(clamp01(spice[i] ?? 0) * 255);
  }
  return rgba;
}
