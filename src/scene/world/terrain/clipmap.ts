import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { ClipmapTierConfig } from '../../../config/world.config';

export interface ClipmapRingLayout {
  readonly index: number;
  readonly isInnermost: boolean;
  readonly spacing: number;
  readonly halfExtent: number;
  readonly holeHalfExtent: number;
  readonly centerX: number;
  readonly centerZ: number;
  readonly parentSpacing: number;
  readonly parentCenterX: number;
  readonly parentCenterZ: number;
  readonly innerHalfExtent: number;
  readonly innerCenterX: number;
  readonly innerCenterZ: number;
  readonly hasParent: boolean;
  readonly hasInnerClip: boolean;
}

export interface ClipmapMeshStats {
  readonly ringCount: number;
  readonly totalTriangles: number;
  readonly perRingTriangles: readonly number[];
  readonly outerSpan: number;
}

/**
 * Pure clipmap snapping helper so every vertex of ring `index` stays locked to
 * integer multiples of its world-space spacing (prevents swimming/shimmering).
 */
export function snapToGrid(value: number, spacing: number): number {
  if (spacing <= 0) return value;
  return Math.floor(value / spacing + 0.5) * spacing;
}

/**
 * Returns the hole half-index (in local ring grid cells) for hollow rings (`index >= 1`).
 * Shrinks by 1 coarse cell so even at worst-case snap offset (`±0.5 * spacing`) the hole
 * never extends beyond ring `index - 1`'s outer perimeter.
 */
export function computeRingHoleHalfCells(segments: number, ringScale: number): number {
  const halfN = Math.floor(segments / 2);
  const exactInner = Math.floor(halfN / Math.max(1, ringScale));
  return Math.max(0, exactInner - 1);
}

/**
 * Computes world-space layout for a single concentric clipmap ring following `(camX, camZ)`.
 */
export function computeClipmapRingLayout(
  clipmap: ClipmapTierConfig,
  ringIndex: number,
  camX: number,
  camZ: number,
): ClipmapRingLayout {
  const segments = clipmap.segments;
  const halfN = segments / 2;
  const baseSpacing = clipmap.baseSize / segments;
  const spacing = baseSpacing * Math.pow(clipmap.ringScale, ringIndex);
  const halfExtent = halfN * spacing;
  const centerX = snapToGrid(camX, spacing);
  const centerZ = snapToGrid(camZ, spacing);

  const isInnermost = ringIndex === 0;
  const hasParent = ringIndex < clipmap.ringCount - 1;
  const parentSpacing = spacing * clipmap.ringScale;
  const parentCenterX = snapToGrid(camX, parentSpacing);
  const parentCenterZ = snapToGrid(camZ, parentSpacing);

  const hasInnerClip = ringIndex > 0;
  const prevSpacing = spacing / clipmap.ringScale;
  const innerHalfExtent = halfN * prevSpacing;
  const innerCenterX = snapToGrid(camX, prevSpacing);
  const innerCenterZ = snapToGrid(camZ, prevSpacing);

  const holeHalfCells = isInnermost ? 0 : computeRingHoleHalfCells(segments, clipmap.ringScale);

  return {
    index: ringIndex,
    isInnermost,
    spacing,
    halfExtent,
    holeHalfExtent: holeHalfCells * spacing,
    centerX,
    centerZ,
    parentSpacing,
    parentCenterX,
    parentCenterZ,
    innerHalfExtent,
    innerCenterX,
    innerCenterZ,
    hasParent,
    hasInnerClip,
  };
}

/**
 * Computes ring layouts for all `clipmap.ringCount` rings. Zero GPU deps.
 */
export function computeAllClipmapRingLayouts(
  clipmap: ClipmapTierConfig,
  camX: number,
  camZ: number,
): ClipmapRingLayout[] {
  const layouts: ClipmapRingLayout[] = new Array(clipmap.ringCount);
  for (let i = 0; i < clipmap.ringCount; i += 1) {
    layouts[i] = computeClipmapRingLayout(clipmap, i, camX, camZ);
  }
  return layouts;
}

/**
 * Computes pure smoothstep in [0, 1].
 */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

/**
 * Computes geomorph blend factor [0..1] for a vertex at local grid offset `(localX, localZ)`
 * inside a ring with half-extent `halfExtent`.
 */
export function computeGeomorphWeight(
  localX: number,
  localZ: number,
  halfExtent: number,
  geomorphStart: number,
  geomorphEnd: number,
  hasParent: boolean,
): number {
  if (!hasParent || halfExtent <= 0) return 0;
  const chebyshev = Math.max(Math.abs(localX), Math.abs(localZ)) / halfExtent;
  return smoothstep(geomorphStart, geomorphEnd, chebyshev);
}

/**
 * Interpolates a height on the parent grid's triangulated surface matching the
 * `(a, c, b)` / `(b, c, d)` quad diagonal used in `buildClipmapRingGeometry`.
 */
export function sampleParentTriangulatedHeight(
  worldX: number,
  worldZ: number,
  parentCenterX: number,
  parentCenterZ: number,
  parentSpacing: number,
  sampleHeight: (wx: number, wz: number) => number,
): number {
  const pgX = (worldX - parentCenterX) / parentSpacing;
  const pgZ = (worldZ - parentCenterZ) / parentSpacing;
  const iX = Math.floor(pgX);
  const iZ = Math.floor(pgZ);
  const fX = pgX - iX;
  const fZ = pgZ - iZ;

  const x0 = parentCenterX + iX * parentSpacing;
  const x1 = x0 + parentSpacing;
  const z0 = parentCenterZ + iZ * parentSpacing;
  const z1 = z0 + parentSpacing;

  const h00 = sampleHeight(x0, z0);
  const h10 = sampleHeight(x1, z0);
  const h01 = sampleHeight(x0, z1);
  const h11 = sampleHeight(x1, z1);

  if (fX + fZ <= 1.0) {
    return h00 + (h10 - h00) * fX + (h01 - h00) * fZ;
  }
  return h11 + (h01 - h11) * (1.0 - fX) + (h10 - h11) * (1.0 - fZ);
}

interface RingGeometryBuffers {
  positions: number[];
  normals: number[];
  gridCoords: number[];
  morphRadius: number[];
  skirtFlags: number[];
  indices: number[];
}

function pushVertex(
  buf: RingGeometryBuffers,
  gx: number,
  gz: number,
  spacing: number,
  halfN: number,
  isSkirt: boolean,
): number {
  const idx = buf.positions.length / 3;
  const lx = gx * spacing;
  const lz = gz * spacing;
  buf.positions.push(lx, 0, lz);
  buf.normals.push(0, 1, 0);
  buf.gridCoords.push(gx, gz);
  const cheb = Math.max(Math.abs(gx), Math.abs(gz)) / halfN;
  buf.morphRadius.push(cheb);
  buf.skirtFlags.push(isSkirt ? 1 : 0);
  return idx;
}

function addSkirtQuad(
  buf: RingGeometryBuffers,
  gx0: number,
  gz0: number,
  gx1: number,
  gz1: number,
  spacing: number,
  halfN: number,
): void {
  const t0 = pushVertex(buf, gx0, gz0, spacing, halfN, false);
  const t1 = pushVertex(buf, gx1, gz1, spacing, halfN, false);
  const b0 = pushVertex(buf, gx0, gz0, spacing, halfN, true);
  const b1 = pushVertex(buf, gx1, gz1, spacing, halfN, true);
  // Outward-facing vertical wall matching perimeter winding.
  buf.indices.push(t0, b0, t1, t1, b0, b1);
}

/**
 * Builds a single clipmap ring geometry in local space centered at `(0, 0, 0)`.
 * - Ring 0 is a solid `segments × segments` patch with an outer skirt.
 * - Rings `1..N-1` are hollow squares with a 1-cell overlap hole plus outer & inner skirts.
 * Custom attributes:
 * - `aMorphRadius` (float): normalized Chebyshev radius [0..1] for border geomorphing.
 * - `aSkirt` (float): `1.0` for dropped skirt vertices, `0.0` for surface vertices.
 */
export function buildClipmapRingGeometry(
  clipmap: ClipmapTierConfig,
  ringIndex: number,
  isOutermost: boolean,
): BufferGeometry {
  const segments = clipmap.segments;
  const halfN = segments / 2;
  const spacing = (clipmap.baseSize / segments) * Math.pow(clipmap.ringScale, ringIndex);
  const isHollow = ringIndex > 0;
  const holeHalf = isHollow ? computeRingHoleHalfCells(segments, clipmap.ringScale) : -1;

  const buf: RingGeometryBuffers = {
    positions: [],
    normals: [],
    gridCoords: [],
    morphRadius: [],
    skirtFlags: [],
    indices: [],
  };

  const vertsPerSide = segments + 1;
  const gridIndexMap = new Int32Array(vertsPerSide * vertsPerSide).fill(-1);

  const getOrCreateVertex = (ix: number, iz: number): number => {
    const key = iz * vertsPerSide + ix;
    const existing = gridIndexMap[key];
    if (existing !== undefined && existing >= 0) return existing;
    const created = pushVertex(buf, ix - halfN, iz - halfN, spacing, halfN, false);
    gridIndexMap[key] = created;
    return created;
  };

  for (let iz = 0; iz < segments; iz += 1) {
    const gz = iz - halfN;
    for (let ix = 0; ix < segments; ix += 1) {
      const gx = ix - halfN;
      // Skip cells strictly inside the hollow hole (covered by inner ring).
      if (isHollow && gx >= -holeHalf && gx < holeHalf && gz >= -holeHalf && gz < holeHalf) {
        continue;
      }
      const a = getOrCreateVertex(ix, iz);
      const b = getOrCreateVertex(ix + 1, iz);
      const c = getOrCreateVertex(ix, iz + 1);
      const d = getOrCreateVertex(ix + 1, iz + 1);
      // CCW winding facing +Y (shared diagonal b -> c matches sampleParentTriangulatedHeight).
      buf.indices.push(a, c, b, b, c, d);
    }
  }

  // Outer perimeter skirt prevents sub-pixel silhouette cracks against parent ring.
  if (!isOutermost) {
    for (let i = -halfN; i < halfN; i += 1) {
      // North edge (-Z), face outward (-Z)
      addSkirtQuad(buf, i, -halfN, i + 1, -halfN, spacing, halfN);
      // South edge (+Z), face outward (+Z)
      addSkirtQuad(buf, i + 1, halfN, i, halfN, spacing, halfN);
      // West edge (-X), face outward (-X)
      addSkirtQuad(buf, -halfN, i + 1, -halfN, i, spacing, halfN);
      // East edge (+X), face outward (+X)
      addSkirtQuad(buf, halfN, i, halfN, i + 1, spacing, halfN);
    }
  }

  // Inner hole skirt on hollow rings as safety net against grazing gaps.
  if (isHollow && holeHalf > 0) {
    for (let i = -holeHalf; i < holeHalf; i += 1) {
      addSkirtQuad(buf, i + 1, -holeHalf, i, -holeHalf, spacing, halfN);
      addSkirtQuad(buf, i, holeHalf, i + 1, holeHalf, spacing, halfN);
      addSkirtQuad(buf, -holeHalf, i, -holeHalf, i + 1, spacing, halfN);
      addSkirtQuad(buf, holeHalf, i + 1, holeHalf, i, spacing, halfN);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(buf.positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(buf.normals), 3));
  geometry.setAttribute('aGridCoord', new BufferAttribute(new Float32Array(buf.gridCoords), 2));
  geometry.setAttribute('aMorphRadius', new BufferAttribute(new Float32Array(buf.morphRadius), 1));
  geometry.setAttribute('aSkirt', new BufferAttribute(new Float32Array(buf.skirtFlags), 1));
  geometry.setIndex(new BufferAttribute(new Uint32Array(buf.indices), 1));

  // Generous vertical bounds so displaced dunes never get frustum-culled incorrectly.
  const halfExtent = halfN * spacing;
  const minBound = new Vector3(-halfExtent, -24, -halfExtent);
  const maxBound = new Vector3(halfExtent, 40, halfExtent);
  geometry.boundingBox = new Box3(minBound, maxBound);
  geometry.boundingSphere = new Sphere(new Vector3(0, 8, 0), Math.hypot(halfExtent, halfExtent, 32));

  return geometry;
}

/**
 * Pure triangle count calculator for budgets and unit tests.
 */
export function computeClipmapStats(clipmap: ClipmapTierConfig): ClipmapMeshStats {
  const segments = clipmap.segments;
  const halfN = segments / 2;
  const holeHalf = computeRingHoleHalfCells(segments, clipmap.ringScale);
  const perRingTriangles: number[] = [];
  let totalTriangles = 0;

  for (let i = 0; i < clipmap.ringCount; i += 1) {
    const isHollow = i > 0;
    const isOutermost = i === clipmap.ringCount - 1;
    const holeCells = isHollow && holeHalf > 0 ? (holeHalf * 2) * (holeHalf * 2) : 0;
    const surfaceTris = (segments * segments - holeCells) * 2;
    const outerSkirtTris = isOutermost ? 0 : 4 * segments * 2;
    const innerSkirtTris = isHollow && holeHalf > 0 ? 4 * (holeHalf * 2) * 2 : 0;
    const tris = surfaceTris + outerSkirtTris + innerSkirtTris;
    perRingTriangles.push(tris);
    totalTriangles += tris;
  }

  const maxSpacing = (clipmap.baseSize / segments) * Math.pow(clipmap.ringScale, clipmap.ringCount - 1);
  return {
    ringCount: clipmap.ringCount,
    totalTriangles,
    perRingTriangles,
    outerSpan: maxSpacing * segments,
  };
}
