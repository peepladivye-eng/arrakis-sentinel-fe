import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { QualityTierName } from '../../config/quality.config';
import { worldConfig } from '../../config/world.config';
import type { HeightSampler } from '../entities/types';
import { applyWorldFog, type WorldFogHandle } from './atmosphere/applyWorldFog';
import { WorldPost } from './post/WorldPost';
import { SkyDome } from './sky';
import { WORLD_TERRAIN_IS_STUB, WorldTerrain, type WorldTerrainGrids } from './terrain/WorldTerrain';
import type { DisturbanceRef, WorldEnvRef } from './types';

export interface WorldProps {
  /** 64x64 central region terrain grids. */
  grids: WorldTerrainGrids;
  /** Shared mutable environment ref (updated inside `useFrame`, zero React re-renders). */
  envRef: WorldEnvRef;
  /** Shared fixed-size disturbance ref (updated inside `useFrame`, zero React re-renders). */
  disturbanceRef: DisturbanceRef;
  /** Active quality tier from `quality.config.ts`. */
  qualityTier: QualityTierName;
  /** When true, skips mounting `WorldTerrain` so legacy terrain renders instead. */
  useLegacyTerrain?: boolean;
  /** Optional bloom override forwarded to `WorldPost`. */
  bloomEnabled?: boolean;
  /** Deterministic seed forwarded to `WorldTerrain`. */
  seed?: number;
  /** Respects prefers-reduced-motion across sky, terrain, and post stubs. */
  reducedMotion?: boolean;
  /** Optional callback providing the matching cell-space height sampler once `WorldTerrain` is live. */
  onHeightSamplerReady?: (sampler: HeightSampler) => void;
}

/**
 * Returns true when the legacy terrain must stay mounted so the viewport is never blank.
 */
export function shouldRenderLegacyTerrain(
  useLegacyTerrain: boolean = worldConfig.useLegacyTerrain,
): boolean {
  return useLegacyTerrain || WORLD_TERRAIN_IS_STUB;
}

/**
 * Presentational endless-world composer (never imports store or Snapshot, AGENTS.md S2).
 * Composes W1 (WorldTerrain), W2 (SkyDome, applyWorldFog, WorldPost), and receives W3's
 * `disturbanceRef` to forward into terrain and sand helpers.
 */
export function World({
  grids,
  envRef,
  disturbanceRef,
  qualityTier,
  useLegacyTerrain = worldConfig.useLegacyTerrain,
  bloomEnabled,
  seed,
  reducedMotion = false,
  onHeightSamplerReady,
}: WorldProps) {
  const { scene } = useThree();
  const fogHandleRef = useRef<WorldFogHandle | null>(null);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const handle = applyWorldFog({
      scene,
      envRef,
      qualityTier,
    });
    fogHandleRef.current = handle;
    return () => {
      fogHandleRef.current = null;
      handle.dispose();
    };
  }, [scene, envRef, qualityTier]);

  // Per-frame environment clock & fog update through refs — zero React re-renders (F9).
  useFrame((state) => {
    envRef.current.timeSec = reducedMotionRef.current ? 0 : state.clock.elapsedTime;
    fogHandleRef.current?.update(envRef.current);
  });

  const mountWorldTerrain = !useLegacyTerrain && !WORLD_TERRAIN_IS_STUB;

  return (
    <group name="arrakis-world">
      <SkyDome envRef={envRef} qualityTier={qualityTier} reducedMotion={reducedMotion} />
      {mountWorldTerrain ? (
        <WorldTerrain
          grids={grids}
          envRef={envRef}
          disturbanceRef={disturbanceRef}
          qualityTier={qualityTier}
          seed={seed}
          reducedMotion={reducedMotion}
          onHeightSamplerReady={onHeightSamplerReady}
        />
      ) : null}
      <WorldPost
        envRef={envRef}
        qualityTier={qualityTier}
        bloomEnabled={bloomEnabled}
        reducedMotion={reducedMotion}
      />
    </group>
  );
}
