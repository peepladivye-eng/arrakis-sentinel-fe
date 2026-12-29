import { BufferAttribute, BufferGeometry, Quaternion, Vector3 } from 'three';
import type { HeightSampler } from './types';

const UP_VEC = new Vector3(0, 1, 0);

/**
 * Subdivides a cell-space polyline so segments never exceed `maxStepCells`,
 * ensuring terrain-draped routes hug dune crests and troughs cleanly.
 */
export function subdivideRoutePoints(
  points: ReadonlyArray<[number, number]>,
  maxStepCells: number = 0.85,
): Array<[number, number]> {
  if (points.length < 2) return points.map((p) => [p[0], p[1]]);
  const safeStep = Number.isFinite(maxStepCells) && maxStepCells > 0.1 ? maxStepCells : 0.85;
  const out: Array<[number, number]> = [];

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dist = Math.hypot(dx, dy);
    const subdivisions = Math.max(1, Math.ceil(dist / safeStep));
    for (let s = 0; s < subdivisions; s += 1) {
      const t = s / subdivisions;
      out.push([a[0] + dx * t, a[1] + dy * t]);
    }
  }

  const last = points[points.length - 1];
  if (last) {
    out.push([last[0], last[1]]);
  }
  return out;
}

/**
 * Estimates the unit upward terrain normal in cell space via central finite differences.
 */
export function estimateTerrainNormal(
  cellX: number,
  cellY: number,
  sampleHeight?: HeightSampler,
  eps: number = 0.5,
): [number, number, number] {
  if (!sampleHeight) return [0, 1, 0];
  const hL = sampleHeight(cellX - eps, cellY);
  const hR = sampleHeight(cellX + eps, cellY);
  const hD = sampleHeight(cellX, cellY - eps);
  const hU = sampleHeight(cellX, cellY + eps);
  const nx = -(hR - hL) / (2 * eps);
  const nz = -(hU - hD) / (2 * eps);
  const ny = 1;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

/**
 * Writes a quaternion that aligns local +Y with the terrain normal at `(cellX, cellY)`.
 * Reuses `target` quaternion and `normalVec` scratch vector to avoid allocations.
 */
export function alignQuaternionToTerrain(
  cellX: number,
  cellY: number,
  sampleHeight: HeightSampler | undefined,
  target: Quaternion,
  normalVec: Vector3,
  maxTiltStrength: number = 1.0,
): Quaternion {
  if (!sampleHeight) {
    target.identity();
    return target;
  }
  const [nx, ny, nz] = estimateTerrainNormal(cellX, cellY, sampleHeight);
  const t = Math.max(0, Math.min(1, maxTiltStrength));
  normalVec.set(nx * t, ny * t + (1 - t), nz * t).normalize();
  target.setFromUnitVectors(UP_VEC, normalVec);
  return target;
}

/**
 * Builds a terrain-draped flat grid `BufferGeometry` covering `[−size/2, +size/2]` in XZ,
 * with every vertex Y displaced to match `sampleHeight(cellX, cellY) + yOffset`.
 */
export function createDrapedGridGeometry(
  gridSize: number,
  segments: number,
  yOffset: number,
  sampleHeight?: HeightSampler,
): BufferGeometry {
  const segs = Math.max(1, Math.floor(segments));
  const vertsPerSide = segs + 1;
  const vertCount = vertsPerSide * vertsPerSide;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint32Array(segs * segs * 6);
  const half = gridSize * 0.5;
  const step = gridSize / segs;

  for (let iz = 0; iz < vertsPerSide; iz += 1) {
    const v = 1 - iz / segs;
    const cellY = iz * step;
    const worldZ = cellY - half;
    const row = iz * vertsPerSide;

    for (let ix = 0; ix < vertsPerSide; ix += 1) {
      const idx = row + ix;
      const u = ix / segs;
      const cellX = ix * step;
      const worldX = cellX - half;
      const worldY = (sampleHeight ? sampleHeight(cellX, cellY) : 0) + yOffset;

      positions[idx * 3] = worldX;
      positions[idx * 3 + 1] = worldY;
      positions[idx * 3 + 2] = worldZ;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  let cursor = 0;
  for (let iz = 0; iz < segs; iz += 1) {
    const row = iz * vertsPerSide;
    const nextRow = (iz + 1) * vertsPerSide;
    for (let ix = 0; ix < segs; ix += 1) {
      const a = row + ix;
      const b = row + ix + 1;
      const c = nextRow + ix;
      const d = nextRow + ix + 1;
      indices[cursor] = a;
      indices[cursor + 1] = c;
      indices[cursor + 2] = b;
      indices[cursor + 3] = b;
      indices[cursor + 4] = c;
      indices[cursor + 5] = d;
      cursor += 6;
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(positions, 3));
  geom.setAttribute('uv', new BufferAttribute(uvs, 2));
  geom.setIndex(new BufferAttribute(indices, 1));
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  return geom;
}
