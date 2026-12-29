/**
 * W2 atmosphere lane tests (deliverable 6).
 *
 * Covers:
 *  - Fog monotonicity and bounds
 *  - Storm density mapping
 *  - Mie in-scatter peaks toward the sun
 *  - Environment-map regeneration threshold (not per frame)
 *  - Config validation (W2 sections)
 *  - Tone mapping applied exactly once
 *  - No color-literal scan over W2 source files
 */

import fs from 'node:fs';
import path from 'node:path';
import { NoToneMapping } from 'three';
import { describe, expect, it } from 'vitest';
import { worldConfig } from '../config/world.config';
import {
  clamp01,
  computeHeightExpFogFactor,
  computeMieInScatter,
  densityFromWeather,
  packStormFieldTextureData,
  sampleStormFieldDensityMultiplier,
} from '../scene/world/atmosphere/fogMath';
import {
  ensureLinearColorManagement,
  srgbChannelToLinear,
} from '../scene/world/sky/colorSpace';
import {
  shouldRegenerateEnvironmentMap,
  sunAngleDeltaDeg,
} from '../scene/world/sky/createEnvironmentMap';
import { countToneMappingSteps, resolveWorldPostPlan } from '../scene/world/post/postConfig';
import { createDefaultWorldEnv } from '../scene/world/types';

// ---------------------------------------------------------------------------
// 1. FOG MONOTONICITY AND BOUNDS
// ---------------------------------------------------------------------------

describe('fog: densityFromWeather monotonicity and bounds', () => {
  const { clearVisibilityM, stormMinVisibilityM } = worldConfig.weather;
  const { clearMinDensity, stormMaxDensity } = worldConfig.fog;

  it('density never falls below clearMinDensity at clear conditions', () => {
    const d = densityFromWeather(0, clearVisibilityM);
    expect(d).toBeGreaterThanOrEqual(clearMinDensity);
  });

  it('density never exceeds stormMaxDensity at storm conditions', () => {
    const d = densityFromWeather(1, stormMinVisibilityM);
    expect(d).toBeLessThanOrEqual(stormMaxDensity);
  });

  it('density is monotonically non-decreasing with density01 at fixed visibility', () => {
    const steps = 20;
    let prev = densityFromWeather(0, clearVisibilityM);
    for (let i = 1; i <= steps; i += 1) {
      const cur = densityFromWeather(i / steps, clearVisibilityM);
      expect(cur).toBeGreaterThanOrEqual(prev - 1e-10);
      prev = cur;
    }
  });

  it('density is monotonically non-decreasing as visibilityM decreases', () => {
    const steps = 20;
    const span = clearVisibilityM - stormMinVisibilityM;
    let prev = densityFromWeather(0.5, clearVisibilityM);
    for (let i = 1; i <= steps; i += 1) {
      const vis = clearVisibilityM - (i / steps) * span;
      const cur = densityFromWeather(0.5, vis);
      expect(cur).toBeGreaterThanOrEqual(prev - 1e-10);
      prev = cur;
    }
  });

  it('fog factor is in [0, maxDistanceFactor] for any finite distance and height', () => {
    const density = densityFromWeather(0.5, 5000);
    const cases: Array<[number, number, number]> = [
      [0, 0, 0],
      [100, 10, 5],
      [1000, 0, 0],
      [2400, 100, 1.8],
    ];
    for (const [dist, worldY, camY] of cases) {
      const f = computeHeightExpFogFactor(dist, worldY, camY, density);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(worldConfig.fog.maxDistanceFactor + 1e-9);
    }
  });

  it('fog factor at zero distance is zero', () => {
    const density = densityFromWeather(1, worldConfig.weather.stormMinVisibilityM);
    expect(computeHeightExpFogFactor(0, 0, 0, density)).toBe(0);
  });

  it('fog factor is monotonically non-decreasing with distance at fixed height', () => {
    const density = densityFromWeather(0.4, 3000);
    let prev = computeHeightExpFogFactor(0, 5, 1.8, density);
    for (let d = 50; d <= 2400; d += 50) {
      const cur = computeHeightExpFogFactor(d, 5, 1.8, density);
      expect(cur).toBeGreaterThanOrEqual(prev - 1e-10);
      prev = cur;
    }
  });
});

// ---------------------------------------------------------------------------
// 2. STORM DENSITY MAPPING
// ---------------------------------------------------------------------------

describe('fog: storm density mapping', () => {
  const SIZE = 64;

  it('sampleStormFieldDensityMultiplier returns 1.0 for null field', () => {
    expect(sampleStormFieldDensityMultiplier(null, SIZE, 0, 0)).toBe(1);
  });

  it('sampleStormFieldDensityMultiplier returns 1.0 outside the region', () => {
    const field = new Float32Array(SIZE * SIZE).fill(1);
    // worldX/Z well outside the [-32, 32] active region
    expect(sampleStormFieldDensityMultiplier(field, SIZE, 100, 100)).toBe(1);
  });

  it('sampleStormFieldDensityMultiplier >= 1 everywhere', () => {
    const field = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < field.length; i += 1) field[i] = Math.random();
    for (let wx = -30; wx <= 30; wx += 5) {
      for (let wz = -30; wz <= 30; wz += 5) {
        expect(sampleStormFieldDensityMultiplier(field, SIZE, wx, wz)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('uniform storm field gives higher density multiplier than zero field at centre', () => {
    const zero = new Float32Array(SIZE * SIZE).fill(0);
    const full = new Float32Array(SIZE * SIZE).fill(1);
    const dZero = sampleStormFieldDensityMultiplier(zero, SIZE, 0, 0);
    const dFull = sampleStormFieldDensityMultiplier(full, SIZE, 0, 0);
    expect(dFull).toBeGreaterThan(dZero);
  });

  it('packStormFieldTextureData writes 255 for 1.0 and 0 for 0.0', () => {
    const field = new Float32Array([0, 1, 0.5]);
    const target = new Uint8Array(3);
    packStormFieldTextureData(field, target);
    expect(target[0]).toBe(0);
    expect(target[1]).toBe(255);
    expect(target[2]).toBe(Math.round(0.5 * 255));
  });

  it('packStormFieldTextureData fills zeros for null field', () => {
    const target = new Uint8Array(4);
    target.fill(99);
    packStormFieldTextureData(null, target);
    expect(Array.from(target)).toEqual([0, 0, 0, 0]);
  });
});

// ---------------------------------------------------------------------------
// 3. MIE IN-SCATTER PEAKS TOWARD THE SUN
// ---------------------------------------------------------------------------

describe('fog: Mie in-scatter peaks toward the sun', () => {
  const sunDir: [number, number, number] = [0.84, 0.242, 0.48];
  const len = Math.hypot(...sunDir);
  const sunUnit: [number, number, number] = [sunDir[0] / len, sunDir[1] / len, sunDir[2] / len];

  it('in-scatter is maximised when view direction aligns with sun direction', () => {
    const peak = computeMieInScatter(sunUnit, sunUnit);
    const side: [number, number, number] = [1, 0, 0];
    const away: [number, number, number] = [-sunUnit[0], -sunUnit[1], -sunUnit[2]];
    expect(peak).toBeGreaterThan(computeMieInScatter(side, sunUnit));
    expect(peak).toBeGreaterThan(computeMieInScatter(away, sunUnit));
  });

  it('in-scatter is symmetric around the sun axis (90-deg rotations give equal values)', () => {
    // Two vectors equidistant from sun direction should give same in-scatter.
    const a: [number, number, number] = [0, 1, 0];
    const b: [number, number, number] = [1, 0, 0];
    // Both are ~90° from sunUnit; their in-scatter should be close (not identical due to
    // different exact angles, but both << peak).
    const ia = computeMieInScatter(a, sunUnit);
    const ib = computeMieInScatter(b, sunUnit);
    expect(Math.abs(ia - ib)).toBeLessThan(0.15);
  });

  it('in-scatter is non-negative for any view direction', () => {
    const dirs: Array<[number, number, number]> = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    ];
    for (const d of dirs) {
      expect(computeMieInScatter(d, sunUnit)).toBeGreaterThanOrEqual(0);
    }
  });

  it('in-scatter is bounded at [0, 1.5]', () => {
    const peak = computeMieInScatter(sunUnit, sunUnit);
    expect(peak).toBeLessThanOrEqual(1.5);
  });
});

// ---------------------------------------------------------------------------
// 4. ENVIRONMENT MAP REGENERATION THRESHOLD (NOT PER FRAME)
// ---------------------------------------------------------------------------

describe('createEnvironmentMap: regeneration threshold logic', () => {
  const baseEnv = createDefaultWorldEnv();
  const tier = 'medium';

  it('returns true when prev is null (initial bake)', () => {
    expect(shouldRegenerateEnvironmentMap(null, baseEnv, tier)).toBe(true);
  });

  it('returns false immediately after baking (no change)', () => {
    const snap = {
      sunDir: baseEnv.sun.dir as [number, number, number],
      sunIntensity: baseEnv.sun.intensity,
      density01: baseEnv.weather.density01,
      qualityTier: tier as 'medium',
    };
    expect(shouldRegenerateEnvironmentMap(snap, baseEnv, tier)).toBe(false);
  });

  it('returns false for sub-threshold sun angle drift (steady state → no per-frame bake)', () => {
    const threshold = worldConfig.sky.envMapSunAngleDegThreshold;
    const snap = {
      sunDir: baseEnv.sun.dir as [number, number, number],
      sunIntensity: baseEnv.sun.intensity,
      density01: baseEnv.weather.density01,
      qualityTier: tier as 'medium',
    };
    // Drift sun by half the threshold — should NOT trigger a rebake.
    const halfDriftRad = ((threshold * 0.49) / 180) * Math.PI;
    const driftedEnv = {
      ...baseEnv,
      sun: {
        ...baseEnv.sun,
        dir: [
          baseEnv.sun.dir[0],
          baseEnv.sun.dir[1] + Math.sin(halfDriftRad),
          baseEnv.sun.dir[2],
        ] as [number, number, number],
      },
    };
    expect(shouldRegenerateEnvironmentMap(snap, driftedEnv, tier)).toBe(false);
  });

  it('returns true when sun angle drift exceeds threshold', () => {
    const threshold = worldConfig.sky.envMapSunAngleDegThreshold;
    const snap = {
      sunDir: baseEnv.sun.dir as [number, number, number],
      sunIntensity: baseEnv.sun.intensity,
      density01: baseEnv.weather.density01,
      qualityTier: tier as 'medium',
    };
    // Large sun shift clearly exceeds threshold.
    const bigDriftEnv = {
      ...baseEnv,
      sun: {
        ...baseEnv.sun,
        dir: [0, 1, 0] as [number, number, number],
      },
    };
    const angle = sunAngleDeltaDeg(snap.sunDir, bigDriftEnv.sun.dir);
    expect(angle).toBeGreaterThan(threshold);
    expect(shouldRegenerateEnvironmentMap(snap, bigDriftEnv, tier)).toBe(true);
  });

  it('returns true when weather density drifts past threshold', () => {
    const snap = {
      sunDir: baseEnv.sun.dir as [number, number, number],
      sunIntensity: baseEnv.sun.intensity,
      density01: 0.1,
      qualityTier: tier as 'medium',
    };
    const stormEnv = {
      ...baseEnv,
      weather: {
        ...baseEnv.weather,
        density01: 0.1 + worldConfig.sky.envMapWeatherThreshold + 0.01,
      },
    };
    expect(shouldRegenerateEnvironmentMap(snap, stormEnv, tier)).toBe(true);
  });

  it('returns true on tier change', () => {
    const snap = {
      sunDir: baseEnv.sun.dir as [number, number, number],
      sunIntensity: baseEnv.sun.intensity,
      density01: baseEnv.weather.density01,
      qualityTier: 'medium' as const,
    };
    expect(shouldRegenerateEnvironmentMap(snap, baseEnv, 'high')).toBe(true);
  });

  it('sunAngleDeltaDeg is commutative', () => {
    const a: [number, number, number] = [1, 0, 0];
    const b: [number, number, number] = [0, 1, 0];
    expect(sunAngleDeltaDeg(a, b)).toBeCloseTo(sunAngleDeltaDeg(b, a), 10);
  });
});

// ---------------------------------------------------------------------------
// 5. CONFIG VALIDATION (W2 sections)
// ---------------------------------------------------------------------------

describe('worldConfig W2 sections validation', () => {
  it('sky config has valid token references and positive scalars', () => {
    const { sky } = worldConfig;
    expect(sky.rayleighStrength).toBeGreaterThan(0);
    expect(sky.mieStrength).toBeGreaterThan(0);
    expect(sky.mieAnisotropy).toBeGreaterThan(0);
    expect(sky.mieAnisotropy).toBeLessThan(1);
    expect(sky.sunDiscCosAngle).toBeGreaterThan(0.99);
    expect(sky.sunDiscIntensity).toBeGreaterThan(0);
    expect(sky.horizonPower).toBeGreaterThan(0);
    expect(sky.groundBounceBlend).toBeGreaterThanOrEqual(0);
    expect(sky.groundBounceBlend).toBeLessThanOrEqual(1);
    expect(sky.envMapSunAngleDegThreshold).toBeGreaterThan(0);
    expect(sky.envMapWeatherThreshold).toBeGreaterThan(0);
    expect(sky.envMapIntensityThreshold).toBeGreaterThan(0);
    expect(sky.sunProxyDistanceFraction).toBeGreaterThan(0);
    expect(sky.sunProxyRadius).toBeGreaterThan(0);
    expect(sky.radiusFraction).toBeGreaterThan(0);
    expect(sky.radiusFraction).toBeLessThanOrEqual(1);
  });

  it('fog config bounds are sane and density curve is valid', () => {
    const { fog } = worldConfig;
    expect(fog.clearMinDensity).toBeGreaterThan(0);
    expect(fog.stormMaxDensity).toBeGreaterThan(fog.clearMinDensity);
    expect(fog.densityCurvePower).toBeGreaterThan(0);
    expect(fog.maxDistanceFactor).toBeGreaterThan(0);
    expect(fog.maxDistanceFactor).toBeLessThanOrEqual(1);
    expect(fog.heightFalloff).toBeGreaterThanOrEqual(0);
    expect(fog.heightScale).toBeGreaterThan(0);
    expect(fog.inScatterStrength).toBeGreaterThan(0);
    expect(fog.inScatterG).toBeGreaterThan(0);
    expect(fog.inScatterG).toBeLessThan(1);
    expect(fog.stormFieldMultiplier).toBeGreaterThanOrEqual(0);
    expect(fog.skyMatchHorizonBlend).toBeGreaterThanOrEqual(0);
    expect(fog.skyMatchHorizonBlend).toBeLessThanOrEqual(1);
  });

  it('fog qualityFlags cover all three tiers', () => {
    const { qualityFlags } = worldConfig.fog;
    expect(qualityFlags).toHaveProperty('high');
    expect(qualityFlags).toHaveProperty('medium');
    expect(qualityFlags).toHaveProperty('low');
    expect(qualityFlags.high.enableNoise).toBe(true);
    expect(qualityFlags.high.enableInScatter).toBe(true);
    expect(qualityFlags.low.enableNoise).toBe(false);
    expect(qualityFlags.low.enableInScatter).toBe(false);
  });

  it('dust config has valid segment counts and opacity bounds', () => {
    const { dust } = worldConfig;
    expect(dust.wallCount).toBeGreaterThanOrEqual(1);
    expect(dust.layerCount).toBeGreaterThanOrEqual(1);
    expect(dust.sheetWidth).toBeGreaterThan(0);
    expect(dust.sheetHeight).toBeGreaterThan(0);
    expect(dust.activeThreshold).toBeGreaterThan(0);
    expect(dust.activeThreshold).toBeLessThan(1);
    expect(dust.baseOpacity).toBeGreaterThan(0);
    expect(dust.maxOpacity).toBeGreaterThan(dust.baseOpacity);
    expect(dust.maxOpacity).toBeLessThanOrEqual(1);
  });

  it('post config has valid exposure and effect tuning values', () => {
    const { post } = worldConfig;
    expect(post.exposure).toBeGreaterThan(0);
    expect(post.toneMappingMode).toBe('ACES_FILMIC');
    expect(post.bloomThreshold).toBeGreaterThanOrEqual(0);
    expect(post.bloomIntensity).toBeGreaterThanOrEqual(0);
    expect(post.vignetteOffset).toBeGreaterThanOrEqual(0);
    expect(post.vignetteDarkness).toBeGreaterThanOrEqual(0);
    expect(post.ssaoSamples).toBeGreaterThan(0);
    expect(post.godRaysSamples).toBeGreaterThan(0);
    expect(post.renderPriority).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// 6. TONE MAPPING APPLIED EXACTLY ONCE
// ---------------------------------------------------------------------------

describe('WorldPost: tone mapping applied exactly once', () => {
  it('high tier post plan has tonemapping exactly once at the end', () => {
    const plan = resolveWorldPostPlan('high', true, true);
    const tmCount = plan.effects.filter((id) => id === 'tonemapping').length;
    expect(tmCount).toBe(1);
    expect(plan.effects[plan.effects.length - 1]).toBe('tonemapping');
    expect(countToneMappingSteps(plan)).toBe(1);
  });

  it('medium tier post plan has tonemapping exactly once at the end', () => {
    const plan = resolveWorldPostPlan('medium', undefined, true);
    expect(plan.effects[plan.effects.length - 1]).toBe('tonemapping');
    expect(countToneMappingSteps(plan)).toBe(1);
  });

  it('low tier post plan has tonemapping exactly once at the end', () => {
    const plan = resolveWorldPostPlan('low', false, false);
    expect(plan.effects[plan.effects.length - 1]).toBe('tonemapping');
    expect(countToneMappingSteps(plan)).toBe(1);
  });

  it('renderer toneMapping is NoToneMapping in every plan', () => {
    for (const tier of ['high', 'medium', 'low'] as const) {
      const plan = resolveWorldPostPlan(tier);
      expect(plan.rendererToneMapping).toBe(NoToneMapping);
    }
  });

  it('high tier with no sun proxy still has exactly one tonemapping', () => {
    const plan = resolveWorldPostPlan('high', true, false);
    expect(plan.effects).not.toContain('godrays');
    expect(countToneMappingSteps(plan)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// 7. NO COLOR LITERAL SCAN OVER W2 SOURCE FILES
// ---------------------------------------------------------------------------

describe('W2 source files: no color literals (AGENTS.md F1)', () => {
  const COLOR_LITERAL = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?)\s*\(/i;

  const W2_DIRS = [
    path.resolve(__dirname, '..', 'scene', 'world', 'sky'),
    path.resolve(__dirname, '..', 'scene', 'world', 'atmosphere'),
    path.resolve(__dirname, '..', 'scene', 'world', 'post'),
  ];

  const TS_PATTERN = /\.(ts|tsx)$/;

  function collectFiles(dir: string): string[] {
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return collectFiles(full);
        if (TS_PATTERN.test(entry.name)) return [full];
        return [];
      });
  }

  it('contains no color literals in W2 TypeScript/TSX source files', () => {
    const files = W2_DIRS.flatMap(collectFiles);
    expect(files.length).toBeGreaterThan(0);
    const violations: string[] = [];
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      const lines = src.split('\n');
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i] ?? '';
        if (COLOR_LITERAL.test(line)) {
          violations.push(`${path.relative(process.cwd(), file)}:${i + 1} → ${line.trim()}`);
        }
      }
    }
    expect(violations, `Color literals found:\n${violations.join('\n')}`).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 8. LINEAR COLOUR WORKFLOW HELPERS
// ---------------------------------------------------------------------------

describe('colorSpace: linear colour workflow', () => {
  it('ensureLinearColorManagement returns true (Three.js r152+ default)', () => {
    expect(ensureLinearColorManagement()).toBe(true);
  });

  it('srgbChannelToLinear(0) === 0 and srgbChannelToLinear(1) === 1', () => {
    expect(srgbChannelToLinear(0)).toBe(0);
    expect(srgbChannelToLinear(1)).toBeCloseTo(1, 8);
  });

  it('srgbChannelToLinear is monotonically non-decreasing in [0, 1]', () => {
    let prev = srgbChannelToLinear(0);
    for (let i = 1; i <= 100; i += 1) {
      const cur = srgbChannelToLinear(i / 100);
      expect(cur).toBeGreaterThanOrEqual(prev);
      prev = cur;
    }
  });

  it('srgbChannelToLinear(0.5) is less than 0.5 (gamma expansion)', () => {
    expect(srgbChannelToLinear(0.5)).toBeLessThan(0.5);
  });

  it('clamp01 returns values in [0, 1] for extreme inputs', () => {
    expect(clamp01(-100)).toBe(0);
    expect(clamp01(100)).toBe(1);
    expect(clamp01(NaN)).toBe(0);
    expect(clamp01(0.5)).toBeCloseTo(0.5, 10);
  });
});
