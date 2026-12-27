import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { qualityConfig, qualityTierOrder } from '../config/quality.config';
import {
  computeClipmapTotalSpan,
  resolveWorldCameraPreset,
  worldCameraPresetIds,
  worldConfig,
} from '../config/world.config';
import { theme } from '../theme/theme';

describe('world.config.ts validation', () => {
  it('contains zero color literals (AGENTS.md F1)', () => {
    const filePath = path.resolve(__dirname, '..', 'config', 'world.config.ts');
    const source = fs.readFileSync(filePath, 'utf8');
    expect(source).not.toMatch(/#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/);
    expect(source).not.toMatch(/\b(?:rgba?|hsla?)\s*\(/i);
  });

  it('keys per-tier settings by the existing QualityTierName values', () => {
    const configTierKeys = Object.keys(worldConfig.tiers).sort();
    const expectedTierKeys = [...qualityTierOrder].sort();
    expect(configTierKeys).toEqual(expectedTierKeys);

    for (const tier of qualityTierOrder) {
      const cfg = worldConfig.tiers[tier];
      expect(cfg.clipmap.ringCount).toBeGreaterThanOrEqual(4);
      expect(cfg.clipmap.baseSize).toBe(worldConfig.region.size);
      expect(cfg.clipmap.segments).toBeGreaterThanOrEqual(16);
      expect(cfg.clipmap.ringScale).toBeGreaterThan(1);
      expect(cfg.softShadowSteps).toBeGreaterThanOrEqual(1);
      expect(cfg.particleCount).toBe(qualityConfig[tier].particles);
      expect(cfg.skySegments).toBeGreaterThanOrEqual(12);
      expect(cfg.envMapSize).toBeGreaterThanOrEqual(32);

      // Even the lowest tier clipmap span must exceed max camera distance.
      expect(computeClipmapTotalSpan(cfg.clipmap)).toBeGreaterThanOrEqual(
        worldConfig.camera.maxDistance,
      );
    }

    // High tier should offer strictly higher fidelity than low tier.
    expect(worldConfig.tiers.high.clipmap.ringCount).toBeGreaterThan(
      worldConfig.tiers.low.clipmap.ringCount,
    );
    expect(worldConfig.tiers.high.clipmap.segments).toBeGreaterThan(
      worldConfig.tiers.low.clipmap.segments,
    );
    expect(worldConfig.tiers.high.softShadowSteps).toBeGreaterThan(
      worldConfig.tiers.low.softShadowSteps,
    );
    expect(worldConfig.tiers.high.ssao).toBe(true);
    expect(worldConfig.tiers.low.ssao).toBe(false);
    expect(worldConfig.tiers.high.godrays).toBe(true);
    expect(worldConfig.tiers.low.godrays).toBe(false);
  });

  it('configures valid region scale, dune params, and detailAmp cap', () => {
    expect(worldConfig.enabled).toBe(true);
    expect(worldConfig.useLegacyTerrain).toBe(false);
    expect(worldConfig.region.size).toBe(64);
    expect(worldConfig.region.unitMeters).toBeGreaterThan(0);

    expect(worldConfig.dunes.wavelength).toBeGreaterThan(0);
    expect(worldConfig.dunes.amplitude).toBeGreaterThan(0);
    expect(worldConfig.dunes.windAnisotropy).toBeGreaterThanOrEqual(1);
    expect(worldConfig.dunes.domainWarp).toBeGreaterThanOrEqual(0);
    expect(worldConfig.dunes.domainWarp).toBeLessThanOrEqual(1);

    expect(worldConfig.detailAmp).toBeGreaterThan(0);
    expect(worldConfig.detailAmp).toBeLessThanOrEqual(worldConfig.dunes.amplitude);
    expect(worldConfig.exposure).toBeGreaterThan(0);
  });

  it('configures a normalized low golden-afternoon sun and valid wind/weather', () => {
    const [sx, sy, sz] = worldConfig.sun.dir;
    const sunLen = Math.hypot(sx, sy, sz);
    expect(sunLen).toBeCloseTo(1, 5);
    // Low golden-afternoon sun: above horizon (y > 0) and below 30 deg (y < 0.5).
    expect(sy).toBeGreaterThan(0.1);
    expect(sy).toBeLessThan(0.5);
    expect(worldConfig.sun.intensity).toBeGreaterThan(0);
    expect(theme.scene.sky[worldConfig.sun.colorToken]).toBeDefined();

    const [wx, wz] = worldConfig.wind.dir;
    expect(Math.hypot(wx, wz)).toBeCloseTo(1, 5);
    expect(worldConfig.wind.speed).toBeGreaterThan(0);

    expect(worldConfig.weather.clearVisibilityM).toBeGreaterThan(
      worldConfig.weather.stormMinVisibilityM,
    );
    expect(worldConfig.disturbance.maxSources).toBeGreaterThanOrEqual(16);
  });

  it('enforces camera limits allowing low horizon views and ~6x region maxDistance', () => {
    const { camera, region, markers } = worldConfig;
    expect(camera.minHeightAboveGround).toBeGreaterThan(0);
    expect(camera.minDistance).toBeGreaterThan(0);
    expect(camera.maxDistance).toBeGreaterThanOrEqual(region.size * 5.5);
    expect(camera.maxDistance).toBeLessThanOrEqual(region.size * 6.5);
    expect(camera.minPolarAngleRad).toBeGreaterThan(0);
    expect(camera.minPolarAngleRad).toBeLessThan(camera.maxPolarAngleRad);
    // Polar limit close to pi/2 (1.5708) allows a low horizon view.
    expect(camera.maxPolarAngleRad).toBeGreaterThanOrEqual(1.5);
    expect(camera.maxPolarAngleRad).toBeLessThan(Math.PI / 2);
    expect(camera.near).toBeGreaterThan(0);
    expect(camera.far).toBeGreaterThan(camera.maxDistance * 2);

    expect(markers.minPixelSize).toBeGreaterThan(0);
    expect(markers.fadeStartDistance).toBeGreaterThan(0);
    expect(markers.fadeEndDistance).toBeGreaterThan(markers.fadeStartDistance);
  });

  it('defines all six fixed shot presets with storm=120 and worm=150', () => {
    expect(worldCameraPresetIds).toEqual([
      'overview',
      'mid',
      'low-horizon',
      'far-out',
      'storm',
      'worm',
    ]);
    expect(worldConfig.presets.storm.defaultTick).toBe(120);
    expect(worldConfig.presets.worm.defaultTick).toBe(150);
    expect(resolveWorldCameraPreset('unknown').id).toBe('overview');
    expect(resolveWorldCameraPreset('worm').id).toBe('worm');
  });

  it('exposes all required scene token groups', () => {
    expect(Object.keys(theme.scene.sand).length).toBeGreaterThanOrEqual(4);
    expect(Object.keys(theme.scene.sky).length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(theme.scene.fog).length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(theme.scene.rim).length).toBeGreaterThanOrEqual(2);
  });
});
