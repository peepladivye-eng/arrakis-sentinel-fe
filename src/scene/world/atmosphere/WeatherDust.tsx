import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
} from 'three';
import { worldConfig } from '../../../config/world.config';
import { getFogTokenColor, getRimTokenColor } from '../sky/colorSpace';
import type { WorldEnvRef } from '../types';
import { extractStormWallSegments } from './fogMath';

export interface WeatherDustProps {
  /** Shared per-frame environment ref containing `weather.stormField`, `wind`, and `timeSec`. */
  envRef: WorldEnvRef;
  /** Disables animated dust scrolling when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

const WEATHER_DUST_VERTEX = /* glsl */ `
  attribute float aIntensity;
  attribute float aLayer;

  uniform float uTime;
  uniform vec2 uWindDir;

  varying vec2 vUv;
  varying float vIntensity;
  varying float vLayer;

  void main() {
    vUv = uv;
    vIntensity = aIntensity;
    vLayer = aLayer;
    vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WEATHER_DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uColorBase;
  uniform vec3 uColorRim;
  uniform float uTime;
  uniform vec2 uWindDir;
  uniform float uScrollSpeed;
  uniform float uBaseOpacity;
  uniform float uMaxOpacity;

  varying vec2 vUv;
  varying float vIntensity;
  varying float vLayer;

  float wdHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float wdNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(wdHash(i + vec2(0.0, 0.0)), wdHash(i + vec2(1.0, 0.0)), u.x),
      mix(wdHash(i + vec2(0.0, 1.0)), wdHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float wdFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * wdNoise(p);
      p = p * 2.05 + vec2(3.1, -1.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 flow = vec2(uTime * uScrollSpeed * (0.8 + vLayer * 0.28), uTime * uScrollSpeed * 0.14);
    float n = wdFbm(vUv * vec2(3.2, 1.8) + flow + vec2(vLayer * 4.7, 0.0));

    // Soft feathered edges horizontally and vertically so sheets never look like hard cards.
    float edgeX = smoothstep(0.0, 0.26, vUv.x) * smoothstep(1.0, 0.74, vUv.x);
    float edgeTop = smoothstep(1.0, 0.35, vUv.y);
    float edgeBottom = smoothstep(0.0, 0.18, vUv.y);
    float mask = edgeX * edgeTop * edgeBottom * smoothstep(0.28, 0.85, n);

    float opacity = mix(uBaseOpacity, uMaxOpacity, clamp(vIntensity, 0.0, 1.0));
    float alpha = mask * opacity;
    if (alpha < 0.01) discard;

    vec3 color = mix(uColorBase, uColorRim, smoothstep(0.35, 0.95, vUv.y) * 0.65 + n * 0.2);
    gl_FragColor = vec4(color, alpha);
  }
`;

/**
 * Instanced soft-noise storm walls positioned along the active storm field edge.
 * Renders in a single draw call (`InstancedMesh`), and hides completely when the
 * storm field peak is below `worldConfig.dust.activeThreshold`.
 *
 * Draw calls: 1 when active, 0 when clear.
 */
export function WeatherDust({ envRef, reducedMotion = false }: WeatherDustProps) {
  const maxInstances = worldConfig.dust.wallCount * worldConfig.dust.layerCount;
  const meshRef = useRef<InstancedMesh | null>(null);
  const lastFieldRef = useRef<Float32Array | null>(null);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const dummy = useMemo(() => new Object3D(), []);
  const identityMat = useMemo(() => new Matrix4(), []);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const { geometry, material, intensityAttr, layerAttr } = useMemo(() => {
    const geom = new PlaneGeometry(worldConfig.dust.sheetWidth, worldConfig.dust.sheetHeight, 1, 1);
    const intensities = new Float32Array(maxInstances);
    const layers = new Float32Array(maxInstances);
    const intAttr = new InstancedBufferAttribute(intensities, 1);
    intAttr.setUsage(DynamicDrawUsage);
    const layAttr = new InstancedBufferAttribute(layers, 1);
    layAttr.setUsage(DynamicDrawUsage);
    geom.setAttribute('aIntensity', intAttr);
    geom.setAttribute('aLayer', layAttr);

    const mat = new ShaderMaterial({
      name: 'arrakis-weather-dust-material',
      vertexShader: WEATHER_DUST_VERTEX,
      fragmentShader: WEATHER_DUST_FRAGMENT,
      uniforms: {
        uColorBase: { value: getFogTokenColor(worldConfig.dust.colorToken) },
        uColorRim: { value: getRimTokenColor(worldConfig.dust.rimColorToken) },
        uTime: { value: 0 },
        uWindDir: { value: new Vector2(worldConfig.wind.dir[0], worldConfig.wind.dir[1]) },
        uScrollSpeed: { value: worldConfig.dust.scrollSpeed },
        uBaseOpacity: { value: worldConfig.dust.baseOpacity },
        uMaxOpacity: { value: worldConfig.dust.maxOpacity },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    });
    mat.userData.skipWorldFog = true;

    return {
      geometry: geom,
      material: mat,
      intensityAttr: intAttr,
      layerAttr: layAttr,
    };
  }, [maxInstances]);

  // Store mutable Three.js objects from useMemo in refs so useFrame can mutate them
  // without triggering react-hooks/immutability (they never change identity here).
  const materialRef = useRef(material);
  const intensityAttrRef = useRef(intensityAttr);
  const layerAttrRef = useRef(layerAttr);
  useEffect(() => {
    materialRef.current = material;
    intensityAttrRef.current = intensityAttr;
    layerAttrRef.current = layerAttr;
  }, [material, intensityAttr, layerAttr]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const env = envRef.current;
    const mat = materialRef.current;

    const u = mat.uniforms;
    if (u.uTime) {
      u.uTime.value = reducedMotionRef.current ? 0 : env.timeSec;
    }
    if (u.uWindDir) {
      (u.uWindDir.value as Vector2).set(env.wind.dir[0], env.wind.dir[1]);
    }
    if (u.uColorBase) {
      getFogTokenColor(worldConfig.dust.colorToken, u.uColorBase.value as Color);
    }

    // Only recompute instance matrices when the storm field reference changes.
    if (env.weather.stormField !== lastFieldRef.current) {
      lastFieldRef.current = env.weather.stormField;
      const segments = extractStormWallSegments(
        env.weather.stormField,
        worldConfig.weather.gridSize,
        env.wind.dir,
      );

      if (segments.length === 0) {
        mesh.visible = false;
        mesh.count = 0;
        return;
      }

      const intAttr = intensityAttrRef.current;
      const layAttr = layerAttrRef.current;
      const count = Math.min(maxInstances, segments.length);
      for (let i = 0; i < count; i += 1) {
        const seg = segments[i];
        if (!seg) {
          mesh.setMatrixAt(i, identityMat);
          continue;
        }
        dummy.position.set(seg.x, worldConfig.dust.sheetHeight * 0.42 * seg.scaleY, seg.z);
        dummy.rotation.set(0, seg.yawRad, 0);
        dummy.scale.set(seg.scaleX, seg.scaleY, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        intAttr.setX(i, seg.intensity);
        layAttr.setX(i, seg.layerIndex);
      }

      mesh.count = count;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = true;
      intAttr.needsUpdate = true;
      layAttr.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      name="arrakis-weather-dust-walls"
      args={[geometry, material, maxInstances]}
      visible={false}
      frustumCulled={false}
      renderOrder={12}
      userData={{ skipWorldFog: true }}
    />
  );
}
