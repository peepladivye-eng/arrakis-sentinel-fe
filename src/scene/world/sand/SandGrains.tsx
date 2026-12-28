import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import type { DisturbanceRef, WorldEnvRef, WorldHeightSampler } from '../types';
import { createSandGrainsResources } from './sandBuilders';
import {
  createSandEmitterPool,
  syncSandEmittersFromDisturbances,
} from './sandDisturbanceMath';

export interface SandGrainsProps {
  /** Shared fixed-capacity disturbance buffer ref (worms & thumpers drive spawns). */
  disturbanceRef: DisturbanceRef;
  /** Shared environment ref (sun direction, wind, weather, time). */
  envRef: WorldEnvRef;
  /** Active quality tier controlling instanced particle count from `worldConfig.sand.tiers`. */
  qualityTier: QualityTierName;
  /** Deterministic PRNG seed (never uses `Math.random()`). */
  seed?: number;
  /** Optional world-space terrain height sampler so spawns sit on the dune surface. */
  sampleWorldHeight?: WorldHeightSampler;
  /** Pauses particle simulation when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

/**
 * GPU-instanced ballistic sand grains (1 draw call).
 * Positions are integrated purely in the vertex shader from per-instance seeds,
 * spawn time, and active worm/thumper emitter positions (AGENTS.md F9).
 */
export function SandGrains({
  disturbanceRef,
  envRef,
  qualityTier,
  seed = worldConfig.sand.defaultSeed,
  sampleWorldHeight,
  reducedMotion = false,
}: SandGrainsProps) {
  const resources = useMemo(
    () => createSandGrainsResources(qualityTier, seed),
    [qualityTier, seed],
  );
  const emitterPool = useMemo(() => createSandEmitterPool(worldConfig.sand.maxEmitters), []);
  const sampleRef = useRef(sampleWorldHeight);
  const reducedMotionRef = useRef(reducedMotion);

  useEffect(() => {
    sampleRef.current = sampleWorldHeight;
  }, [sampleWorldHeight]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    return () => {
      resources.dispose();
    };
  }, [resources]);

  useFrame(() => {
    const env = envRef.current;
    const t = reducedMotionRef.current ? 0 : env.timeSec;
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
      env.weather.density01,
      env.weather.visibilityM,
    );
  });

  return <primitive object={resources.mesh} />;
}
