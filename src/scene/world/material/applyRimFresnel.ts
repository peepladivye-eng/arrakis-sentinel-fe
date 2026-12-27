import type { Material } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import type { WorldEnv, WorldEnvRef } from '../types';

export interface ApplyRimFresnelOptions {
  /** Material receiving warm/cool grazing-angle rim Fresnel shading from `theme.scene.rim`. */
  material: Material;
  /** Shared per-frame environment ref providing sun direction and weather density. */
  envRef: WorldEnvRef;
  /** Optional rim strength scalar (defaults to tier/material preset). */
  intensity?: number;
  /** Optional Fresnel exponent controlling grazing falloff sharpness. */
  power?: number;
  /** Optional quality tier. */
  qualityTier?: QualityTierName;
}

export interface RimFresnelHandle {
  /** Updates rim uniforms from the latest `WorldEnv` inside `useFrame`. */
  update: (env: WorldEnv) => void;
  /** Releases any resources attached by `applyRimFresnel`. */
  dispose: () => void;
}

/**
 * Lane W1 stub: attaches sun-aware grazing Fresnel rim lighting using `theme.scene.rim`.
 * Final signature — W1 replaces the body without editing other lanes' folders.
 */
export function applyRimFresnel(_options: ApplyRimFresnelOptions): RimFresnelHandle {
  void _options;
  return {
    update: () => undefined,
    dispose: () => undefined,
  };
}
