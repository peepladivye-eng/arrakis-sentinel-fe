import type { Texture, WebGLRenderer } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import type { WorldEnv } from '../types';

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
  /** Baked PMREM environment texture, or null in stub mode. */
  texture: Texture | null;
  /** Releases GPU resources allocated by `createEnvironmentMap`. */
  dispose: () => void;
}

/**
 * Lane W2 stub: bakes an IBL environment map matching the golden-afternoon sky dome.
 * Final signature — W2 replaces the body without editing other lanes' folders.
 */
export function createEnvironmentMap(_options: CreateEnvironmentMapOptions): EnvironmentMapHandle {
  void _options;
  return {
    texture: null,
    dispose: () => undefined,
  };
}
