import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { applyWorldFog, type WorldFogHandle } from '../atmosphere/applyWorldFog';
import type { DisturbanceRef, WorldEnvRef, WorldHeightSampler } from '../types';
import { createDustPlumeResources } from './sandBuilders';
import {
  createSandEmitterPool,
  syncSandEmittersFromDisturbances,
} from './sandDisturbanceMath';

export interface DustPlumeProps {
  /** Shared fixed-capacity disturbance buffer ref (worms & thumpers drive breach plumes). */
  disturbanceRef: DisturbanceRef;
  /** Shared environment ref (sun direction/intensity, wind, weather fog, time). */
  envRef: WorldEnvRef;
  /** Active quality tier controlling instanced sprite count from `worldConfig.sand.tiers`. */
  qualityTier: QualityTierName;
  /** Deterministic PRNG seed (never uses `Math.random()`). */
  seed?: number;
  /** Optional world-space terrain height sampler. */
  sampleWorldHeight?: WorldHeightSampler;
  /** Freezes plume animation when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

/**
 * Instanced soft camera-facing noise sprites rising from breach points (1 draw call).
 * Sun-lit and faded by atmospheric fog; hooks into W2's `applyWorldFog` (currently a stub)
 * and keeps a local uniform-driven fog fade until W2 lands its shader injection.
 */
export function DustPlume({
  disturbanceRef,
  envRef,
  qualityTier,
  seed = worldConfig.sand.defaultSeed,
  sampleWorldHeight,
  reducedMotion = false,
}: DustPlumeProps) {
  const { scene } = useThree();
  const resources = useMemo(
    () => createDustPlumeResources(qualityTier, seed),
    [qualityTier, seed],
  );
  const emitterPool = useMemo(() => createSandEmitterPool(worldConfig.sand.maxEmitters), []);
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
    // Hooks into shared W2 fog contract. TODO(W2): drop local shader fog once applyWorldFog injects GLSL.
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
    syncSandEmittersFromDisturbances(
      emitterPool,
      disturbanceRef.current,
      t,
      true,
      sampleRef.current,
    );
    resources.update(
      emitterPool,
      t,
      env.wind.dir[0],
      env.wind.dir[1],
      env.wind.speed,
      env.sun.dir,
      env.sun.intensity,
      env.weather.density01,
      env.weather.visibilityM,
    );
  });

  return <primitive object={resources.mesh} />;
}
