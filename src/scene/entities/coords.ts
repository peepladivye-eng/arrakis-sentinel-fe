import type { HeightSampler, ScalarGrid } from './types';

export const DEFAULT_GRID_SIZE = 64;

/**
 * Convert grid cell coordinates (top-left origin, +x right, +y down)
 * into world XZ coordinates centered around the origin.
 */
export function cellToWorld(
  cellX: number,
  cellY: number,
  gridSize: number = DEFAULT_GRID_SIZE,
  yOffset: number = 0,
  sampleHeight?: HeightSampler,
): [number, number, number] {
  const half = gridSize * 0.5;
  const x = cellX - half;
  const z = cellY - half;
  const y = (sampleHeight ? sampleHeight(cellX, cellY) : 0) + yOffset;
  return [x, y, z];
}

/**
 * Read a normalized [0, 1] scalar from a row-major grid (index = y * size + x).
 * Automatically normalizes Uint8Array (0..255) to [0, 1].
 */
export function sampleGridNormalized(
  grid: ScalarGrid,
  cellX: number,
  cellY: number,
  gridSize: number = DEFAULT_GRID_SIZE,
): number {
  const x = Math.max(0, Math.min(gridSize - 1, Math.floor(cellX)));
  const y = Math.max(0, Math.min(gridSize - 1, Math.floor(cellY)));
  const raw = grid[y * gridSize + x] ?? 0;
  const normalized = grid instanceof Uint8Array ? raw / 255 : raw;
  if (!Number.isFinite(normalized)) return 0;
  if (normalized < 0) return 0;
  if (normalized > 1) return 1;
  return normalized;
}

/**
 * Write any scalar grid into a Uint8Array suitable for a RedFormat UnsignedByteType DataTexture.
 */
export function packGridToUint8(grid: ScalarGrid, target: Uint8Array): Uint8Array {
  const isByte = grid instanceof Uint8Array;
  const count = Math.min(grid.length, target.length);
  for (let i = 0; i < count; i += 1) {
    const raw = grid[i] ?? 0;
    if (isByte) {
      target[i] = raw;
    } else {
      const clamped = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
      target[i] = Math.round(clamped * 255);
    }
  }
  return target;
}
