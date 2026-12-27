import type { QualityTierName } from '../../../config/quality.config';
import type { WorldEnvRef } from '../types';

export interface SkyDomeProps {
  /** Shared per-frame environment ref (sun direction/intensity, weather density, time). */
  envRef: WorldEnvRef;
  /** Active quality tier from `quality.config.ts`. */
  qualityTier: QualityTierName;
  /** Optional dome radius in world units (defaults to a fraction of `worldConfig.camera.far`). */
  radius?: number;
  /** Disables animated sky/dust scatter drift when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

/**
 * Lane W2 stub: procedural atmospheric sky dome with golden-afternoon Rayleigh/Mie scattering.
 * Final signature — W2 replaces the body without editing other lanes' folders.
 */
export function SkyDome(_props: SkyDomeProps): null {
  void _props;
  return null;
}
