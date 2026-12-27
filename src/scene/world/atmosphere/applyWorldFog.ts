import type { Material, Scene } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import type { WorldEnv, WorldEnvRef } from '../types';

export interface ApplyWorldFogOptions {
  /** Target Three.js scene receiving atmospheric fog/aerial perspective settings. */
  scene: Scene;
  /** Shared per-frame environment ref (sun dir, weather density01, visibilityM). */
  envRef: WorldEnvRef;
  /** Active quality tier controlling `worldConfig.tiers[tier].fogQuality`. */
  qualityTier: QualityTierName;
  /** Optional custom material to patch with height/aerial-perspective fog uniforms. */
  material?: Material;
}

export interface WorldFogHandle {
  /** Syncs fog uniforms from the latest `WorldEnv` inside `useFrame` (no allocations). */
  update: (env: WorldEnv) => void;
  /** Restores/cleans up any fog hooks attached to the scene or material. */
  dispose: () => void;
}

/**
 * Lane W2 stub: applies distance + height atmospheric haze driven by `weather.density01`
 * and `weather.visibilityM`.
 * Final signature — W2 replaces the body without editing other lanes' folders.
 */
export function applyWorldFog(_options: ApplyWorldFogOptions): WorldFogHandle {
  void _options;
  return {
    update: () => undefined,
    dispose: () => undefined,
  };
}
