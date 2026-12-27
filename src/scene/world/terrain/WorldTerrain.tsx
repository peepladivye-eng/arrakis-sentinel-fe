import type { QualityTierName } from '../../../config/quality.config';
import type { HeightSampler } from '../../entities/types';
import type { DisturbanceRef, WorldEnvRef } from '../types';

/**
 * Remains `true` while `WorldTerrain` is a no-op stub so `World` and
 * `SentinelSceneRoot` keep rendering the legacy terrain instead of a blank scene.
 * Lane W1 flips this to `false` when the clipmap terrain implementation lands.
 */
export const WORLD_TERRAIN_IS_STUB = true;

export interface WorldTerrainGrids {
  heights: Float32Array;
  dune: Float32Array;
  rock: Float32Array;
  spice: Float32Array;
}

export interface WorldTerrainProps {
  /** Static 64x64 world data grids for the central playable region. */
  grids: WorldTerrainGrids;
  /** Shared per-frame environment ref (sun, wind, weather, time). */
  envRef: WorldEnvRef;
  /** Shared fixed-capacity disturbance ref (worm, thumper, vehicle, storm). */
  disturbanceRef: DisturbanceRef;
  /** Active quality tier controlling clipmap ring count and segments. */
  qualityTier: QualityTierName;
  /** Deterministic world seed for endless out-of-region dune extension. */
  seed?: number;
  receiveShadow?: boolean;
  castShadow?: boolean;
  reducedMotion?: boolean;
  /** Optional callback providing the matching cell-space height sampler once ready. */
  onHeightSamplerReady?: (sampler: HeightSampler) => void;
}

/**
 * Lane W1 stub: clipmap endless desert terrain combining the 64x64 region data grids
 * with seamless procedural dune extension driven by `worldConfig.dunes`.
 * Final signature — W1 replaces the body without editing other lanes' folders.
 */
export function WorldTerrain(_props: WorldTerrainProps): null {
  void _props;
  return null;
}
