import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createQualitySampler,
  cycleQualityTier,
  drawCallBudget,
  medianFrameTimeMs,
  qualityConfig,
  qualitySampleFrameCount,
  selectQualityTier,
  selectQualityTierFromMedian,
} from '../config/quality.config';
import { buildTerrainConfig, terrainConfig, type ThemeColorSource } from '../config/terrain.config';
import { cameraPathList, cameraPathsConfig } from '../scene/camera/cameraPaths.config';
import { packTerrainDataTexture, upsampleBicubic } from '../scene/terrain/bicubic';
import { generateSeededTerrainGrids } from '../scene/terrain/seededGrids';

const HEX_PREFIX = String.fromCharCode(35);

function makeAltTheme(): ThemeColorSource {
  return {
    colors: {
      bg: `${HEX_PREFIX}102030`,
      'surface-1': `${HEX_PREFIX}182838`,
      'surface-2': `${HEX_PREFIX}203848`,
      line: `${HEX_PREFIX}304858`,
      text: `${HEX_PREFIX}eef4fa`,
      'text-dim': `${HEX_PREFIX}88a0b8`,
      spice: `${HEX_PREFIX}22ccaa`,
      water: `${HEX_PREFIX}4488ff`,
      trust: `${HEX_PREFIX}33dd77`,
      warn: `${HEX_PREFIX}ddbb33`,
      threat: `${HEX_PREFIX}ee3355`,
    },
  };
}

describe('quality tier selection (PLAN.md section 7)', () => {
  it('matches tier configuration budgets', () => {
    expect(qualitySampleFrameCount).toBe(120);
    expect(drawCallBudget).toBe(150);

    expect(qualityConfig.high).toMatchObject({ pixelRatioCap: 2, bloom: true, particles: 4000 });
    expect(qualityConfig.medium).toMatchObject({
      pixelRatioCap: 1.5,
      bloom: true,
      particles: 1500,
    });
    expect(qualityConfig.low).toMatchObject({ pixelRatioCap: 1, bloom: false, particles: 400 });
  });

  it('computes median frame time without mutating input', () => {
    const unsorted = [25, 8, 14, 10, 40];
    expect(medianFrameTimeMs(unsorted)).toBe(14);
    expect(unsorted).toEqual([25, 8, 14, 10, 40]);

    expect(medianFrameTimeMs([10, 14])).toBe(12);
    expect(medianFrameTimeMs([])).toBe(0);
  });

  it('selects tiers at exact median boundaries', () => {
    expect(selectQualityTierFromMedian(8.5)).toBe('high');
    expect(selectQualityTierFromMedian(11.99)).toBe('high');
    expect(selectQualityTierFromMedian(12)).toBe('medium');
    expect(selectQualityTierFromMedian(16.7)).toBe('medium');
    expect(selectQualityTierFromMedian(20)).toBe('medium');
    expect(selectQualityTierFromMedian(20.01)).toBe('low');
    expect(selectQualityTierFromMedian(33.3)).toBe('low');
    expect(selectQualityTierFromMedian(Number.NaN)).toBe('medium');
    expect(selectQualityTierFromMedian(-1)).toBe('medium');
  });

  it('resists outlier frame spikes when selecting over 120 frames', () => {
    const mostlyFast = Array.from({ length: 120 }, (_, i) => (i % 30 === 0 ? 180 : 9.2));
    expect(selectQualityTier(mostlyFast)).toBe('high');

    const mostlyMid = Array.from({ length: 120 }, (_, i) => (i < 10 ? 5 : 16));
    expect(selectQualityTier(mostlyMid)).toBe('medium');

    const mostlySlow = Array.from({ length: 120 }, (_, i) => (i < 15 ? 8 : 26));
    expect(selectQualityTier(mostlySlow)).toBe('low');
  });

  it('buffers 120 samples in createQualitySampler and resets cleanly', () => {
    const sampler = createQualitySampler(120);
    for (let i = 0; i < 119; i += 1) {
      expect(sampler.push(10)).toBe(false);
    }
    expect(sampler.isReady()).toBe(false);
    expect(sampler.getCount()).toBe(119);

    expect(sampler.push(10)).toBe(true);
    expect(sampler.isReady()).toBe(true);
    expect(sampler.getMedianMs()).toBe(10);
    expect(sampler.getSelectedTier()).toBe('high');

    sampler.reset();
    expect(sampler.isReady()).toBe(false);
    expect(sampler.getCount()).toBe(0);
    for (let i = 0; i < 120; i += 1) {
      sampler.push(24);
    }
    expect(sampler.getSelectedTier()).toBe('low');
  });

  it('cycles tiers high -> medium -> low -> high', () => {
    expect(cycleQualityTier('high')).toBe('medium');
    expect(cycleQualityTier('medium')).toBe('low');
    expect(cycleQualityTier('low')).toBe('high');
  });
});

describe('terrain config built from theme with zero literals (F1)', () => {
  it('contains no hex or functional color literals in terrain.config.ts', () => {
    const filePath = path.resolve(__dirname, '..', 'config', 'terrain.config.ts');
    const source = fs.readFileSync(filePath, 'utf8');
    expect(source).not.toMatch(/#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/);
    expect(source).not.toMatch(/\b(?:rgba?|hsla?)\s*\(/i);
  });

  it('derives every palette entry directly from the supplied Theme', () => {
    const alt = makeAltTheme();
    const derived = buildTerrainConfig(alt);

    expect(derived.palette.background).toBe(alt.colors.bg);
    expect(derived.palette.spiceEmissive).toBe(alt.colors.spice);
    expect(derived.palette.fog).not.toBe(terrainConfig.palette.fog);
    expect(derived.palette.sandLow).not.toBe(terrainConfig.palette.sandLow);
    expect(derived.palette.sandMid).not.toBe(terrainConfig.palette.sandMid);
    expect(derived.palette.sandHigh).not.toBe(terrainConfig.palette.sandHigh);
    expect(derived.palette.rockBase).not.toBe(terrainConfig.palette.rockBase);
    expect(derived.palette.sunLight).not.toBe(terrainConfig.palette.sunLight);
  });

  it('matches post-processing and spice thresholds from spec', () => {
    expect(terrainConfig.grid.sourceSize).toBe(64);
    expect(terrainConfig.grid.meshVertices).toBe(256);
    expect(terrainConfig.spice.threshold).toBe(0.6);
    expect(terrainConfig.post.toneMappingMode).toBe('ACES_FILMIC');
    expect(terrainConfig.post.bloomThreshold).toBe(0.85);
    expect(terrainConfig.post.bloomIntensity).toBe(0.6);
    expect(terrainConfig.fog.density).toBeGreaterThan(0);
  });
});

describe('bicubic upsampling and seeded fixture grids', () => {
  it('upsamples 64x64 to 256x256 while preserving constant fields and bounds', () => {
    const flat = new Float32Array(64 * 64).fill(0.42);
    const up = upsampleBicubic(flat, 64, 256);
    expect(up.length).toBe(256 * 256);
    expect(up[0]).toBeCloseTo(0.42, 4);
    expect(up[32 * 256 + 128]).toBeCloseTo(0.42, 4);
    expect(up[255 * 256 + 255]).toBeCloseTo(0.42, 4);

    expect(() => upsampleBicubic(new Float32Array(100), 64, 256)).toThrow(/Expected grid/);
  });

  it('packs four grids into RGBA byte buffer accurately', () => {
    const h = new Float32Array([0, 1]);
    const d = new Float32Array([0.5, 0.25]);
    const r = new Float32Array([1, 0]);
    const s = new Float32Array([0.6, 0.8]);
    const rgba = packTerrainDataTexture(h, d, r, s);
    expect(Array.from(rgba)).toEqual([0, 128, 255, 153, 255, 64, 0, 204]);
  });

  it('generates deterministic seeded fixture grids with rock and spice deposits', () => {
    const a = generateSeededTerrainGrids(2027, 64);
    const b = generateSeededTerrainGrids(2027, 64);
    const c = generateSeededTerrainGrids(42, 64);

    expect(a.heights.length).toBe(64 * 64);
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
    expect(Array.from(a.spice)).toEqual(Array.from(b.spice));
    expect(Array.from(a.heights)).not.toEqual(Array.from(c.heights));

    let rockCount = 0;
    let highSpiceCount = 0;
    for (let i = 0; i < 64 * 64; i += 1) {
      expect(a.heights[i]).toBeGreaterThanOrEqual(0);
      expect(a.heights[i]).toBeLessThanOrEqual(1);
      expect(a.dune[i]).toBeGreaterThanOrEqual(0);
      expect(a.dune[i]).toBeLessThanOrEqual(1);
      if ((a.rock[i] ?? 0) > 0.5) rockCount += 1;
      if ((a.spice[i] ?? 0) > terrainConfig.spice.threshold) highSpiceCount += 1;
    }

    const rockShare = rockCount / (64 * 64);
    expect(rockShare).toBeGreaterThan(0.1);
    expect(rockShare).toBeLessThan(0.28);
    expect(highSpiceCount).toBeGreaterThan(20);
  });
});

describe('cameraPaths config (data only)', () => {
  it('defines valid OrbitControls limits and normalized keyframes', () => {
    const { limits } = cameraPathsConfig;
    expect(limits.minDistance).toBeLessThan(limits.maxDistance);
    expect(limits.minPolarAngleRad).toBeLessThan(limits.maxPolarAngleRad);
    expect(cameraPathList.length).toBeGreaterThanOrEqual(4);

    for (const def of cameraPathList) {
      expect(def.durationSec).toBeGreaterThan(0);
      expect(def.keyframes.length).toBeGreaterThanOrEqual(2);
      expect(def.keyframes[0]?.t).toBe(0);
      expect(def.keyframes[def.keyframes.length - 1]?.t).toBe(1);
      for (let i = 1; i < def.keyframes.length; i += 1) {
        const curr = def.keyframes[i];
        const prev = def.keyframes[i - 1];
        expect(curr).toBeDefined();
        expect(prev).toBeDefined();
        if (curr && prev) {
          expect(curr.t).toBeGreaterThan(prev.t);
        }
      }
    }
  });
});
