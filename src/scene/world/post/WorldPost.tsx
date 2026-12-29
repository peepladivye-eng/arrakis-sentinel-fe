import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Bloom,
  EffectComposer,
  GodRays,
  SMAA,
  SSAO,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import {
  HalfFloatType,
  NoToneMapping,
  type Mesh,
  type ToneMapping as ThreeToneMapping,
  type WebGLRenderer,
} from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { subscribeActiveSunProxy } from '../sky/sunProxyStore';
import type { WorldEnvRef } from '../types';
import { resolveWorldPostPlan } from './postConfig';

export interface WorldPostProps {
  /** Shared per-frame environment ref driving exposure/godrays/dust scatter modulation. */
  envRef: WorldEnvRef;
  /** Active quality tier controlling `ssao`, `godrays`, `smaa`, `vignette`, and `bloom`. */
  qualityTier: QualityTierName;
  /** Optional explicit bloom toggle override. */
  bloomEnabled?: boolean;
  /** Disables animated post-fx modulation when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

/**
 * World post-processing stack powered by pmndrs `postprocessing` via `@react-three/postprocessing`.
 *
 * Colour / tone-mapping invariant:
 * - Forces `gl.toneMapping = NoToneMapping` so WebGL never tone-maps during the scene render pass.
 * - Sets `gl.toneMappingExposure = worldConfig.post.exposure`.
 * - Runs `<ToneMapping mode={ToneMappingMode.ACES_FILMIC} />` strictly LAST so tone mapping
 *   happens exactly once on the HDR linear `HalfFloatType` buffer.
 */
export function WorldPost({
  envRef,
  qualityTier,
  bloomEnabled,
  reducedMotion = false,
}: WorldPostProps) {
  const { gl } = useThree();

  // Hold the WebGLRenderer in a ref so we can imperatively mutate toneMapping/exposure
  // in useEffect/useFrame without violating react-hooks/immutability.
  const glRef = useRef<WebGLRenderer>(gl);
  useEffect(() => {
    glRef.current = gl;
  }, [gl]);

  const [sunProxy, setSunProxy] = useState<Mesh | null>(null);
  const prevToneRef = useRef<{ mapping: ThreeToneMapping; exposure: number } | null>(null);
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    return subscribeActiveSunProxy((mesh) => {
      setSunProxy(mesh);
    });
  }, []);

  const plan = useMemo(
    () => resolveWorldPostPlan(qualityTier, bloomEnabled, sunProxy !== null),
    [qualityTier, bloomEnabled, sunProxy],
  );

  // Enforce single ACES Filmic tone-mapping step inside the composer, never on the renderer.
  // Access gl through the stable ref to satisfy react-hooks/immutability.
  useEffect(() => {
    const renderer = glRef.current;
    if (prevToneRef.current === null) {
      prevToneRef.current = {
        mapping: renderer.toneMapping,
        exposure: renderer.toneMappingExposure,
      };
    }
    renderer.toneMapping = NoToneMapping;
    renderer.toneMappingExposure = plan.exposure;

    return () => {
      if (prevToneRef.current !== null) {
        const r = glRef.current;
        r.toneMapping = prevToneRef.current.mapping;
        r.toneMappingExposure = prevToneRef.current.exposure;
        prevToneRef.current = null;
      }
    };
  }, [plan.exposure]);

  // Subtle exposure compensation during dense storms through ref (zero React re-renders, F9).
  useFrame(() => {
    const renderer = glRef.current;
    if (renderer.toneMapping !== NoToneMapping) {
      renderer.toneMapping = NoToneMapping;
    }
    const baseExp = worldConfig.post.exposure;
    if (reducedMotionRef.current) {
      renderer.toneMappingExposure = baseExp;
      return;
    }
    const stormLift = Math.max(0, Math.min(1, envRef.current.weather.density01)) * 0.06;
    renderer.toneMappingExposure = baseExp + stormLift;
  });

  const post = worldConfig.post;
  const useSsao = plan.effects.includes('ssao');
  const useGodRays = plan.effects.includes('godrays') && sunProxy !== null;
  const useBloom = plan.effects.includes('bloom');
  const useSmaa = plan.effects.includes('smaa');
  const useVignette = plan.effects.includes('vignette');

  const effects = [
    useSsao ? (
      <SSAO
        key="ssao"
        blendFunction={BlendFunction.MULTIPLY}
        samples={post.ssaoSamples}
        rings={post.ssaoRings}
        radius={post.ssaoRadius}
        intensity={post.ssaoIntensity}
        luminanceInfluence={post.ssaoLuminanceInfluence}
        color={null}
      />
    ) : null,
    useGodRays && sunProxy ? (
      <GodRays
        key="godrays"
        sun={sunProxy}
        blendFunction={BlendFunction.SCREEN}
        samples={post.godRaysSamples}
        density={post.godRaysDensity}
        decay={post.godRaysDecay}
        weight={post.godRaysWeight}
        exposure={post.godRaysExposure}
        clampMax={post.godRaysClampMax}
        blur
      />
    ) : null,
    useBloom ? (
      <Bloom
        key="bloom"
        mipmapBlur={post.bloomMipmapBlur}
        luminanceThreshold={post.bloomThreshold}
        luminanceSmoothing={post.bloomSmoothing}
        intensity={post.bloomIntensity}
      />
    ) : null,
    useSmaa ? <SMAA key="smaa" /> : null,
    useVignette ? (
      <Vignette
        key="vignette"
        eskil={false}
        offset={post.vignetteOffset}
        darkness={post.vignetteDarkness}
      />
    ) : null,
    <ToneMapping key="tonemapping" mode={ToneMappingMode.ACES_FILMIC} />,
  ].filter((node): node is NonNullable<typeof node> => node !== null);

  return (
    <EffectComposer
      multisampling={plan.multisampling}
      frameBufferType={HalfFloatType}
      enableNormalPass={plan.enableNormalPass}
      renderPriority={plan.renderPriority}
    >
      {effects}
    </EffectComposer>
  );
}
