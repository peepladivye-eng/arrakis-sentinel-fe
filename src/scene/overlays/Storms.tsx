import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
} from 'three';
import { overlayConfig } from '../../config/entities.config';
import { qualityConfig, type QualityTierName } from '../../config/quality.config';
import { getSceneColor } from '../scene.config';
import { DEFAULT_GRID_SIZE, packGridToUint8 } from '../entities/coords';
import { createSeededRng } from '../entities/rng';
import type { ScalarGrid } from '../entities/types';

export interface StormsProps {
  stormGrid: ScalarGrid;
  qualityTier?: QualityTierName;
  gridSize?: number;
  seed?: number;
  wind?: [number, number];
  visible?: boolean;
  reducedMotion?: boolean;
}

const STORM_VERTEX = /* glsl */ `
  attribute float aPhase;
  attribute float aScale;
  attribute float aHeight;

  uniform sampler2D uStormTex;
  uniform float uTime;
  uniform float uGridSize;
  uniform float uMaxHeight;
  uniform float uMinIntensity;
  uniform float uPointSize;
  uniform float uDriftSpeed;
  uniform float uSwirlStrength;
  uniform float uReducedMotion;
  uniform vec2 uWind;

  varying float vIntensity;
  varying float vAlpha;

  void main() {
    float motion = 1.0 - uReducedMotion;
    vec2 drift = uWind * uTime * uDriftSpeed * motion;
    vec2 swirl = vec2(
      sin(uTime * 1.1 + aPhase * 6.2831853),
      cos(uTime * 0.9 + aPhase * 6.2831853)
    ) * uSwirlStrength * motion;

    float halfSize = uGridSize * 0.5;
    vec2 wrapped = mod(position.xz + halfSize + drift + swirl, uGridSize) - halfSize;
    vec2 uv = vec2((wrapped.x + halfSize) / uGridSize, 1.0 - (wrapped.y + halfSize) / uGridSize);

    float intensity = texture2D(uStormTex, uv).r;
    vIntensity = intensity;

    float activeMask = smoothstep(uMinIntensity, uMinIntensity + 0.25, intensity);
    float bob = sin(uTime * 1.8 + aPhase * 12.566) * 0.35 * motion;
    float py = aHeight * uMaxHeight * (0.35 + intensity * 0.65) + 0.25 + bob;

    vAlpha = activeMask * (0.28 + intensity * 0.58);

    vec4 mvPosition = modelViewMatrix * vec4(wrapped.x, py, wrapped.y, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float sizeFactor = aScale * (0.7 + intensity * 1.4) * activeMask;
    gl_PointSize = sizeFactor * uPointSize * (45.0 / max(8.0, -mvPosition.z));
  }
`;

const STORM_FRAGMENT = /* glsl */ `
  uniform vec3 uColorDust;
  uniform vec3 uColorCore;

  varying float vIntensity;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.02) discard;
    vec2 c = gl_PointCoord - 0.5;
    float dist = length(c) * 2.0;
    if (dist > 1.0) discard;

    float soft = pow(1.0 - dist, 1.75);
    vec3 color = mix(uColorDust, uColorCore, smoothstep(0.35, 0.95, vIntensity));
    gl_FragColor = vec4(color, soft * vAlpha);
  }
`;

/**
 * Dust particles driven by a storm intensity grid.
 * Particle count is taken directly from qualityConfig[qualityTier].particles.
 */
export function Storms({
  stormGrid,
  qualityTier = 'high',
  gridSize = DEFAULT_GRID_SIZE,
  seed = 2027,
  wind,
  visible = true,
  reducedMotion = false,
}: StormsProps) {
  const particleCount = qualityConfig[qualityTier].particles;

  const geometry = useMemo(() => {
    const rng = createSeededRng(seed ^ 0x51a7c3);
    const positions = new Float32Array(particleCount * 3);
    const phases = new Float32Array(particleCount);
    const scales = new Float32Array(particleCount);
    const heights = new Float32Array(particleCount);
    const half = gridSize * 0.5;

    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = rng() * gridSize - half;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = rng() * gridSize - half;
      phases[i] = rng();
      scales[i] = 0.65 + rng() * 0.9;
      heights[i] = 0.1 + rng() * 0.9;
    }

    const geom = new BufferGeometry();
    geom.setAttribute('position', new BufferAttribute(positions, 3));
    geom.setAttribute('aPhase', new BufferAttribute(phases, 1));
    geom.setAttribute('aScale', new BufferAttribute(scales, 1));
    geom.setAttribute('aHeight', new BufferAttribute(heights, 1));
    return geom;
  }, [gridSize, particleCount, seed]);

  const stormTex = useMemo(() => {
    const data = new Uint8Array(gridSize * gridSize);
    const tex = new DataTexture(data, gridSize, gridSize, RedFormat, UnsignedByteType);
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }, [gridSize]);

  const material = useMemo(() => {
    const wx = wind?.[0] ?? overlayConfig.storm.defaultWind[0];
    const wy = wind?.[1] ?? overlayConfig.storm.defaultWind[1];
    return new ShaderMaterial({
      vertexShader: STORM_VERTEX,
      fragmentShader: STORM_FRAGMENT,
      uniforms: {
        uStormTex: { value: stormTex },
        uTime: { value: 0 },
        uGridSize: { value: gridSize },
        uMaxHeight: { value: overlayConfig.storm.maxHeight },
        uMinIntensity: { value: overlayConfig.storm.minIntensity },
        uPointSize: { value: overlayConfig.storm.basePointSize },
        uDriftSpeed: { value: overlayConfig.storm.driftSpeed },
        uSwirlStrength: { value: overlayConfig.storm.swirlStrength },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uWind: { value: [wx, wy] },
        uColorDust: { value: new Color(getSceneColor('text-dim')) },
        uColorCore: { value: new Color(getSceneColor('spice')) },
      },
      transparent: true,
      depthWrite: false,
    });
  }, [gridSize, stormTex]); // eslint-disable-line react-hooks/exhaustive-deps

  const stormTexRef = useRef<DataTexture | null>(null);
  const matRef = useRef<ShaderMaterial | null>(null);

  useEffect(() => {
    stormTexRef.current = stormTex;
    matRef.current = material;
    return () => {
      stormTexRef.current = null;
      matRef.current = null;
    };
  }, [material, stormTex]);

  useEffect(() => {
    const tex = stormTexRef.current;
    if (!tex) return;
    packGridToUint8(stormGrid, tex.image.data as Uint8Array);
    tex.needsUpdate = true;
  }, [stormGrid]);

  useEffect(() => {
    const mat = matRef.current;
    if (!mat) return;
    const u = mat.uniforms;
    if (u.uReducedMotion) u.uReducedMotion.value = reducedMotion ? 1 : 0;
    if (u.uWind) {
      u.uWind.value = [
        wind?.[0] ?? overlayConfig.storm.defaultWind[0],
        wind?.[1] ?? overlayConfig.storm.defaultWind[1],
      ];
    }
  }, [reducedMotion, wind]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      stormTex.dispose();
    };
  }, [geometry, material, stormTex]);

  useFrame((state) => {
    const mat = matRef.current;
    if (mat?.uniforms.uTime) {
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  if (!visible) return null;

  return <points geometry={geometry} material={material} frustumCulled={false} name="storm-particles" />;
}
