import type { QualityTierName } from '../../../config/quality.config';
import type { WorldEnvRef } from '../types';

export interface WorldPostProps {
  /** Shared per-frame environment ref driving exposure/godrays/dust scatter modulation. */
  envRef: WorldEnvRef;
  /** Active quality tier controlling `ssao`, `godrays`, and bloom toggles. */
  qualityTier: QualityTierName;
  /** Optional explicit bloom toggle override. */
  bloomEnabled?: boolean;
  /** Disables animated post-fx modulation when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

/**
 * Lane W2 stub: world-space post-processing stack (exposure, optional SSAO, godrays,
 * bloom, tone mapping) configured from `worldConfig.tiers[qualityTier]`.
 * Final signature — W2 replaces the body without editing other lanes' folders.
 */
export function WorldPost(_props: WorldPostProps): null {
  void _props;
  return null;
}
