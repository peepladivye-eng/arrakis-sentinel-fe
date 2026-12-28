import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  ShaderMaterial,
} from 'three';
import { entityMaterialConfig } from '../../config/entities.config';
import { theme } from '../../theme/theme';
import type { DisturbanceRef, WorldEnvRef } from '../world/types';
import { computeGroundedY } from './grounding';
import { createSeededRng } from './rng';
import type { HeightSampler } from './types';

export interface EntityDustTrailsProps {
  disturbanceRef: DisturbanceRef;
  envRef?: WorldEnvRef;
  gridSize?: number;
  sampleHeight?: HeightSampler;
  detailAmp?: number;
  seed?: number;
  visible?: boolean;
  reducedMotion?: boolean;
}

const DUST_TRAIL_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  varying float vAlpha;

  void main() {
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPosition.z);
    gl_PointSize = clamp(aSize * (160.0 / dist), 1.5, 22.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const DUST_TRAIL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;

  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float d = dot(p, p);
    if (d > 1.0) discard;
    float soft = pow(1.0 - d, 1.8);
    float alpha = soft * vAlpha * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function createDustBuffers(seed: number, totalCount: number, baseSize: number) {
  const rng = createSeededRng(seed);
  const positions = new Float32Array(totalCount * 3);
  const alphas = new Float32Array(totalCount);
  const sizes = new Float32Array(totalCount);
  const phaseOffsets = new Float32Array(totalCount);
  const lateralJitter = new Float32Array(totalCount);
  const heightJitter = new Float32Array(totalCount);

  for (let i = 0; i < totalCount; i += 1) {
    phaseOffsets[i] = rng();
    lateralJitter[i] = (rng() - 0.5) * 2.0;
    heightJitter[i] = 0.4 + rng() * 0.6;
    sizes[i] = baseSize;
    alphas[i] = 0;
  }

  const geometry = new BufferGeometry();
  const posAttr = new BufferAttribute(positions, 3);
  const alphaAttr = new BufferAttribute(alphas, 1);
  const sizeAttr = new BufferAttribute(sizes, 1);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aAlpha', alphaAttr);
  geometry.setAttribute('aSize', sizeAttr);
  geometry.setDrawRange(0, 0);

  return {
    geometry,
    positions,
    alphas,
    sizes,
    phaseOffsets,
    lateralJitter,
    heightJitter,
    posAttr,
    alphaAttr,
    sizeAttr,
  };
}

function createDustMaterial(dustHex: string, opacity: number) {
  return new ShaderMaterial({
    vertexShader: DUST_TRAIL_VERTEX,
    fragmentShader: DUST_TRAIL_FRAGMENT,
    uniforms: {
      uColor: { value: new Color(dustHex) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
}

/**
 * Single-draw-call subtle sand-dust trails behind moving vehicles driven by
 * `disturbanceRef` entries where `kind === 'vehicle'`.
 * Mutates pre-allocated Float32Arrays inside `useFrame` (zero allocations, F9).
 */
export function EntityDustTrails({
  disturbanceRef,
  envRef,
  gridSize = 64,
  sampleHeight,
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  seed = 4099,
  visible = true,
  reducedMotion = false,
}: EntityDustTrailsProps) {
  const sampleHeightRef = useRef<HeightSampler | undefined>(sampleHeight);
  const detailAmpRef = useRef<number>(detailAmp);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  useEffect(() => {
    sampleHeightRef.current = sampleHeight;
    detailAmpRef.current = detailAmp;
    reducedMotionRef.current = reducedMotion;
  }, [detailAmp, reducedMotion, sampleHeight]);

  const { maxVehicles, puffsPerVehicle, baseSize, opacity, driftSpeed, riseSpeed, spreadRadius, colorToken } =
    entityMaterialConfig.dustTrail;
  const totalCount = maxVehicles * puffsPerVehicle;

  const dustHex = theme.scene.rim[colorToken];

  // useState initializer runs exactly once — safe to create mutable Three.js objects here.
  const [buffers] = useState(() => createDustBuffers(seed, totalCount, baseSize));
  const [material] = useState(() => createDustMaterial(dustHex, opacity));

  // Mirror mutable objects into plain refs so frame loops can mutate
  // without touching the hook return values directly (react-hooks/immutability).
  const buffersRef = useRef<ReturnType<typeof createDustBuffers> | null>(null);
  const materialRef = useRef<ShaderMaterial | null>(null);
  useEffect(() => {
    buffersRef.current = buffers;
    materialRef.current = material;
  }, [buffers, material]);

  useEffect(() => {
    return () => {
      buffers.geometry.dispose();
      material.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((state) => {
    if (!visible) return;
    const b = buffersRef.current;
    if (!b) return;

    const buf = disturbanceRef.current;
    const wind = envRef?.current.wind;
    const wxDir = wind ? wind.dir[0] : 0.825;
    const wzDir = wind ? wind.dir[1] : 0.565;
    const windPerpX = -wzDir;
    const windPerpZ = wxDir;
    const half = gridSize * 0.5;
    const t = reducedMotionRef.current ? 0.35 : state.clock.elapsedTime;
    const sampler = sampleHeightRef.current;
    const dAmp = detailAmpRef.current;

    const { positions, alphas, sizes, phaseOffsets, lateralJitter, heightJitter } = b;
    let outIdx = 0;

    for (let i = 0; i < buf.count && outIdx < totalCount; i += 1) {
      const src = buf.items[i];
      if (!src || src.kind !== 'vehicle' || src.strength <= 0.01) continue;

      const baseY = computeGroundedY(
        sampler ? sampler(src.x + half, src.z + half) : 0,
        0.08,
        dAmp,
        0,
      );

      for (let p = 0; p < puffsPerVehicle && outIdx < totalCount; p += 1) {
        const life = ((phaseOffsets[outIdx] ?? 0) + t * 0.55) % 1;
        const lat = (lateralJitter[outIdx] ?? 0) * spreadRadius * (0.35 + life * 0.9);
        const drift = life * driftSpeed * Math.max(0.5, src.radius * 0.65);
        const rise = life * riseSpeed * (heightJitter[outIdx] ?? 1) * (0.6 + src.strength * 0.6);

        const posOffset = outIdx * 3;
        positions[posOffset] = src.x - wxDir * drift + windPerpX * lat;
        positions[posOffset + 1] = baseY + rise;
        positions[posOffset + 2] = src.z - wzDir * drift + windPerpZ * lat;

        const fadeIn = Math.min(1, life * 4.5);
        const fadeOut = 1 - life;
        alphas[outIdx] = fadeIn * fadeOut * fadeOut * Math.min(1, src.strength * 1.1);
        sizes[outIdx] = baseSize * (0.75 + life * 1.45) * (0.7 + src.strength * 0.5);
        outIdx += 1;
      }
    }

    b.geometry.setDrawRange(0, outIdx);
    if (outIdx > 0) {
      b.posAttr.needsUpdate = true;
      b.alphaAttr.needsUpdate = true;
      b.sizeAttr.needsUpdate = true;
    }
  });

  if (!visible) return null;

  return (
    <points
      geometry={buffers.geometry}
      material={material}
      frustumCulled={false}
      renderOrder={3}
      name="entity-dust-trails"
    />
  );
}
