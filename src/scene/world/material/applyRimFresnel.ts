import { Color, Vector3, type Material } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { theme } from '../../../theme/theme';
import type { WorldEnv, WorldEnvRef } from '../types';

export interface ApplyRimFresnelOptions {
  /** Material receiving warm/cool grazing-angle rim Fresnel shading from `theme.scene.rim`. */
  material: Material;
  /** Shared per-frame environment ref providing sun direction and weather density. */
  envRef: WorldEnvRef;
  /** Optional rim strength scalar (defaults to `worldConfig.terrain.rimIntensity`). */
  intensity?: number;
  /** Optional Fresnel exponent controlling grazing falloff sharpness. */
  power?: number;
  /** Optional quality tier. */
  qualityTier?: QualityTierName;
}

export interface RimFresnelHandle {
  /** Updates rim uniforms from the latest `WorldEnv` inside `useFrame`. */
  update: (env: WorldEnv) => void;
  /** Releases any resources attached by `applyRimFresnel`. */
  dispose: () => void;
}

const RIM_FRAGMENT_PARS = /* glsl */ `
uniform vec3 uRimWarmColor;
uniform vec3 uRimCoolColor;
uniform vec3 uRimDustColor;
uniform vec3 uRimSunDir;
uniform float uRimIntensity;
uniform float uRimPower;
uniform float uRimDustDensity;
`;

const RIM_FRAGMENT_BODY = /* glsl */ `
{
  vec3 rimN = normalize( normal );
  vec3 rimV = normalize( vViewPosition );
  vec3 rimSunView = normalize( ( viewMatrix * vec4( normalize( uRimSunDir ), 0.0 ) ).xyz );
  float rimNdotV = clamp( dot( rimN, rimV ), 0.0, 1.0 );
  float rimFresnel = pow( 1.0 - rimNdotV, max( 0.5, uRimPower ) );
  // Crest/up-facing bias so low-horizon rims trace dune crests rather than flat troughs.
  float rimWorldUp = clamp( ( vec4( rimN, 0.0 ) * viewMatrix ).y, 0.0, 1.0 );
  float rimCrestBias = 0.45 + 0.55 * rimWorldUp;
  float rimSunAlign = clamp( dot( -rimV, rimSunView ) * 0.5 + 0.5, 0.0, 1.0 );
  float rimBackLit = pow( rimSunAlign, 1.8 );
  vec3 rimColor = mix( uRimCoolColor, uRimWarmColor, rimBackLit );
  rimColor = mix( rimColor, uRimDustColor, clamp( uRimDustDensity * 0.65, 0.0, 0.75 ) );
  outgoingLight += rimColor * rimFresnel * rimCrestBias * uRimIntensity * ( 0.55 + 0.85 * rimBackLit );
}
`;

function resolveTierRimScale(tier: QualityTierName | undefined): number {
  if (tier === 'low') return 0.7;
  if (tier === 'medium') return 0.88;
  return 1.0;
}

/**
 * Shared sun-aware grazing Fresnel rim helper using `theme.scene.rim.*` tokens (AGENTS.md F1).
 * Safely chains onto any existing `material.onBeforeCompile` hook without clobbering it.
 */
export function applyRimFresnel(options: ApplyRimFresnelOptions): RimFresnelHandle {
  const {
    material,
    envRef,
    intensity = worldConfig.terrain.rimIntensity,
    power = worldConfig.terrain.rimPower,
    qualityTier,
  } = options;

  const tierScale = resolveTierRimScale(qualityTier);
  const initialEnv = envRef.current;

  const uniforms = {
    uRimWarmColor: { value: new Color(theme.scene.rim.warm) },
    uRimCoolColor: { value: new Color(theme.scene.rim.cool) },
    uRimDustColor: { value: new Color(theme.scene.rim.dust) },
    uRimSunDir: {
      value: new Vector3(initialEnv.sun.dir[0], initialEnv.sun.dir[1], initialEnv.sun.dir[2]).normalize(),
    },
    uRimIntensity: { value: intensity * tierScale },
    uRimPower: { value: power },
    uRimDustDensity: { value: initialEnv.weather.density01 },
  };

  const prevOnBeforeCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey;

  material.customProgramCacheKey = () => `${prevCacheKey ? prevCacheKey() : ''}:arrakis-rim-v1`;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${RIM_FRAGMENT_PARS}`)
      .replace('#include <opaque_fragment>', `${RIM_FRAGMENT_BODY}\n#include <opaque_fragment>`);
  };
  material.needsUpdate = true;

  let disposed = false;

  return {
    update: (env: WorldEnv) => {
      if (disposed) return;
      uniforms.uRimSunDir.value
        .set(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2])
        .normalize();
      uniforms.uRimDustDensity.value = env.weather.density01;
      uniforms.uRimIntensity.value = intensity * tierScale * Math.max(0.25, env.sun.intensity / 3.1);
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      material.onBeforeCompile = prevOnBeforeCompile;
      material.customProgramCacheKey = prevCacheKey;
    },
  };
}
