import type { Snapshot } from '../../api/types';

/**
 * Computes clamped interpolation factor alpha in [0, 1] between two frame timestamps.
 * Returns 1 when timestamps are equal or out of order so consumers snap to the latest frame.
 */
export function computeAlpha(prevAtMs: number, currentAtMs: number, nowMs: number): number {
  const span = currentAtMs - prevAtMs;
  if (!Number.isFinite(span) || span <= 0) return 1;
  const raw = (nowMs - currentAtMs) / span;
  if (!Number.isFinite(raw)) return 1;
  return Math.max(0, Math.min(1, raw));
}

export function lerp(a: number, b: number, alpha: number): number {
  const t = Math.max(0, Math.min(1, alpha));
  return a + (b - a) * t;
}

/**
 * Linearly interpolates a 2D cell coordinate [x, y].
 * Pass `out` inside useFrame to avoid per-frame tuple allocations.
 */
export function lerpPos(
  prev: readonly [number, number],
  curr: readonly [number, number],
  alpha: number,
  out?: [number, number],
): [number, number] {
  const t = Math.max(0, Math.min(1, alpha));
  const x = prev[0] + (curr[0] - prev[0]) * t;
  const y = prev[1] + (curr[1] - prev[1]) * t;
  if (out) {
    out[0] = x;
    out[1] = y;
    return out;
  }
  return [x, y];
}

/**
 * Interpolates a single entity's [x, y] position between prevFrame and currFrame.
 * Returns null if the entity does not exist in currFrame.
 */
export function interpolateEntityPos(
  entityId: string,
  prevFrame: Snapshot | null,
  currFrame: Snapshot | null,
  alpha: number,
  out?: [number, number],
): [number, number] | null {
  if (!currFrame) return null;
  const curr = currFrame.entities.find((entity) => entity.id === entityId);
  if (!curr) return null;

  if (!prevFrame || curr.status === 'lost') {
    if (out) {
      out[0] = curr.pos[0];
      out[1] = curr.pos[1];
      return out;
    }
    return [curr.pos[0], curr.pos[1]];
  }

  const prev = prevFrame.entities.find((entity) => entity.id === entityId);
  if (!prev) {
    if (out) {
      out[0] = curr.pos[0];
      out[1] = curr.pos[1];
      return out;
    }
    return [curr.pos[0], curr.pos[1]];
  }

  return lerpPos(prev.pos, curr.pos, alpha, out);
}

/**
 * Interpolates all entity positions in currFrame against prevFrame in O(N).
 */
export function interpolateAllEntityPositions(
  prevFrame: Snapshot | null,
  currFrame: Snapshot | null,
  alpha: number,
): Map<string, [number, number]> {
  const result = new Map<string, [number, number]>();
  if (!currFrame) return result;

  const prevById = new Map<string, readonly [number, number]>();
  if (prevFrame) {
    for (const entity of prevFrame.entities) {
      prevById.set(entity.id, entity.pos);
    }
  }

  for (const entity of currFrame.entities) {
    const prevPos = prevById.get(entity.id);
    if (!prevPos || entity.status === 'lost') {
      result.set(entity.id, [entity.pos[0], entity.pos[1]]);
    } else {
      result.set(entity.id, lerpPos(prevPos, entity.pos, alpha));
    }
  }

  return result;
}
