import { runtimeConfig } from '../config/runtime.config.ts';

export const GRID_SIZE: number = runtimeConfig.gridSize;
export const GRID_CELLS: number = GRID_SIZE * GRID_SIZE;

const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

function decodeBase64ToBytes(b64: string, label: string): Uint8Array {
  if (typeof b64 !== 'string' || b64.length === 0) {
    throw new Error(`Invalid ${label}: expected a non-empty base64 string.`);
  }
  if (b64.length % 4 !== 0 || !BASE64_PATTERN.test(b64)) {
    throw new Error(`Invalid ${label}: malformed base64 encoding.`);
  }

  let binary: string;
  try {
    binary = atob(b64);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid ${label}: failed to decode base64 (${detail}).`, { cause: err });
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Computes decoded byte length of a strict base64 string and throws if malformed.
 */
export function getGridByteLength(b64: string, label = 'grid'): number {
  if (typeof b64 !== 'string' || b64.length === 0) {
    throw new Error(`Invalid ${label}: expected a non-empty base64 string.`);
  }
  if (b64.length % 4 !== 0 || !BASE64_PATTERN.test(b64)) {
    throw new Error(`Invalid ${label}: malformed base64 encoding.`);
  }
  let padding = 0;
  if (b64.endsWith('==')) padding = 2;
  else if (b64.endsWith('=')) padding = 1;
  return (b64.length / 4) * 3 - padding;
}

/**
 * Validates that a base64 string encodes an exact size x size uint8 grid.
 */
export function assertValidGridBase64(
  b64: string,
  label = 'grid',
  size: number = GRID_SIZE,
): void {
  const expected = size * size;
  const actual = getGridByteLength(b64, label);
  if (actual !== expected) {
    throw new Error(
      `Invalid ${label} length: expected ${expected} bytes (${size}x${size}), received ${actual} bytes.`,
    );
  }
}

/**
 * Decodes a base64-encoded uint8 grid into a row-major Float32Array (size x size).
 * Dequantization: value = byte / 255, index = y * size + x (docs/CONTRACT.md section 2).
 */
export function decodeGrid(b64: string, size: number = GRID_SIZE): Float32Array {
  const expected = size * size;
  const bytes = decodeBase64ToBytes(b64, 'grid');
  if (bytes.length !== expected) {
    throw new Error(
      `Invalid grid length: expected ${expected} bytes (${size}x${size}), received ${bytes.length} bytes.`,
    );
  }

  const out = new Float32Array(expected);
  for (let i = 0; i < expected; i += 1) {
    out[i] = (bytes[i] ?? 0) / 255;
  }
  return out;
}

/**
 * Encodes a row-major numeric grid into a base64 uint8 string.
 * Quantization: byte = round(clamp(value, 0, 1) * 255), index = y * size + x.
 */
export function encodeGrid(values: ArrayLike<number>, size: number = GRID_SIZE): string {
  const expected = size * size;
  if (values.length !== expected) {
    throw new Error(
      `Invalid grid length: expected ${expected} values (${size}x${size}), received ${values.length} values.`,
    );
  }

  const bytes = new Uint8Array(expected);
  for (let i = 0; i < expected; i += 1) {
    const raw = values[i];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      throw new Error(`Invalid grid value at index ${i}: expected a finite number.`);
    }
    const clamped = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    bytes[i] = Math.round(clamped * 255);
  }

  const chunks: string[] = [];
  const chunkSize = 0x800;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}
