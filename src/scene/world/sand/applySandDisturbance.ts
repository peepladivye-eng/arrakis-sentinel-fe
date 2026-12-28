import { Vector2, Vector4, type Material } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import type { DisturbanceBuffer, DisturbanceRef, WorldEnvRef } from '../types';
import {
  createSandHeadingTracker,
  MAX_SAND_DISTURBANCES,
  packDisturbanceUniforms,
  resolveDisturbanceCap,
} from './sandDisturbanceMath';

export interface ApplySandDisturbanceOptions {
  /** Material whose vertex/fragment shaders receive sand displacement and ripple uniforms. */
  material: Material;
  /** Shared fixed-capacity disturbance buffer ref mutated by `src/connect/`. */
  disturbanceRef: DisturbanceRef;
  /** Optional environment ref for wind-advected track fade / sand drift. */
  envRef?: WorldEnvRef;
  /** Optional quality tier controlling active disturbance sample budget. */
  qualityTier?: QualityTierName;
}

export interface SandDisturbanceHandle {
  /** Copies active disturbance sources into GPU uniforms inside `useFrame`. */
  update: (disturbances: DisturbanceBuffer, timeSec: number) => void;
  /** Releases any textures or shader resources created for sand disturbance. */
  dispose: () => void;
}

export interface SandDisturbanceUniforms {
  [key: string]: { value: unknown };
  uDisturbancePosRad: { value: Vector4[] };
  uDisturbanceMeta: { value: Vector4[] };
  uDisturbanceCount: { value: number };
  uDisturbanceTime: { value: number };
  uDisturbanceMaxHeight: { value: number };
  uDisturbanceEpsilon: { value: number };
  uDisturbanceWindDir: { value: Vector2 };
  uDisturbanceWindSpeed: { value: number };
  uDisturbanceWormParams: { value: Vector4 };
  uDisturbanceWormShape: { value: Vector4 };
  uDisturbanceThumperParams: { value: Vector4 };
  uDisturbanceVehicleParams: { value: Vector4 };
}

export function createSandDisturbanceUniforms(): SandDisturbanceUniforms {
  const { kinds, maxHeight, normalEpsilon } = worldConfig.sand;
  const posRad: Vector4[] = Array.from(
    { length: MAX_SAND_DISTURBANCES },
    () => new Vector4(0, 0, 0.001, 0),
  );
  const meta: Vector4[] = Array.from(
    { length: MAX_SAND_DISTURBANCES },
    () => new Vector4(0, 3, 0, 0),
  );

  return {
    uDisturbancePosRad: { value: posRad },
    uDisturbanceMeta: { value: meta },
    uDisturbanceCount: { value: 0 },
    uDisturbanceTime: { value: 0 },
    uDisturbanceMaxHeight: { value: maxHeight },
    uDisturbanceEpsilon: { value: normalEpsilon },
    uDisturbanceWindDir: {
      value: new Vector2(worldConfig.wind.dir[0], worldConfig.wind.dir[1]),
    },
    uDisturbanceWindSpeed: { value: worldConfig.wind.speed },
    uDisturbanceWormParams: {
      value: new Vector4(
        kinds.worm.heightScale,
        kinds.worm.speed,
        kinds.worm.moundWeight,
        kinds.worm.cascadeAmp,
      ),
    },
    uDisturbanceWormShape: {
      value: new Vector4(kinds.worm.craterDepth, kinds.worm.rimHeight, 0, 0),
    },
    uDisturbanceThumperParams: {
      value: new Vector4(
        kinds.thumper.heightScale,
        kinds.thumper.speed,
        kinds.thumper.ringFrequency,
        kinds.thumper.decay,
      ),
    },
    uDisturbanceVehicleParams: {
      value: new Vector4(
        kinds.vehicle.heightScale,
        kinds.vehicle.speed,
        kinds.vehicle.grooveDepth,
        kinds.vehicle.bermHeight,
      ),
    },
  };
}

/**
 * Shared GLSL chunk for vertex displacement and fragment normal perturbation.
 * Loop bound is strictly capped at MAX_SAND_DISTURBANCES with per-source distance early-out.
 */
export const SAND_DISTURBANCE_GLSL_CHUNK = /* glsl */ `
#ifndef ARRAKIS_SAND_DISTURBANCE_GLSL
#define ARRAKIS_SAND_DISTURBANCE_GLSL
#define MAX_SAND_DISTURBANCES ${MAX_SAND_DISTURBANCES}

uniform vec4 uDisturbancePosRad[MAX_SAND_DISTURBANCES];
uniform vec4 uDisturbanceMeta[MAX_SAND_DISTURBANCES];
uniform int uDisturbanceCount;
uniform float uDisturbanceTime;
uniform float uDisturbanceMaxHeight;
uniform float uDisturbanceEpsilon;
uniform vec2 uDisturbanceWindDir;
uniform float uDisturbanceWindSpeed;
uniform vec4 uDisturbanceWormParams;
uniform vec4 uDisturbanceWormShape;
uniform vec4 uDisturbanceThumperParams;
uniform vec4 uDisturbanceVehicleParams;

float sandSoftClamp(float v, float maxAbs) {
  return (v * maxAbs) / (maxAbs + abs(v));
}

float sandSingleDisturbance(vec2 worldXZ, vec4 posRad, vec4 meta, float timeSec) {
  float kindCode = meta.y;
  if (kindCode > 2.5) return 0.0; // storm = none

  vec2 d = worldXZ - posRad.xy;
  float distSq = dot(d, d);
  if (distSq >= posRad.w) return 0.0; // distance early-out

  float strength = meta.x;
  if (strength <= 0.0001) return 0.0;

  float invR = 1.0 / max(posRad.z, 0.001);
  float dist = sqrt(distSq);
  float u = dist * invR;
  float env = 1.0 - smoothstep(0.62, 1.0, u);
  if (env <= 0.0) return 0.0;

  vec2 rel = d * invR;
  float heading = meta.z;
  float phase = meta.w;
  vec2 dir = vec2(cos(heading), sin(heading));
  float along = rel.x * dir.x + rel.y * dir.y;
  float across = -rel.x * dir.y + rel.y * dir.x;

  if (kindCode < 0.5) {
    // worm: travelling mound ridge + flowing crater ring + cascading side waves
    float heightScale = uDisturbanceWormParams.x;
    float speed = uDisturbanceWormParams.y;
    float moundWeight = uDisturbanceWormParams.z;
    float cascadeAmp = uDisturbanceWormParams.w;
    float craterDepth = uDisturbanceWormShape.x;
    float rimHeight = uDisturbanceWormShape.y;

    float mound = exp(-(across * across * 3.8 + (along - 0.08) * (along - 0.08) * 1.4)) * moundWeight;
    float ringPhase = fract(timeSec * speed * 0.22 + phase);
    float ringWave = sin((u - ringPhase) * 12.0) * 0.5 + 0.5;
    float craterInner = -exp(-pow((u - 0.22) * 5.2, 2.0)) * craterDepth;
    float craterRim = exp(-pow((u - 0.48) * 4.8, 2.0)) * rimHeight * (0.72 + 0.28 * ringWave);
    float absAcross = abs(across);
    float cascade = sin(absAcross * 16.0 - timeSec * speed * 3.5 + along * 5.0)
      * exp(-absAcross * 2.4)
      * smoothstep(0.08, 0.35, absAcross)
      * cascadeAmp;
    return (mound + craterInner + craterRim + cascade) * env * strength * heightScale;
  }

  if (kindCode < 1.5) {
    // thumper: concentric radial ripple rings
    float heightScale = uDisturbanceThumperParams.x;
    float speed = uDisturbanceThumperParams.y;
    float ringFreq = uDisturbanceThumperParams.z;
    float decay = uDisturbanceThumperParams.w;

    float wave = sin(u * ringFreq - timeSec * speed * 6.2831853 + phase * 6.2831853);
    float damping = exp(-u * decay) * env;
    float centerDimple = -exp(-u * u * 18.0) * 0.35;
    return (wave * 0.7 + centerDimple) * damping * strength * heightScale;
  }

  // vehicle: faint dual-track wake groove
  float heightScale = uDisturbanceVehicleParams.x;
  float grooveDepth = uDisturbanceVehicleParams.z;
  float bermHeight = uDisturbanceVehicleParams.w;
  float behindMask = smoothstep(0.2, -0.05, along) * (1.0 - smoothstep(-0.45, -1.0, along));
  float absAcross = abs(across);
  float trackOffset = absAcross - 0.22;
  float groove = -exp(-trackOffset * trackOffset * 42.0) * grooveDepth;
  float bermOffset = absAcross - 0.38;
  float berm = exp(-bermOffset * bermOffset * 32.0) * bermHeight;
  return (groove + berm) * behindMask * env * strength * heightScale;
}

float sandDisturbanceHeight(vec2 worldXZ, float timeSec) {
  if (uDisturbanceCount <= 0) return 0.0;
  float total = 0.0;
  for (int i = 0; i < MAX_SAND_DISTURBANCES; i++) {
    if (i >= uDisturbanceCount) break;
    total += sandSingleDisturbance(worldXZ, uDisturbancePosRad[i], uDisturbanceMeta[i], timeSec);
  }
  return sandSoftClamp(total, max(0.001, uDisturbanceMaxHeight));
}

vec2 sandDisturbanceGrad(vec2 worldXZ, float timeSec) {
  if (uDisturbanceCount <= 0) return vec2(0.0);
  float e = max(0.02, uDisturbanceEpsilon);
  float inv2e = 0.5 / e;
  float hx0 = sandDisturbanceHeight(worldXZ - vec2(e, 0.0), timeSec);
  float hx1 = sandDisturbanceHeight(worldXZ + vec2(e, 0.0), timeSec);
  float hz0 = sandDisturbanceHeight(worldXZ - vec2(0.0, e), timeSec);
  float hz1 = sandDisturbanceHeight(worldXZ + vec2(0.0, e), timeSec);
  return vec2((hx1 - hx0) * inv2e, (hz1 - hz0) * inv2e);
}
#endif
`;

const SAND_VERTEX_PARS = /* glsl */ `
varying vec2 vSandDisturbanceXZ;
${SAND_DISTURBANCE_GLSL_CHUNK}
`;

const SAND_VERTEX_BODY = /* glsl */ `
vec3 sdWorldBase = (modelMatrix * vec4(transformed, 1.0)).xyz;
vSandDisturbanceXZ = sdWorldBase.xz;
float sdDh = sandDisturbanceHeight(sdWorldBase.xz, uDisturbanceTime);
vec3 sdUpRow = vec3(modelMatrix[0][1], modelMatrix[1][1], modelMatrix[2][1]);
float sdUpLenSq = max(dot(sdUpRow, sdUpRow), 0.000001);
transformed += sdUpRow * (sdDh / sdUpLenSq);
`;

const SAND_FRAGMENT_PARS = /* glsl */ `
varying vec2 vSandDisturbanceXZ;
${SAND_DISTURBANCE_GLSL_CHUNK}
`;

const SAND_FRAGMENT_NORMALS = /* glsl */ `
if (uDisturbanceCount > 0) {
  vec2 sdGrad = sandDisturbanceGrad(vSandDisturbanceXZ, uDisturbanceTime);
  if (dot(sdGrad, sdGrad) > 0.000001) {
    vec3 sdWorldPerturb = vec3(-sdGrad.x, 0.0, -sdGrad.y);
    normal = normalize(normal + (viewMatrix * vec4(sdWorldPerturb, 0.0)).xyz);
  }
}
`;

const CACHE_KEY_TAG = 'arrakis-sand-disturbance-v1';

/**
 * Lane W3: injects worm, thumper, vehicle, and storm sand disturbance into a material.
 * Chains cleanly onto any existing `onBeforeCompile` / `customProgramCacheKey` hook (e.g. W1 terrain).
 */
export function applySandDisturbance(options: ApplySandDisturbanceOptions): SandDisturbanceHandle {
  const { material, disturbanceRef, envRef, qualityTier } = options;
  const uniforms = createSandDisturbanceUniforms();
  const tracker = createSandHeadingTracker(MAX_SAND_DISTURBANCES);
  const maxActive = resolveDisturbanceCap(qualityTier);

  const prevOnBeforeCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey;

  const patchedCacheKey = (): string => {
    const base = typeof prevCacheKey === 'function' ? prevCacheKey.call(material) : '';
    return base ? `${base}|${CACHE_KEY_TAG}` : CACHE_KEY_TAG;
  };

  const patchedOnBeforeCompile: Material['onBeforeCompile'] = (shader, renderer) => {
    if (typeof prevOnBeforeCompile === 'function') {
      prevOnBeforeCompile.call(material, shader, renderer);
    }

    Object.assign(shader.uniforms, uniforms);

    if (!shader.vertexShader.includes('ARRAKIS_SAND_DISTURBANCE_GLSL')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${SAND_VERTEX_PARS}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SAND_VERTEX_BODY}`);
    }

    if (!shader.fragmentShader.includes('ARRAKIS_SAND_DISTURBANCE_GLSL')) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${SAND_FRAGMENT_PARS}`)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>\n${SAND_FRAGMENT_NORMALS}`,
        );
    }
  };

  material.customProgramCacheKey = patchedCacheKey;
  material.onBeforeCompile = patchedOnBeforeCompile;
  material.needsUpdate = true;

  let disposed = false;

  const update = (disturbances: DisturbanceBuffer, timeSec: number): void => {
    if (disposed) return;
    const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
    uniforms.uDisturbanceTime.value = safeTime;

    if (envRef) {
      uniforms.uDisturbanceWindDir.value.set(envRef.current.wind.dir[0], envRef.current.wind.dir[1]);
      uniforms.uDisturbanceWindSpeed.value = envRef.current.wind.speed;
    }

    const activeBuffer = disturbances ?? disturbanceRef.current;
    uniforms.uDisturbanceCount.value = packDisturbanceUniforms(
      activeBuffer,
      uniforms.uDisturbancePosRad.value,
      uniforms.uDisturbanceMeta.value,
      tracker,
      safeTime,
      maxActive,
    );
  };

  // Seed initial uniforms right away from the ref so frame 0 renders cleanly.
  update(disturbanceRef.current, envRef?.current.timeSec ?? 0);

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    if (material.onBeforeCompile === patchedOnBeforeCompile) {
      material.onBeforeCompile = prevOnBeforeCompile;
    }
    if (material.customProgramCacheKey === patchedCacheKey) {
      material.customProgramCacheKey = prevCacheKey;
    }
    material.needsUpdate = true;
  };

  return { update, dispose };
}
