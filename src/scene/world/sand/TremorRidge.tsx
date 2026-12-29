import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { applyWorldFog, type WorldFogHandle } from '../atmosphere/applyWorldFog';
import type { DisturbanceRef, WorldEnvRef, WorldHeightSampler } from '../types';
import { createTremorRidgeResources } from './sandBuilders';
import {
  createSandEmitterPool,
  syncSandEmittersFromDisturbances,
} from './sandDisturbanceMath';

export interface TremorRidgeProps {
  /** Shared fixed-capacity disturbance buffer ref (reads `kind === 'worm'` only). */
  disturbanceRef: DisturbanceRef;
  /** Shared environment ref (sun direction, weather fog, time). */
  envRef: WorldEnvRef;
  /** Active quality tier controlling ridge mesh tessellation. */
  qualityTier: QualityTierName;
  /** Optional world-space terrain height sampler. */
  sampleWorldHeight?: WorldHeightSampler;
  /** Pauses animated crest streaks when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

/**
 * Instanced subsurface worm tremor mound with animated crest streaks (1 draw call).
 * Driven solely by `worm` disturbance sources inside `disturbanceRef`.
 */
export function TremorRidge({
  disturbanceRef,
  envRef,
  qualityTier,
  sampleWorldHeight,
  reducedMotion = false,
}: TremorRidgeProps) {
  const { scene } = useThree();
  const resources = useMemo(() => createTremorRidgeResources(qualityTier), [qualityTier]);
  const wormPool = useMemo(() => createSandEmitterPool(worldConfig.sand.maxRidges), []);
  const fogHandleRef = useRef<WorldFogHandle | null>(null);
  const sampleRef = useRef(sampleWorldHeight);
  const reducedMotionRef = useRef(reducedMotion);

  useEffect(() => {
    sampleRef.current = sampleWorldHeight;
  }, [sampleWorldHeight]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const handle = applyWorldFog({
      scene,
      envRef,
      qualityTier,
      material: resources.material,
    });
    fogHandleRef.current = handle;
    return () => {
      fogHandleRef.current = null;
      handle.dispose();
    };
  }, [scene, envRef, qualityTier, resources.material]);

  useEffect(() => {
    return () => {
      resources.dispose();
    };
  }, [resources]);

  useFrame(() => {
    const env = envRef.current;
    const t = reducedMotionRef.current ? 0 : env.timeSec;
    fogHandleRef.current?.update(env);
    // includeThumpers = false: driven solely by worm disturbance sources.
    syncSandEmittersFromDisturbances(
      wormPool,
      disturbanceRef.current,
      t,
      false,
      sampleRef.current,
    );
    resources.update(
      wormPool,
      t,
      env.sun.dir,
      env.weather.density01,
      env.weather.visibilityM,
    );
  });

  return <primitive object={resources.mesh} />;
}
