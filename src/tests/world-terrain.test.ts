import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { qualityTierOrder } from '../config/quality.config';
import { worldConfig } from '../config/world.config';
import { generateSeededTerrainGrids } from '../scene/terrain/seededGrids';
import { shouldRenderLegacyTerrain } from '../scene/world/legacy';
import {
  buildClipmapRingGeometry,
  computeAllClipmapRingLayouts,
  computeClipmapStats,
  computeGeomorphWeight,
  computeRingHoleHalfCells,
  sampleParentTriangulatedHeight,
  snapToGrid,
} from '../scene/world/terrain/clipmap';
import {
  asymmetricDuneWave,
  computePlayRegionMatchStats,
  createCellHeightSampler,
  createWorldHeightSampler,
  evaluateCrestRippleDetail,
  sampleBicubicGrid,
  sampleWorldHeightfield,
} from '../scene/world/terrain/heightfield';
import { WORLD_TERRAIN_IS_STUB } from '../scene/world/terrain/WorldTerrain';

const SEED = 2027;
const LEGACY_TOTAL_TRIANGLES_APPROX = 260_000;

describe('world terrain heightfield determinism & seam continuity', () => {
  const grids = generateSeededTerrainGrids(SEED, worldConfig.region.size);
  const stats = computePlayRegionMatchStats(grids, worldConfig, SEED);

  it('evaluates deterministically for identical coordinates and seed', () => {
    const sampleA = createWorldHeightSampler(grids, worldConfig, SEED);
    const sampleB = createWorldHeightSampler(grids, worldConfig, SEED);
    const sampleOther = createWorldHeightSampler(grids, worldConfig, SEED + 7);

    const coords: Array<[number, number]> = [
      [0, 0],
      [-18.4, 12.7],
      [31.5, -24.2],
      [140.3, -210.8],
      [-450.0, 312.6],
    ];

    for (const [x, z] of coords) {
      expect(sampleA(x, z)).toBe(sampleB(x, z));
      expect(Number.isFinite(sampleA(x, z))).toBe(true);
    }

    // Different seed changes the procedural outer desert field.
    expect(sampleA(140.3, -210.8)).not.toBe(sampleOther(140.3, -210.8));
  });

  it('shapes asymmetric wind-aligned dunes (gentle windward, steeper slip face)', () => {
    const bias = worldConfig.terrain.asymCrestBias;
    const wp = worldConfig.terrain.asymWindwardPower;
    const sp = worldConfig.terrain.asymSlipFacePower;

    const crest = asymmetricDuneWave(bias, bias, wp, sp);
    const windwardSlope =
      (asymmetricDuneWave(bias * 0.55, bias, wp, sp) -
        asymmetricDuneWave(bias * 0.45, bias, wp, sp)) /
      (bias * 0.1);
    const slipSlope =
      Math.abs(
        asymmetricDuneWave(bias + (1 - bias) * 0.25, bias, wp, sp) -
          asymmetricDuneWave(bias + (1 - bias) * 0.15, bias, wp, sp),
      ) /
      ((1 - bias) * 0.1);

    expect(crest).toBeCloseTo(1, 3);
    expect(slipSlope).toBeGreaterThan(windwardSlope);
  });

  it('blends seamlessly across the play-region edge with no cliff or discontinuity', () => {
    const half = worldConfig.region.size * 0.5;
    const blendInner = half - worldConfig.terrain.blendWidth;
    let maxStepAcrossBorder = 0;

    for (let along = -half + 2; along <= half - 2; along += 4) {
      let prevH = sampleWorldHeightfield(half - 4, along, grids, stats, worldConfig, SEED).height;
      for (let d = -3.75; d <= 4.0; d += 0.25) {
        const s = sampleWorldHeightfield(half + d, along, grids, stats, worldConfig, SEED);
        const step = Math.abs(s.height - prevH);
        if (step > maxStepAcrossBorder) maxStepAcrossBorder = step;
        prevH = s.height;
      }

      // Check blend factor reaches 0 strictly inside blendInner and 1 at/beyond half
      // when the companion axis is also well inside (Chebyshev distance check).
      const safeAlong = Math.min(Math.abs(along), blendInner - 2) * Math.sign(along || 1);
      const inside = sampleWorldHeightfield(blendInner - 1, safeAlong, grids, stats, worldConfig, SEED);
      const outside = sampleWorldHeightfield(half + 1, 0, grids, stats, worldConfig, SEED);
      expect(inside.regionBlend).toBe(0);
      expect(outside.regionBlend).toBe(1);
    }

    // Smooth continuous transition: per 0.25-unit step stays well below cliff thresholds.
    expect(maxStepAcrossBorder).toBeLessThan(0.75);
  });

  it('strictly bounds shader detail height within [-detailAmp, +detailAmp] inside play region', () => {
    const half = worldConfig.region.size * 0.5;
    const cellSampler = createCellHeightSampler(grids, worldConfig, SEED);
    const maxAllowed = worldConfig.detailAmp;
    let maxObservedDetail = 0;

    for (let z = -half; z <= half; z += 1.75) {
      for (let x = -half; x <= half; x += 1.75) {
        const s = sampleWorldHeightfield(x, z, grids, stats, worldConfig, SEED);
        const detail = evaluateCrestRippleDetail(x, z, s.duneMask, s.rockMask, worldConfig);
        expect(Math.abs(detail)).toBeLessThanOrEqual(maxAllowed + 1e-9);
        expect(Math.abs(s.detailHeight)).toBeLessThanOrEqual(maxAllowed + 1e-9);
        expect(Math.abs(s.height - s.baseHeight)).toBeLessThanOrEqual(maxAllowed + 1e-9);
        if (Math.abs(s.detailHeight) > maxObservedDetail) {
          maxObservedDetail = Math.abs(s.detailHeight);
        }

        // CPU cell sampler agrees with world-space heightfield inside tolerance.
        const sampled = cellSampler(x + half, z + half);
        expect(Math.abs(sampled - s.height)).toBeLessThan(1e-6);
      }
    }

    expect(maxObservedDetail).toBeGreaterThan(0);
    expect(worldConfig.terrain.crestRippleAmp).toBeLessThanOrEqual(worldConfig.detailAmp);
  });

  it('bicubic grid sampler preserves constant fields and bounds', () => {
    const flat = new Float32Array(64 * 64).fill(0.37);
    expect(sampleBicubicGrid(flat, 64, 17.3, 42.8)).toBeCloseTo(0.37, 5);
  });
});

describe('geometry clipmap ring snapping, counts & geomorph continuity', () => {
  const grids = generateSeededTerrainGrids(SEED, worldConfig.region.size);
  const sampleWorld = createWorldHeightSampler(grids, worldConfig, SEED);

  it('snaps every ring center to integer multiples of its own spacing', () => {
    for (const tier of qualityTierOrder) {
      const clipmap = worldConfig.tiers[tier].clipmap;
      const layouts = computeAllClipmapRingLayouts(clipmap, 17.37, -43.91);
      expect(layouts).toHaveLength(clipmap.ringCount);

      for (let i = 0; i < layouts.length; i += 1) {
        const ring = layouts[i];
        expect(ring).toBeDefined();
        if (!ring) continue;

        const expectedSpacing =
          (clipmap.baseSize / clipmap.segments) * Math.pow(clipmap.ringScale, i);
        expect(ring.spacing).toBeCloseTo(expectedSpacing, 6);
        expect(ring.centerX).toBe(snapToGrid(17.37, ring.spacing));
        expect(ring.centerZ).toBe(snapToGrid(-43.91, ring.spacing));
        expect(Math.abs(ring.centerX / ring.spacing - Math.round(ring.centerX / ring.spacing))).toBeLessThan(
          1e-6,
        );
        expect(Math.abs(ring.centerZ / ring.spacing - Math.round(ring.centerZ / ring.spacing))).toBeLessThan(
          1e-6,
        );

        // Moving less than half a grid spacing keeps the snapped ring completely still.
        const nudged = computeAllClipmapRingLayouts(
          clipmap,
          ring.centerX + ring.spacing * 0.25,
          ring.centerZ - ring.spacing * 0.25,
        )[i];
        expect(nudged?.centerX).toBe(ring.centerX);
        expect(nudged?.centerZ).toBe(ring.centerZ);
      }
    }
  });

  it('keeps total triangle count well below the legacy ~260k terrain at tier high', () => {
    const highStats = computeClipmapStats(worldConfig.tiers.high.clipmap);
    expect(highStats.ringCount).toBe(worldConfig.tiers.high.clipmap.ringCount);
    expect(highStats.totalTriangles).toBeLessThan(LEGACY_TOTAL_TRIANGLES_APPROX);
    expect(highStats.totalTriangles).toBeLessThan(100_000);
    expect(highStats.outerSpan).toBeGreaterThanOrEqual(worldConfig.camera.maxDistance * 2);

    // Ensure geometry buffers match reported counts and clean hole overlaps.
    for (let i = 0; i < worldConfig.tiers.high.clipmap.ringCount; i += 1) {
      const geo = buildClipmapRingGeometry(
        worldConfig.tiers.high.clipmap,
        i,
        i === worldConfig.tiers.high.clipmap.ringCount - 1,
      );
      const indexCount = geo.getIndex()?.count ?? 0;
      expect(indexCount / 3).toBe(highStats.perRingTriangles[i]);
      expect(geo.getAttribute('aMorphRadius')).toBeDefined();
      expect(geo.getAttribute('aSkirt')).toBeDefined();
      geo.dispose();
    }
  });

  it('guarantees zero height discontinuity at geomorphing ring borders', () => {
    const clipmap = worldConfig.tiers.high.clipmap;
    const { geomorphStart, geomorphEnd } = worldConfig.terrain;
    const layouts = computeAllClipmapRingLayouts(clipmap, 13.4, -27.9);

    for (let i = 0; i < layouts.length - 1; i += 1) {
      const child = layouts[i];
      const parent = layouts[i + 1];
      if (!child || !parent) continue;

      // Hole in parent strictly fits inside child's outer extent so no crack is possible.
      const maxOffsetX = Math.abs(child.centerX - parent.centerX);
      const maxOffsetZ = Math.abs(child.centerZ - parent.centerZ);
      expect(parent.holeHalfExtent + maxOffsetX).toBeLessThanOrEqual(child.halfExtent + 1e-6);
      expect(parent.holeHalfExtent + maxOffsetZ).toBeLessThanOrEqual(child.halfExtent + 1e-6);

      // On the child's outer border, geomorph weight equals 1.0 so vertex matches parent surface exactly.
      const halfN = clipmap.segments / 2;
      for (let k = -halfN; k <= halfN; k += 2) {
        const edgeSamples: Array<[number, number]> = [
          [k * child.spacing, -child.halfExtent],
          [k * child.spacing, child.halfExtent],
          [-child.halfExtent, k * child.spacing],
          [child.halfExtent, k * child.spacing],
        ];
        for (const [lx, lz] of edgeSamples) {
          const w = computeGeomorphWeight(
            lx,
            lz,
            child.halfExtent,
            geomorphStart,
            geomorphEnd,
            child.hasParent,
          );
          expect(w).toBeCloseTo(1, 6);

          const wx = child.centerX + lx;
          const wz = child.centerZ + lz;
          const childMorphedH = sampleParentTriangulatedHeight(
            wx,
            wz,
            child.parentCenterX,
            child.parentCenterZ,
            child.parentSpacing,
            sampleWorld,
          );
          const parentSurfaceH = sampleParentTriangulatedHeight(
            wx,
            wz,
            parent.centerX,
            parent.centerZ,
            parent.spacing,
            sampleWorld,
          );
          expect(Math.abs(childMorphedH - parentSurfaceH)).toBeLessThan(1e-6);
        }
      }

      // Check hole half cell shrinks safely by >= 1 coarse cell.
      expect(computeRingHoleHalfCells(clipmap.segments, clipmap.ringScale)).toBeLessThan(
        clipmap.segments / (2 * clipmap.ringScale),
      );
    }
  });
});

describe('world terrain config, switch & color literal hygiene', () => {
  it('flips WORLD_TERRAIN_IS_STUB to false while keeping useLegacyTerrain switch working', () => {
    expect(WORLD_TERRAIN_IS_STUB).toBe(false);
    expect(shouldRenderLegacyTerrain(false)).toBe(false);
    expect(shouldRenderLegacyTerrain(true)).toBe(true);
  });

  it('validates worldConfig.terrain parameters and low-tier raymarch off', () => {
    const t = worldConfig.terrain;
    expect(t.blendWidth).toBeGreaterThan(0);
    expect(t.blendWidth).toBeLessThan(worldConfig.region.size * 0.5);
    expect(t.geomorphStart).toBeGreaterThan(0);
    expect(t.geomorphStart).toBeLessThan(t.geomorphEnd);
    expect(t.geomorphEnd).toBeLessThanOrEqual(1);
    expect(t.sandRoughnessPacked).toBeLessThan(t.sandRoughnessLoose);
    expect(t.softShadowEnabled.high).toBe(true);
    expect(t.softShadowEnabled.medium).toBe(true);
    expect(t.softShadowEnabled.low).toBe(false);
    expect(t.bakeResolution).toBeGreaterThanOrEqual(128);
    expect(t.maxAnisotropy).toBeGreaterThanOrEqual(1);
  });

  it('contains zero color literals (hex, rgb, hsl) across lane-owned files', () => {
    const dirs = [
      path.resolve(__dirname, '..', 'scene', 'world', 'terrain'),
      path.resolve(__dirname, '..', 'scene', 'world', 'material'),
    ];
    // Regex built from strings to avoid triggering the no-color-literals lint rule itself.
    const hexRe = new RegExp('#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b', 'g');
    const funcRe = new RegExp('\\b(?:rgba?|hsla?)\\s*\\(', 'gi');
    const violations: string[] = [];

    for (const dir of dirs) {
      for (const entry of fs.readdirSync(dir)) {
        if (!entry.endsWith('.ts') && !entry.endsWith('.tsx')) continue;
        const full = path.join(dir, entry);
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((line, idx) => {
          const hm = line.match(hexRe);
          if (hm) violations.push(`${entry}:${idx + 1} hex ${hm.join(', ')}`);
          const fm = line.match(funcRe);
          if (fm) violations.push(`${entry}:${idx + 1} func ${fm.join(', ')}`);
        });
      }
    }

    expect(violations).toEqual([]);
  });
});
