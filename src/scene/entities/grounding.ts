import { entityMaterialConfig, markerLegibilityConfig } from '../../config/entities.config';
import { worldConfig } from '../../config/world.config';
import type { HeightSampler } from './types';

/**
 * Computes the grounded world Y position for an entity or overlay:
 * CPU grid sampler height + bounded detail amplitude + layer/entity offset + status sink.
 * Keeps `detailAmp` bounded by `worldConfig.dunes.amplitude` so entities neither sink
 * into procedural micro-detail crests nor float arbitrarily high.
 */
export function computeGroundedY(
  baseHeight: number,
  yOffset: number = 0,
  detailAmp: number = entityMaterialConfig.grounding.detailAmp,
  statusSink: number = 0,
): number {
  const maxDetail = Math.max(0, worldConfig.dunes.amplitude);
  const boundedDetail = Number.isFinite(detailAmp)
    ? Math.max(0, Math.min(maxDetail, detailAmp))
    : 0;
  const safeBase = Number.isFinite(baseHeight) ? baseHeight : 0;
  const safeOffset = Number.isFinite(yOffset) ? yOffset : 0;
  const safeSink = Number.isFinite(statusSink) ? statusSink : 0;
  return safeBase + boundedDetail + safeOffset + safeSink;
}

/**
 * Convenience wrapper combining a CPU `HeightSampler` lookup with `computeGroundedY`.
 */
export function sampleGroundedY(
  cellX: number,
  cellY: number,
  yOffset: number = 0,
  sampleHeight?: HeightSampler,
  detailAmp: number = entityMaterialConfig.grounding.detailAmp,
  statusSink: number = 0,
): number {
  const base = sampleHeight ? sampleHeight(cellX, cellY) : 0;
  return computeGroundedY(base, yOffset, detailAmp, statusSink);
}

/**
 * Converts a desired minimum screen-space size in pixels into a world-space size
 * at a given camera distance using standard perspective projection.
 */
export function computeMinPixelWorldSize(
  distance: number,
  fovDeg: number = markerLegibilityConfig.defaultFovDeg,
  viewportHeightPx: number = markerLegibilityConfig.defaultViewportHeightPx,
  minPixelSize: number = markerLegibilityConfig.minPixelSize,
): number {
  if (!Number.isFinite(distance) || distance <= 0) return 0;
  if (!Number.isFinite(minPixelSize) || minPixelSize <= 0) return 0;
  const safeViewport = Number.isFinite(viewportHeightPx) && viewportHeightPx > 0
    ? viewportHeightPx
    : markerLegibilityConfig.defaultViewportHeightPx;
  const safeFovDeg = Number.isFinite(fovDeg) && fovDeg > 1 && fovDeg < 179
    ? fovDeg
    : markerLegibilityConfig.defaultFovDeg;
  const halfTan = Math.tan(((safeFovDeg * Math.PI) / 180) * 0.5);
  return (2 * distance * halfTan * minPixelSize) / safeViewport;
}

/**
 * Computes a world-space scale multiplier that guarantees a marker of `naturalDiameter`
 * renders at least `minPixelSize` px tall/wide on screen, capped at `maxScaleMultiplier`.
 */
export function computeClampedMarkerScale(
  naturalDiameter: number,
  distance: number,
  fovDeg: number = markerLegibilityConfig.defaultFovDeg,
  viewportHeightPx: number = markerLegibilityConfig.defaultViewportHeightPx,
  minPixelSize: number = markerLegibilityConfig.minPixelSize,
  maxScaleMultiplier: number = markerLegibilityConfig.maxClampScaleMultiplier,
): number {
  if (!Number.isFinite(naturalDiameter) || naturalDiameter <= 0) return 1;
  const minWorld = computeMinPixelWorldSize(distance, fovDeg, viewportHeightPx, minPixelSize);
  const ratio = minWorld / naturalDiameter;
  const safeMax = Number.isFinite(maxScaleMultiplier) && maxScaleMultiplier >= 1
    ? maxScaleMultiplier
    : markerLegibilityConfig.maxClampScaleMultiplier;
  if (ratio <= 1) return 1;
  return Math.min(safeMax, ratio);
}

/**
 * Smooth distance opacity fade in [0, 1] driven by `worldConfig.markers`.
 * Returns 1 at or below `fadeStartDistance`, 0 at or above `fadeEndDistance`,
 * and a cubic smoothstep curve in between.
 */
export function computeMarkerDistanceFade(
  distance: number,
  fadeStartDistance: number = markerLegibilityConfig.fadeStartDistance,
  fadeEndDistance: number = markerLegibilityConfig.fadeEndDistance,
): number {
  if (!Number.isFinite(distance)) return 1;
  if (fadeEndDistance <= fadeStartDistance) {
    return distance <= fadeStartDistance ? 1 : 0;
  }
  if (distance <= fadeStartDistance) return 1;
  if (distance >= fadeEndDistance) return 0;
  const t = (distance - fadeStartDistance) / (fadeEndDistance - fadeStartDistance);
  return 1 - t * t * (3 - 2 * t);
}

export interface MarkerLodInput {
  x: number;
  z: number;
  /** Numeric severity/priority in [0, 1] used to pick the dominant representative value. */
  priority: number;
  /** Optional category code (e.g. trust tier index: 0=trusted, 1=caution, 2=threat). */
  tierCode?: number;
}

export interface MarkerLodCluster {
  x: number;
  z: number;
  count: number;
  maxPriority: number;
  dominantTierCode: number;
}

export interface MarkerLodResult {
  collapsed: boolean;
  items: MarkerLodCluster[];
}

/**
 * Deterministic spatial-grid LOD clustering:
 * - Below `collapseDistance`: keeps every marker individually (`collapsed: false`).
 * - At or beyond `collapseDistance`: merges markers falling into the same grid cell
 *   into a single centroid dot with summed `count` and worst-case `tierCode` / `maxPriority`.
 */
export function clusterMarkersForLod(
  markers: readonly MarkerLodInput[],
  cameraDistance: number,
  collapseDistance: number,
  cellSize: number = markerLegibilityConfig.lod.clusterCellSize,
): MarkerLodResult {
  if (markers.length === 0) {
    return { collapsed: cameraDistance >= collapseDistance, items: [] };
  }

  if (!Number.isFinite(cameraDistance) || cameraDistance < collapseDistance) {
    return {
      collapsed: false,
      items: markers.map((m) => ({
        x: m.x,
        z: m.z,
        count: 1,
        maxPriority: m.priority,
        dominantTierCode: m.tierCode ?? 0,
      })),
    };
  }

  const safeCell = Number.isFinite(cellSize) && cellSize > 0.1 ? cellSize : 10;
  const buckets = new Map<
    string,
    { sumX: number; sumZ: number; count: number; maxPriority: number; maxTierCode: number }
  >();

  for (let i = 0; i < markers.length; i += 1) {
    const m = markers[i];
    if (!m) continue;
    const gx = Math.floor(m.x / safeCell);
    const gz = Math.floor(m.z / safeCell);
    const key = `${gx}:${gz}`;
    const existing = buckets.get(key);
    const tier = m.tierCode ?? 0;
    if (existing) {
      existing.sumX += m.x;
      existing.sumZ += m.z;
      existing.count += 1;
      if (m.priority > existing.maxPriority) existing.maxPriority = m.priority;
      if (tier > existing.maxTierCode) existing.maxTierCode = tier;
    } else {
      buckets.set(key, {
        sumX: m.x,
        sumZ: m.z,
        count: 1,
        maxPriority: m.priority,
        maxTierCode: tier,
      });
    }
  }

  const items: MarkerLodCluster[] = [];
  const sortedKeys = Array.from(buckets.keys()).sort();
  for (const key of sortedKeys) {
    const b = buckets.get(key);
    if (!b) continue;
    items.push({
      x: b.sumX / b.count,
      z: b.sumZ / b.count,
      count: b.count,
      maxPriority: b.maxPriority,
      dominantTierCode: b.maxTierCode,
    });
  }

  return { collapsed: true, items };
}

/**
 * Computes single shadow-map cascade bounds centered over the play region from `worldConfig.shadowCascade`.
 */
export function getShadowCascadeSettings() {
  return {
    ...worldConfig.shadowCascade,
    sunPosition: [
      worldConfig.sun.dir[0] * worldConfig.sun.distance * 0.55,
      worldConfig.sun.dir[1] * worldConfig.sun.distance * 0.55,
      worldConfig.sun.dir[2] * worldConfig.sun.distance * 0.55,
    ] as const,
  };
}
