import type { Material } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import type { DisturbanceBuffer, DisturbanceRef, WorldEnvRef } from '../types';

export interface ApplySandDisturbanceOptions {
  /** Material whose vertex/fragment shaders receive sand displacement and ripple uniforms. */
  material: Material;
  /** Shared fixed-capacity disturbance buffer ref mutated by `src/connect/`. */
  disturbanceRef: DisturbanceRef;
  /** Optional environment ref for wind-advected track fade / sand drift. */
  envRef?: WorldEnvRef;
  /** Optional quality tier controlling active disturbance sample budget. */
  qualityTier?: QualityTierName;
}

export interface SandDisturbanceHandle {
  /** Copies active disturbance sources into GPU uniforms inside `useFrame`. */
  update: (disturbances: DisturbanceBuffer, timeSec: number) => void;
  /** Releases any textures or shader resources created for sand disturbance. */
  dispose: () => void;
}

/**
 * Lane W3 stub: injects worm, thumper, vehicle, and storm sand disturbance into a material.
 * Final signature — W3 replaces the body without editing other lanes' folders.
 */
export function applySandDisturbance(_options: ApplySandDisturbanceOptions): SandDisturbanceHandle {
  void _options;
  return {
    update: () => undefined,
    dispose: () => undefined,
  };
}
