import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  entityMaterialConfig,
  entityScaleConfig,
  entitySpecs,
  fallbackEntitySpec,
  markerLegibilityConfig,
  metersToRenderScale,
  metersToWorldUnits,
} from '../config/entities.config';
import { worldConfig } from '../config/world.config';
import {
  clusterMarkersForLod,
  computeClampedMarkerScale,
  computeGroundedY,
  computeMarkerDistanceFade,
  computeMinPixelWorldSize,
  getShadowCascadeSettings,
  sampleGroundedY,
} from '../scene/entities/grounding';
import {
  createDrapedGridGeometry,
  estimateTerrainNormal,
  subdivideRoutePoints,
} from '../scene/entities/terrainDrape';

const rootDir = path.resolve(__dirname, '..', '..');
const w4OwnedPaths = [
  path.join(rootDir, 'src', 'scene', 'entities'),
  path.join(rootDir, 'src', 'scene', 'overlays'),
  path.join(rootDir, 'src', 'config', 'entities.config.ts'),
];

const HEX_COLOR_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const FUNC_COLOR_RE = /\b(?:rgba?|hsla?)\s*\(/gi;

function collectSourceFiles(targetPath: string): string[] {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return [targetPath];
  const results: string[] = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('W4 scale & PBR material config', () => {
  it('derives entity scales from worldConfig.region.unitMeters with realistic proportions', () => {
    expect(entityScaleConfig.unitMeters).toBe(worldConfig.region.unitMeters);
    expect(metersToWorldUnits(1000)).toBeCloseTo(1, 6);
    expect(metersToWorldUnits(12)).toBeCloseTo(12 / worldConfig.region.unitMeters, 6);
    expect(metersToWorldUnits(-5)).toBe(0);

    const harvester = entitySpecs.harvester;
    expect(harvester).toBeDefined();
    expect(harvester?.physicalMeters.widthM).toBeCloseTo(12, 2);
    expect(harvester?.scale[0]).toBeCloseTo(
      metersToRenderScale(harvester?.physicalMeters.widthM ?? 0),
      5,
    );

    const outpost = entitySpecs.outpost;
    const refinery = entitySpecs.refinery;
    const carrier = entitySpecs.carrier;
    const sensor = entitySpecs.sensor;
    expect(outpost && harvester && outpost.physicalMeters.widthM > harvester.physicalMeters.widthM).toBe(true);
    expect(refinery && harvester && refinery.physicalMeters.heightM > harvester.physicalMeters.heightM).toBe(true);
    expect(carrier && harvester && carrier.physicalMeters.widthM <= harvester.physicalMeters.widthM).toBe(true);
    expect(sensor && outpost && sensor.physicalMeters.widthM < outpost.physicalMeters.widthM).toBe(true);

    // Every entity must remain a small fraction of the 64-unit desert region.
    for (const spec of [...Object.values(entitySpecs), fallbackEntitySpec]) {
      expect(spec.scale[0]).toBeLessThan(worldConfig.region.size * 0.03);
      expect(spec.scale[1]).toBeLessThan(worldConfig.region.size * 0.03);
      expect(spec.scale[2]).toBeLessThan(worldConfig.region.size * 0.03);
    }
  });

  it('uses matte/metallic PBR values with zero hull emissive (emissive confined to status lights)', () => {
    for (const spec of [...Object.values(entitySpecs), fallbackEntitySpec]) {
      expect(spec.emissiveIntensity).toBe(0);
      expect(spec.roughness).toBeGreaterThanOrEqual(0.3);
      expect(spec.roughness).toBeLessThanOrEqual(1);
      expect(spec.metalness).toBeGreaterThanOrEqual(0);
      expect(spec.metalness).toBeLessThanOrEqual(1);
      expect(spec.beaconLocalY).toBeGreaterThan(0);
    }
    expect(entityMaterialConfig.statusLight.emissiveIntensity).toBeGreaterThan(0);
  });

  it('exposes single shadow-map cascade settings from worldConfig', () => {
    const cascade = getShadowCascadeSettings();
    expect(cascade.enabled).toBe(true);
    expect(cascade.mapSize).toBeGreaterThanOrEqual(512);
    expect(cascade.regionHalfExtent).toBeGreaterThanOrEqual(worldConfig.region.size * 0.5);
    expect(cascade.far).toBeGreaterThan(cascade.near);
  });
});

describe('W4 grounding tolerance & terrain draping', () => {
  it('grounds entities to sampler height plus bounded detailAmp within tolerance', () => {
    const sampler = (cx: number, cy: number) => cx * 0.05 + cy * 0.02;
    const base = sampler(20, 30);
    const expectedDetail = Math.min(worldConfig.detailAmp, worldConfig.dunes.amplitude);

    const grounded = sampleGroundedY(20, 30, 0, sampler);
    expect(grounded).toBeCloseTo(base + expectedDetail, 6);
    expect(Math.abs(grounded - (base + expectedDetail))).toBeLessThanOrEqual(1e-5);

    // Oversized detailAmp must be clamped to dunes.amplitude.
    const clampedHigh = computeGroundedY(base, 0, worldConfig.dunes.amplitude + 5.0);
    expect(clampedHigh).toBeCloseTo(base + worldConfig.dunes.amplitude, 6);

    // Negative / NaN detailAmp clamps to 0.
    expect(computeGroundedY(base, 0, -1)).toBeCloseTo(base, 6);
    expect(computeGroundedY(base, 0, Number.NaN)).toBeCloseTo(base, 6);
  });

  it('subdivides long routes and drapes overlay grids onto the terrain heightfield', () => {
    const subdivided = subdivideRoutePoints(
      [
        [0, 0],
        [10, 0],
      ],
      1.0,
    );
    expect(subdivided.length).toBe(11);
    expect(subdivided[0]).toEqual([0, 0]);
    expect(subdivided[subdivided.length - 1]).toEqual([10, 0]);

    const slope = (cx: number, cy: number) => cx * 0.1 + cy * 0.05;
    const [nx, ny, nz] = estimateTerrainNormal(10, 10, slope);
    expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 5);
    expect(ny).toBeGreaterThan(0.9);
    expect(nx).toBeLessThan(0);
    expect(nz).toBeLessThan(0);

    const draped = createDrapedGridGeometry(16, 4, 0.05, slope);
    const pos = draped.getAttribute('position');
    expect(pos.count).toBe(25);
    // Corner at cell (0,0) -> world (-8, 0.05, -8)
    expect(pos.getY(0)).toBeCloseTo(0.05, 5);
    // Corner at cell (16,16) -> slope(16,16) + 0.05 = 2.45
    expect(pos.getY(24)).toBeCloseTo(slope(16, 16) + 0.05, 5);
    draped.dispose();
  });
});

describe('W4 min-pixel clamp maths & distance fade', () => {
  it('computes perspective min-pixel world size and caps clamp multiplier cleanly', () => {
    const nearWorld = computeMinPixelWorldSize(10, 38, 720, 6);
    const farWorld = computeMinPixelWorldSize(300, 38, 720, 6);
    expect(farWorld).toBeCloseTo(nearWorld * 30, 5);

    // Close camera: natural marker size already exceeds min pixels -> scale stays 1.
    expect(computeClampedMarkerScale(2.1, 20, 38, 720, 6, 6)).toBe(1);

    // Far camera: scale increases to maintain legibility, capped at maxScaleMultiplier.
    const midScale = computeClampedMarkerScale(1.0, 200, 38, 720, 6, 6);
    expect(midScale).toBeGreaterThan(1);
    expect(midScale).toBeLessThanOrEqual(6);

    const cappedScale = computeClampedMarkerScale(0.5, 2000, 38, 720, 6, 6);
    expect(cappedScale).toBe(6);

    expect(computeMinPixelWorldSize(0)).toBe(0);
    expect(computeClampedMarkerScale(0, 100)).toBe(1);
  });

  it('fades smoothly from 1 to 0 across worldConfig.markers fade distances', () => {
    const { fadeStartDistance, fadeEndDistance } = worldConfig.markers;
    expect(computeMarkerDistanceFade(fadeStartDistance - 10)).toBe(1);
    expect(computeMarkerDistanceFade(fadeStartDistance)).toBe(1);
    const mid = computeMarkerDistanceFade((fadeStartDistance + fadeEndDistance) * 0.5);
    expect(mid).toBeCloseTo(0.5, 4);
    expect(computeMarkerDistanceFade(fadeEndDistance)).toBe(0);
    expect(computeMarkerDistanceFade(fadeEndDistance + 100)).toBe(0);
  });
});

describe('W4 marker LOD thresholds & clustering', () => {
  const sampleMarkers = [
    { x: 1, z: 1, priority: 0.2, tierCode: 0 },
    { x: 2, z: 2, priority: 0.8, tierCode: 2 },
    { x: 3, z: 1, priority: 0.5, tierCode: 1 },
    { x: 24, z: 25, priority: 0.4, tierCode: 1 },
    { x: 25, z: 24, priority: 0.9, tierCode: 2 },
  ];

  it('keeps individual markers below collapse distance and clusters beyond it', () => {
    const threshold = markerLegibilityConfig.lod.trustCollapseDistance;

    const close = clusterMarkersForLod(sampleMarkers, threshold - 1, threshold, 10);
    expect(close.collapsed).toBe(false);
    expect(close.items).toHaveLength(sampleMarkers.length);

    const far = clusterMarkersForLod(sampleMarkers, threshold, threshold, 10);
    expect(far.collapsed).toBe(true);
    expect(far.items.length).toBeLessThan(sampleMarkers.length);
    expect(far.items).toHaveLength(2);

    const totalCount = far.items.reduce((sum, item) => sum + item.count, 0);
    expect(totalCount).toBe(sampleMarkers.length);

    // Worst-case priority and tierCode win inside each cluster.
    expect(far.items[0]?.maxPriority).toBeCloseTo(0.8, 5);
    expect(far.items[0]?.dominantTierCode).toBe(2);
    expect(far.items[1]?.maxPriority).toBeCloseTo(0.9, 5);
    expect(far.items[1]?.dominantTierCode).toBe(2);
  });

  it('collapses hotspot markers at hotspotCollapseDistance and is deterministic', () => {
    const threshold = markerLegibilityConfig.lod.hotspotCollapseDistance;
    const a = clusterMarkersForLod(sampleMarkers, threshold + 20, threshold, 10);
    const b = clusterMarkersForLod(sampleMarkers, threshold + 20, threshold, 10);
    expect(a).toEqual(b);
    expect(a.collapsed).toBe(true);
  });
});

describe('W4 no-color-literal scan (lane-owned files)', () => {
  it('contains zero hex or rgb/hsl literals and wires rim/fog helpers', () => {
    const files = w4OwnedPaths.flatMap(collectSourceFiles);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const rel = path.relative(rootDir, file);
      const content = fs.readFileSync(file, 'utf8');
      if (HEX_COLOR_RE.test(content)) violations.push(`${rel}: hex literal`);
      HEX_COLOR_RE.lastIndex = 0;
      if (FUNC_COLOR_RE.test(content)) violations.push(`${rel}: functional color literal`);
      FUNC_COLOR_RE.lastIndex = 0;
    }
    expect(violations).toEqual([]);

    const entitiesSrc = fs.readFileSync(
      path.join(rootDir, 'src', 'scene', 'entities', 'Entities.tsx'),
      'utf8',
    );
    expect(entitiesSrc).toContain('applyRimFresnel(');
    expect(entitiesSrc).toContain('applyWorldFog(');
  });
});
