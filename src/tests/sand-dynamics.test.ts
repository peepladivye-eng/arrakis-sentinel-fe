import fs from 'node:fs';
import path from 'node:path';
import { Group, MeshStandardMaterial, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { fxConfig } from '../config/fx.config';
import { qualityConfig, qualityTierOrder } from '../config/quality.config';
import { worldConfig } from '../config/world.config';
import { labEntries } from '../lab/labRegistry';
import { countThreeDrawCalls, disposeObject3DTree } from '../scene/fx';
import {
  applySandDisturbance,
  buildDeterministicInstanceSeeds,
  buildSandLabFixtures,
  createDustPlumeResources,
  createSandDisturbanceUniforms,
  createSandEmitterPool,
  createSandGrainsResources,
  createSandHeadingTracker,
  createTremorRidgeResources,
  DISTURBANCE_KIND_CODE,
  evaluateBallisticGrainPosition,
  evaluateSandDisturbanceHeight,
  evaluateSandDisturbanceSlope,
  evaluateSingleDisturbanceHeight,
  MAX_SAND_DISTURBANCES,
  packDisturbanceUniforms,
  populateSandLabDisturbances,
  resolveDisturbanceCap,
  sampleWormPath,
  SAND_DISTURBANCE_GLSL_CHUNK,
  softClampHeight,
  syncSandEmittersFromDisturbances,
} from '../scene/world/sand';
import {
  createDefaultWorldEnv,
  createDisturbanceBuffer,
  pushDisturbance,
} from '../scene/world/types';
import { theme } from '../theme/theme';

const rootDir = path.resolve(__dirname, '..', '..');
const sandDir = path.join(rootDir, 'src', 'scene', 'world', 'sand');
const HEX_COLOR_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const FUNC_COLOR_RE = /\b(?:rgba?|hsla?)\s*\(/gi;

function collectSandSourceFiles(): string[] {
  return fs
    .readdirSync(sandDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|tsx)$/.test(entry.name))
    .map((entry) => path.join(sandDir, entry.name));
}

describe('W3 sand config validation', () => {
  it('defines valid bounds, per-kind parameters, and theme tokens', () => {
    const sand = worldConfig.sand;
    expect(sand.maxHeight).toBeGreaterThan(0);
    expect(sand.normalEpsilon).toBeGreaterThan(0);
    expect(sand.maxEmitters).toBeGreaterThan(0);
    expect(sand.maxRidges).toBeGreaterThan(0);
    expect(sand.budgetMaxDrawCalls).toBe(3);
    expect(MAX_SAND_DISTURBANCES).toBe(worldConfig.disturbance.maxSources);

    // Storm produces zero displacement by contract.
    expect(sand.kinds.storm.strengthScale).toBe(0);
    expect(sand.kinds.storm.heightScale).toBe(0);

    // Worm, thumper, and vehicle have positive strengths/heights/speeds.
    expect(sand.kinds.worm.heightScale).toBeGreaterThan(0);
    expect(sand.kinds.worm.speed).toBeGreaterThan(0);
    expect(sand.kinds.thumper.heightScale).toBeGreaterThan(0);
    expect(sand.kinds.thumper.ringFrequency).toBeGreaterThan(0);
    expect(sand.kinds.vehicle.heightScale).toBeGreaterThan(0);

    // Grains, plume, ridge config sanity.
    expect(sand.grains.gravity).toBeGreaterThan(0);
    expect(sand.grains.size).toBeGreaterThan(0);
    expect(sand.grains.wormLaunchSpeedMax).toBeGreaterThan(sand.grains.wormLaunchSpeedMin);
    expect(sand.grains.thumperLaunchSpeedMax).toBeGreaterThan(sand.grains.thumperLaunchSpeedMin);
    expect(sand.plume.endSize).toBeGreaterThan(sand.plume.startSize);
    expect(sand.plume.opacity).toBeGreaterThan(0);
    expect(sand.plume.opacity).toBeLessThanOrEqual(1);
    expect(sand.ridge.heightAmplitude).toBeGreaterThan(0);

    // Every token key resolves to an actual theme.scene entry.
    expect(theme.scene.sand[sand.grains.baseColorToken]).toBeDefined();
    expect(theme.scene.sand[sand.grains.crestColorToken]).toBeDefined();
    expect(theme.scene.rim[sand.grains.dustRimColorToken]).toBeDefined();
    expect(theme.scene.rim[sand.plume.dustColorToken]).toBeDefined();
    expect(theme.scene.sky[sand.plume.sunColorToken]).toBeDefined();
    expect(theme.scene.sky[sand.plume.ambientColorToken]).toBeDefined();
    expect(theme.scene.fog[sand.plume.fogClearColorToken]).toBeDefined();
    expect(theme.scene.fog[sand.plume.fogStormColorToken]).toBeDefined();
    expect(theme.scene.sand[sand.ridge.crestColorToken]).toBeDefined();
    expect(theme.scene.sand[sand.ridge.troughColorToken]).toBeDefined();
    expect(theme.scene.sand[sand.ridge.slopeColorToken]).toBeDefined();
    expect(theme.scene.rim[sand.ridge.warmRimColorToken]).toBeDefined();
  });

  it('keys sand tier counts by QualityTierName and aligns with qualityConfig & fxConfig', () => {
    const keys = Object.keys(worldConfig.sand.tiers).sort();
    expect(keys).toEqual([...qualityTierOrder].sort());

    for (const tier of qualityTierOrder) {
      const cfg = worldConfig.sand.tiers[tier];
      expect(cfg.maxDisturbances).toBeGreaterThan(0);
      expect(cfg.maxDisturbances).toBeLessThanOrEqual(worldConfig.disturbance.maxSources);
      expect(cfg.grainCount).toBe(qualityConfig[tier].particles);
      expect(cfg.plumeCount).toBeGreaterThan(0);
      expect(cfg.ridgeSegmentsX).toBeGreaterThanOrEqual(8);
      expect(cfg.ridgeSegmentsZ).toBeGreaterThanOrEqual(8);
      expect(resolveDisturbanceCap(tier)).toBe(cfg.maxDisturbances);
    }

    expect(worldConfig.sand.tiers.high.plumeCount).toBeGreaterThan(
      worldConfig.sand.tiers.low.plumeCount,
    );
    expect(fxConfig.sandFx.maxDrawCalls).toBe(3);
    const sum = Object.values(fxConfig.sandFx.expectedByComponent).reduce((a, b) => a + b, 0);
    expect(sum).toBe(3);
    expect(fxConfig.sandFx.reusesFxSeededRng).toBe(true);
  });
});

describe('displacement bounds, continuity, and per-kind behavior', () => {
  it('strictly bounds displacement under config maxHeight even with stacked sources', () => {
    const maxH = worldConfig.sand.maxHeight;
    expect(softClampHeight(1000, maxH)).toBeLessThan(maxH);
    expect(softClampHeight(-1000, maxH)).toBeGreaterThan(-maxH);
    expect(softClampHeight(0, maxH)).toBe(0);

    const stacked = Array.from({ length: MAX_SAND_DISTURBANCES }, (_, i) => ({
      x: 0,
      z: 0,
      radius: worldConfig.disturbance.wormRadius,
      strength: 1,
      kindCode: DISTURBANCE_KIND_CODE.worm,
      headingRad: i * 0.2,
      phase: i * 0.1,
    }));

    for (let x = -12; x <= 12; x += 0.5) {
      for (let z = -12; z <= 12; z += 0.5) {
        const h = evaluateSandDisturbanceHeight(x, z, stacked, 2.4);
        expect(Number.isFinite(h)).toBe(true);
        expect(Math.abs(h)).toBeLessThanOrEqual(maxH);
      }
    }
  });

  it('produces continuous heights without spikes across a worm + thumper + vehicle field', () => {
    const sources = [
      {
        x: 0,
        z: 0,
        radius: 9,
        strength: 1,
        kindCode: DISTURBANCE_KIND_CODE.worm,
        headingRad: 0.4,
        phase: 0.25,
      },
      {
        x: 6,
        z: -4,
        radius: 6,
        strength: 0.85,
        kindCode: DISTURBANCE_KIND_CODE.thumper,
        headingRad: 0,
        phase: 0.6,
      },
      {
        x: -3,
        z: 3,
        radius: 3.5,
        strength: 0.6,
        kindCode: DISTURBANCE_KIND_CODE.vehicle,
        headingRad: 0,
        phase: 0.1,
      },
    ];

    const step = 0.2;
    const maxAllowedStepDelta = worldConfig.sand.maxHeight * 0.65;
    let prev = evaluateSandDisturbanceHeight(-14, 0, sources, 1.7);
    for (let x = -14 + step; x <= 14; x += step) {
      const curr = evaluateSandDisturbanceHeight(x, 0, sources, 1.7);
      expect(Number.isFinite(curr)).toBe(true);
      expect(Math.abs(curr)).toBeLessThanOrEqual(worldConfig.sand.maxHeight);
      expect(Math.abs(curr - prev)).toBeLessThan(maxAllowedStepDelta);
      prev = curr;
    }

    const [gx, gz] = evaluateSandDisturbanceSlope(0.5, 0.2, sources, 1.7);
    expect(Number.isFinite(gx)).toBe(true);
    expect(Number.isFinite(gz)).toBe(true);
    expect(Math.hypot(gx, gz)).toBeGreaterThan(0.01);
  });

  it('distinguishes worm, thumper, vehicle, and storm (none) plus distance early-out', () => {
    const wormSrc = {
      x: 0,
      z: 0,
      radius: 9,
      strength: 1,
      kindCode: DISTURBANCE_KIND_CODE.worm,
      headingRad: 0,
      phase: 0,
    };
    const thumperSrc = {
      x: 0,
      z: 0,
      radius: 6,
      strength: 0.9,
      kindCode: DISTURBANCE_KIND_CODE.thumper,
      headingRad: 0,
      phase: 0,
    };
    const vehicleSrc = {
      x: 0,
      z: 0,
      radius: 4,
      strength: 0.7,
      kindCode: DISTURBANCE_KIND_CODE.vehicle,
      headingRad: 0,
      phase: 0,
    };
    const stormSrc = {
      x: 0,
      z: 0,
      radius: 16,
      strength: 1,
      kindCode: DISTURBANCE_KIND_CODE.storm,
      headingRad: 0,
      phase: 0,
    };

    // Outside radius -> exact 0 (early-out).
    expect(evaluateSingleDisturbanceHeight(9.1, 0, wormSrc, 1.2)).toBe(0);
    expect(evaluateSingleDisturbanceHeight(6.1, 0, thumperSrc, 1.2)).toBe(0);
    expect(evaluateSingleDisturbanceHeight(4.1, 0, vehicleSrc, 1.2)).toBe(0);

    // Storm -> always 0 even at center.
    expect(evaluateSingleDisturbanceHeight(0, 0, stormSrc, 1.2)).toBe(0);
    expect(evaluateSingleDisturbanceHeight(2, -1, stormSrc, 5.4)).toBe(0);

    // Worm mound peak near center.
    expect(evaluateSingleDisturbanceHeight(0.5, 0, wormSrc, 1.0)).toBeGreaterThan(0.2);

    // Thumper radial ripple alternates sign or varies over radius/time.
    const rA = evaluateSingleDisturbanceHeight(1.2, 0, thumperSrc, 0.5);
    const rB = evaluateSingleDisturbanceHeight(2.0, 0, thumperSrc, 0.5);
    expect(rA).not.toBeCloseTo(rB, 3);

    // Vehicle leaves a groove behind heading (-X) and zero ahead (+X).
    expect(evaluateSingleDisturbanceHeight(1.5, 0.8, vehicleSrc, 0)).toBe(0);
    expect(evaluateSingleDisturbanceHeight(-1.0, 0.88, vehicleSrc, 0)).toBeLessThan(0);
  });
});

describe('source-buffer overflow handling', () => {
  it('clamps overflow counts, filters storms, skips NaNs, and clears trailing slots', () => {
    const buffer = createDisturbanceBuffer(MAX_SAND_DISTURBANCES);
    // Push more than maxCount -> pushDisturbance rejects overflow cleanly.
    for (let i = 0; i < MAX_SAND_DISTURBANCES + 12; i += 1) {
      const accepted = pushDisturbance(buffer, `src-${i}`, i, -i, 5, 0.8, i === 0 ? 'storm' : 'worm');
      if (i < MAX_SAND_DISTURBANCES) {
        expect(accepted).toBe(true);
      } else {
        expect(accepted).toBe(false);
      }
    }
    expect(buffer.count).toBe(MAX_SAND_DISTURBANCES);

    // Force an invalid overflow count + NaN entry to verify packDisturbanceUniforms hardens it.
    buffer.count = MAX_SAND_DISTURBANCES + 99;
    const item1 = buffer.items[1];
    if (item1) item1.x = Number.NaN;

    const posRad = Array.from({ length: MAX_SAND_DISTURBANCES }, () => new Vector4());
    const meta = Array.from({ length: MAX_SAND_DISTURBANCES }, () => new Vector4());
    const tracker = createSandHeadingTracker(MAX_SAND_DISTURBANCES);

    const written = packDisturbanceUniforms(buffer, posRad, meta, tracker, 1.0, MAX_SAND_DISTURBANCES);
    // Entry 0 (storm) and entry 1 (NaN x) skipped.
    expect(written).toBe(MAX_SAND_DISTURBANCES - 2);
    // Trailing unused slots are zeroed to storm kindCode (3) & strength 0.
    expect(meta[written]?.x).toBe(0);
    expect(meta[written]?.y).toBe(DISTURBANCE_KIND_CODE.storm);

    // Low-tier cap further bounds packed count.
    const lowCap = resolveDisturbanceCap('low');
    const lowWritten = packDisturbanceUniforms(buffer, posRad, meta, tracker, 1.5, lowCap);
    expect(lowWritten).toBe(lowCap);

    // Negative / NaN count packs 0 safely.
    buffer.count = Number.NaN;
    expect(packDisturbanceUniforms(buffer, posRad, meta, tracker, 2.0)).toBe(0);
  });

  it('tracks worm-only emitters for TremorRidge and rejects storms/vehicles', () => {
    const buffer = createDisturbanceBuffer(8);
    pushDisturbance(buffer, 'w1', 2, 3, 9, 0.9, 'worm');
    pushDisturbance(buffer, 't1', -4, 5, 6, 0.8, 'thumper');
    pushDisturbance(buffer, 'v1', 8, -2, 3, 0.5, 'vehicle');
    pushDisturbance(buffer, 's1', 0, 0, 14, 1.0, 'storm');

    const withThumpers = createSandEmitterPool(8);
    expect(syncSandEmittersFromDisturbances(withThumpers, buffer, 1.0, true)).toBe(2);

    const wormsOnly = createSandEmitterPool(8);
    expect(syncSandEmittersFromDisturbances(wormsOnly, buffer, 1.0, false)).toBe(1);
    expect(wormsOnly.items[0]?.kind).toBe('worm');
  });
});

describe('deterministic particle spawns and ballistics', () => {
  it('generates identical instance seeds for identical seeds and varies across seeds', () => {
    const a = buildDeterministicInstanceSeeds(64, 3037);
    const b = buildDeterministicInstanceSeeds(64, 3037);
    const c = buildDeterministicInstanceSeeds(64, 9091);

    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
    expect(a.length).toBe(64 * 4);
  });

  it('computes deterministic ballistic grain arcs with gravity drop and wind drift', () => {
    const p1 = evaluateBallisticGrainPosition(0, 0, 0, 8, 1, 0, 0, 2.2, 0.25, 0.7, 0.0, 0.4);
    const p2 = evaluateBallisticGrainPosition(0, 0, 0, 8, 1, 0, 0, 2.2, 0.25, 0.7, 0.0, 0.4);
    expect(p1).toEqual(p2);

    const pEarly = evaluateBallisticGrainPosition(0, 0, 0, 8, 1, 0, 0, 2.2, 0.25, 0.7, 0.0, 0.2);
    const pMid = evaluateBallisticGrainPosition(0, 0, 0, 8, 1, 0, 0, 2.2, 0.25, 0.7, 0.0, 0.7);
    const pLate = evaluateBallisticGrainPosition(0, 0, 0, 8, 1, 0, 0, 2.2, 0.25, 0.7, 0.0, 2.1);
    expect(pMid[1]).toBeGreaterThan(pEarly[1]);
    expect(pLate[1]).toBeLessThan(pMid[1]);

    // Wind drift shifts particle along worldConfig.wind.dir.
    const noWind = evaluateBallisticGrainPosition(0, 0, 0, 8, 1, 0, 0, 2.2, 0.25, 0.7, 0.0, 1.0, 1, 0, 0);
    const strongWind = evaluateBallisticGrainPosition(0, 0, 0, 8, 1, 0, 0, 2.2, 0.25, 0.7, 0.0, 1.0, 1, 0, 15);
    expect(strongWind[0]).toBeGreaterThan(noWind[0]);

    // Thumper grains launch slower/lower than worm breach grains.
    const wormPeak = evaluateBallisticGrainPosition(0, 0, 0, 6, 1, 0, 0, 2.2, 0.1, 0.8, 0.0, 0.45);
    const thumperPeak = evaluateBallisticGrainPosition(0, 0, 0, 6, 1, 1, 0, 2.2, 0.1, 0.8, 0.0, 0.45);
    expect(wormPeak[1]).toBeGreaterThan(thumperPeak[1]);
  });

  it('produces deterministic scripted sand lab fixtures and smooth worm paths', () => {
    const f1 = buildSandLabFixtures(3037);
    const f2 = buildSandLabFixtures(3037);
    const f3 = buildSandLabFixtures(44);
    expect(f1).toEqual(f2);
    expect(f1.wormPoints).not.toEqual(f3.wormPoints);

    const start = sampleWormPath(f1.wormPoints, 0);
    const end = sampleWormPath(f1.wormPoints, 1);
    expect(start[0]).toBeCloseTo(f1.wormPoints[0]?.[0] ?? 0, 5);
    expect(end[0]).toBeCloseTo(f1.wormPoints[f1.wormPoints.length - 1]?.[0] ?? 0, 5);
  });
});

describe('draw-call budget (<= 3 total) and shader hygiene', () => {
  it('emits at most 3 draw calls for SandGrains + DustPlume + TremorRidge across all tiers', () => {
    const buffer = createDisturbanceBuffer(16);
    const fixture = buildSandLabFixtures(3037);
    populateSandLabDisturbances(buffer, fixture, 0.42);
    const env = createDefaultWorldEnv();

    for (const tier of qualityTierOrder) {
      const grains = createSandGrainsResources(tier, 3037);
      const plume = createDustPlumeResources(tier, 3037);
      const ridge = createTremorRidgeResources(tier);

      const emitterPool = createSandEmitterPool(worldConfig.sand.maxEmitters);
      const wormPool = createSandEmitterPool(worldConfig.sand.maxRidges);
      syncSandEmittersFromDisturbances(emitterPool, buffer, 1.5, true);
      syncSandEmittersFromDisturbances(wormPool, buffer, 1.5, false);

      const root = new Group();
      root.add(grains.mesh, plume.mesh, ridge.mesh);

      // Active state: exactly 1 call each, 3 total.
      grains.update(emitterPool, 1.5, env.wind.dir[0], env.wind.dir[1], env.wind.speed, env.sun.dir, 0.1, 20000);
      plume.update(emitterPool, 1.5, env.wind.dir[0], env.wind.dir[1], env.wind.speed, env.sun.dir, env.sun.intensity, 0.1, 20000);
      ridge.update(wormPool, 1.5, env.sun.dir, 0.1, 20000);

      expect(countThreeDrawCalls(grains.mesh)).toBe(1);
      expect(countThreeDrawCalls(plume.mesh)).toBe(1);
      expect(countThreeDrawCalls(ridge.mesh)).toBe(1);
      expect(countThreeDrawCalls(root)).toBe(3);
      expect(countThreeDrawCalls(root)).toBeLessThanOrEqual(worldConfig.sand.budgetMaxDrawCalls);

      // Empty disturbance buffer -> 0 draw calls.
      const emptyBuf = createDisturbanceBuffer(4);
      syncSandEmittersFromDisturbances(emitterPool, emptyBuf, 2.0, true);
      syncSandEmittersFromDisturbances(wormPool, emptyBuf, 2.0, false);
      grains.update(emitterPool, 2.0, 1, 0, 5, env.sun.dir, 0.1, 20000);
      plume.update(emitterPool, 2.0, 1, 0, 5, env.sun.dir, 3.1, 0.1, 20000);
      ridge.update(wormPool, 2.0, env.sun.dir, 0.1, 20000);
      expect(countThreeDrawCalls(root)).toBe(0);

      // Thumper only -> grains + plume active (2 calls), tremor ridge inactive (0 calls).
      const thumperOnly = createDisturbanceBuffer(4);
      pushDisturbance(thumperOnly, 'only-t', 0, 0, 6, 0.9, 'thumper');
      syncSandEmittersFromDisturbances(emitterPool, thumperOnly, 2.5, true);
      syncSandEmittersFromDisturbances(wormPool, thumperOnly, 2.5, false);
      grains.update(emitterPool, 2.5, 1, 0, 5, env.sun.dir, 0.1, 20000);
      plume.update(emitterPool, 2.5, 1, 0, 5, env.sun.dir, 3.1, 0.1, 20000);
      ridge.update(wormPool, 2.5, env.sun.dir, 0.1, 20000);
      expect(countThreeDrawCalls(ridge.mesh)).toBe(0);
      expect(countThreeDrawCalls(root)).toBe(2);

      grains.dispose();
      plume.dispose();
      ridge.dispose();
      disposeObject3DTree(root);
    }
  });

  it('chains applySandDisturbance cleanly onto existing onBeforeCompile and restores on dispose', () => {
    const material = new MeshStandardMaterial();
    let prevCalled = false;
    const prevHook: MeshStandardMaterial['onBeforeCompile'] = () => {
      prevCalled = true;
    };
    const prevKey = () => 'custom-base';
    material.onBeforeCompile = prevHook;
    material.customProgramCacheKey = prevKey;

    const disturbanceRef = { current: createDisturbanceBuffer(8) };
    pushDisturbance(disturbanceRef.current, 'w0', 1, 2, 9, 0.9, 'worm');
    const envRef = { current: createDefaultWorldEnv() };

    const handle = applySandDisturbance({ material, disturbanceRef, envRef, qualityTier: 'high' });
    expect(material.customProgramCacheKey()).toContain('custom-base');
    expect(material.customProgramCacheKey()).toContain('arrakis-sand-disturbance-v1');

    const fakeShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <normal_fragment_maps>',
    };
    material.onBeforeCompile(fakeShader as never, {} as never);
    expect(prevCalled).toBe(true);
    expect(fakeShader.vertexShader).toContain('sandDisturbanceHeight');
    expect(fakeShader.fragmentShader).toContain('sandDisturbanceGrad');
    expect(fakeShader.uniforms.uDisturbanceCount?.value).toBe(1);

    handle.dispose();
    expect(material.onBeforeCompile).toBe(prevHook);
    expect(material.customProgramCacheKey).toBe(prevKey);
    material.dispose();
  });

  it('verifies GLSL chunk bounds, distance early-out, and balanced braces', () => {
    expect(SAND_DISTURBANCE_GLSL_CHUNK).toContain('MAX_SAND_DISTURBANCES');
    expect(SAND_DISTURBANCE_GLSL_CHUNK).toContain('if (distSq >= posRad.w) return 0.0;');
    expect(SAND_DISTURBANCE_GLSL_CHUNK).toContain('if (kindCode > 2.5) return 0.0;');
    expect(SAND_DISTURBANCE_GLSL_CHUNK).toContain('sandSoftClamp');

    const uniforms = createSandDisturbanceUniforms();
    expect(uniforms.uDisturbancePosRad.value.length).toBe(MAX_SAND_DISTURBANCES);
    expect(uniforms.uDisturbanceMeta.value.length).toBe(MAX_SAND_DISTURBANCES);

    const open = (SAND_DISTURBANCE_GLSL_CHUNK.match(/\{/g) ?? []).length;
    const close = (SAND_DISTURBANCE_GLSL_CHUNK.match(/\}/g) ?? []).length;
    expect(open).toBe(close);
  });

  it('registers sand.lab.tsx in labRegistry', () => {
    expect(labEntries.some((entry) => entry.id === 'sand')).toBe(true);
  });

  it('contains zero color literals, Math.random, or store/Snapshot imports in W3 sand files', () => {
    const files = collectSandSourceFiles();
    expect(files.length).toBeGreaterThanOrEqual(7);

    const violations: string[] = [];
    for (const file of files) {
      const rel = path.relative(rootDir, file);
      const content = fs.readFileSync(file, 'utf8');
      const codeOnly = content
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      if (HEX_COLOR_RE.test(content)) violations.push(`${rel}: hex literal`);
      HEX_COLOR_RE.lastIndex = 0;
      if (FUNC_COLOR_RE.test(content)) violations.push(`${rel}: functional color literal`);
      FUNC_COLOR_RE.lastIndex = 0;
      if (/Math\.random\s*\(/.test(codeOnly)) violations.push(`${rel}: Math.random`);
      if (/from\s+['"][^'"]*api\/types['"]/.test(codeOnly)) violations.push(`${rel}: imports api/types`);
      if (/from\s+['"][^'"]*store['"]/.test(codeOnly)) violations.push(`${rel}: imports store`);
    }
    expect(violations).toEqual([]);
  });
});
