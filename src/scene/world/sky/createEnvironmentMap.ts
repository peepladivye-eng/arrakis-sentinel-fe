import {
  Mesh,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import type { WorldEnv } from '../types';
import { createSkyMaterial } from './skyShader';

export interface CreateEnvironmentMapOptions {
  /** Active Three.js renderer used for PMREM baking. */
  renderer: WebGLRenderer;
  /** Snapshot of environment parameters at bake time. */
  env: WorldEnv;
  /** Active quality tier controlling `worldConfig.tiers[tier].envMapSize`. */
  qualityTier: QualityTierName;
  /** Optional explicit cubemap resolution override. */
  resolution?: number;
}

export interface EnvironmentMapHandle {
  /** Baked PMREM environment texture, or null if renderer cannot bake. */
  texture: Texture | null;
  /** Releases GPU resources allocated by `createEnvironmentMap`. */
  dispose: () => void;
}

export interface EnvMapBakeSnapshot {
  sunDir: [number, number, number];
  sunIntensity: number;
  density01: number;
  qualityTier: QualityTierName;
}

export function snapshotEnvForBake(env: WorldEnv, qualityTier: QualityTierName): EnvMapBakeSnapshot {
  const len = Math.hypot(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2]) || 1;
  return {
    sunDir: [env.sun.dir[0] / len, env.sun.dir[1] / len, env.sun.dir[2] / len],
    sunIntensity: env.sun.intensity,
    density01: env.weather.density01,
    qualityTier,
  };
}

/**
 * Pure angle check between two 3D direction vectors in degrees.
 */
export function sunAngleDeltaDeg(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  const la = Math.hypot(a[0], a[1], a[2]) || 1;
  const lb = Math.hypot(b[0], b[1], b[2]) || 1;
  const dot = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
  const clamped = Math.max(-1, Math.min(1, dot));
  return (Math.acos(clamped) * 180) / Math.PI;
}

/**
 * Returns true ONLY when sun angle, sun intensity, weather density, or quality tier
 * changed past the configured regeneration threshold in `worldConfig.sky`.
 * Guarantees PMREM baking never runs per frame on steady state.
 */
export function shouldRegenerateEnvironmentMap(
  prev: EnvMapBakeSnapshot | null,
  nextEnv: WorldEnv,
  qualityTier: QualityTierName,
): boolean {
  if (!prev) return true;
  if (prev.qualityTier !== qualityTier) return true;

  const angleDeg = sunAngleDeltaDeg(prev.sunDir, nextEnv.sun.dir);
  if (angleDeg >= worldConfig.sky.envMapSunAngleDegThreshold) {
    return true;
  }

  const weatherDelta = Math.abs(prev.density01 - nextEnv.weather.density01);
  if (weatherDelta >= worldConfig.sky.envMapWeatherThreshold) {
    return true;
  }

  const intensityDelta = Math.abs(prev.sunIntensity - nextEnv.sun.intensity);
  if (intensityDelta >= worldConfig.sky.envMapIntensityThreshold) {
    return true;
  }

  return false;
}

/**
 * Bakes a PMREM environment map directly from the procedural sky shader
 * so ambient lighting and PBR reflections match the sky dome and weather haze.
 */
export function createEnvironmentMap({
  renderer,
  env,
  qualityTier,
  resolution,
}: CreateEnvironmentMapOptions): EnvironmentMapHandle {
  const bakeSize = Math.max(32, Math.round(resolution ?? worldConfig.tiers[qualityTier].envMapSize));
  const envScene = new Scene();
  const geometry = new SphereGeometry(10, Math.min(32, worldConfig.tiers[qualityTier].skySegments), 16);
  const { material } = createSkyMaterial(env);
  const dome = new Mesh(geometry, material);
  dome.name = 'arrakis-pmrem-sky';
  envScene.add(dome);

  let pmrem: PMREMGenerator | null = null;
  let renderTarget: ReturnType<PMREMGenerator['fromScene']> | null = null;

  try {
    pmrem = new PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    // Use near/far enclosing the bake sphere; Three.js PMREMGenerator renders cubemap faces internally.
    renderTarget = pmrem.fromScene(envScene, 0, 0.1, 40, { size: bakeSize });
  } catch {
    renderTarget = null;
  } finally {
    geometry.dispose();
    material.dispose();
    pmrem?.dispose();
  }

  return {
    texture: renderTarget ? renderTarget.texture : null,
    dispose: () => {
      renderTarget?.dispose();
      renderTarget = null;
    },
  };
}
