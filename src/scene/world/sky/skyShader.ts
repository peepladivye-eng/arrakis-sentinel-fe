import { BackSide, Color, ShaderMaterial, Vector3 } from 'three';
import { worldConfig } from '../../../config/world.config';
import type { WorldEnv } from '../types';
import { getFogTokenColor, getSkyTokenColor } from './colorSpace';

export interface SkyUniforms {
  [uniform: string]: { value: unknown };
  uSunDir: { value: Vector3 };
  uZenithColor: { value: Color };
  uHorizonColor: { value: Color };
  uSunColor: { value: Color };
  uGroundColor: { value: Color };
  uFogHorizonColor: { value: Color };
  uFogStormColor: { value: Color };
  uWeatherDensity: { value: number };
  uSunIntensity: { value: number };
  uRayleighStrength: { value: number };
  uMieStrength: { value: number };
  uMieAnisotropy: { value: number };
  uSunDiscCosAngle: { value: number };
  uSunDiscSoftness: { value: number };
  uSunDiscIntensity: { value: number };
  uSunGlowPower: { value: number };
  uSunGlowIntensity: { value: number };
  uHorizonPower: { value: number };
  uStormHazeDesat: { value: number };
  uGroundBounceBlend: { value: number };
  uSkyMatchHorizonBlend: { value: number };
  uTime: { value: number };
}

export const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vWorldDir = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uGroundColor;
  uniform vec3 uFogHorizonColor;
  uniform vec3 uFogStormColor;
  uniform float uWeatherDensity;
  uniform float uSunIntensity;
  uniform float uRayleighStrength;
  uniform float uMieStrength;
  uniform float uMieAnisotropy;
  uniform float uSunDiscCosAngle;
  uniform float uSunDiscSoftness;
  uniform float uSunDiscIntensity;
  uniform float uSunGlowPower;
  uniform float uSunGlowIntensity;
  uniform float uHorizonPower;
  uniform float uStormHazeDesat;
  uniform float uGroundBounceBlend;
  uniform float uSkyMatchHorizonBlend;
  uniform float uTime;

  varying vec3 vWorldDir;

  float henyeyGreenstein(float cosTheta, float g) {
    float g2 = g * g;
    float denom = max(0.001, 1.0 + g2 - 2.0 * g * cosTheta);
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDir);

    float elev = clamp(dir.y, -1.0, 1.0);
    float up = max(0.0, elev);
    float cosTheta = dot(dir, sunDir);

    // Match the horizon haze precisely to the active world fog horizon colour.
    float stormT = clamp((uWeatherDensity - 0.08) / 0.92, 0.0, 1.0);
    vec3 baseHorizon = mix(uHorizonColor, uFogHorizonColor, uSkyMatchHorizonBlend);
    vec3 horizonHaze = mix(baseHorizon, uFogStormColor, stormT * uStormHazeDesat);

    // Analytic Rayleigh-style zenith-to-horizon scattering gradient.
    float horizonFactor = pow(1.0 - up, uHorizonPower);
    vec3 zenithStorm = mix(uZenithColor, uFogStormColor, stormT * uStormHazeDesat * 0.85);
    float rayleighMix = clamp(pow(up, 0.58) * uRayleighStrength, 0.0, 1.0);
    vec3 skyColor = mix(horizonHaze, zenithStorm, rayleighMix);

    // Broad horizon dust band so distant terrain dissolves cleanly into sky.
    skyColor = mix(skyColor, horizonHaze, horizonFactor * (0.58 + 0.35 * stormT));

    // Mie forward-scattering halo concentrated near the low sun.
    float miePhase = henyeyGreenstein(cosTheta, uMieAnisotropy);
    float mieNorm = clamp(miePhase * 0.42, 0.0, 1.6);
    float lowSunMask = smoothstep(-0.18, 0.14, dir.y) * (0.45 + 0.55 * horizonFactor);
    vec3 mieGlow = uSunColor * mieNorm * uMieStrength * lowSunMask * (1.0 - stormT * 0.35);

    // Secondary wide solar glow + crisp HDR sun disc (attenuated by dust storms).
    float glowAmt = pow(max(0.0, cosTheta), uSunGlowPower) * uSunGlowIntensity;
    float discMask = smoothstep(
      uSunDiscCosAngle - uSunDiscSoftness,
      uSunDiscCosAngle + uSunDiscSoftness,
      cosTheta
    );
    float sunVis = (1.0 - stormT * 0.72) * smoothstep(-0.04, 0.03, dir.y);
    float sunScale = clamp(uSunIntensity / 3.1, 0.25, 2.5);
    vec3 sunGlow = uSunColor * glowAmt * sunVis * sunScale;
    vec3 sunDisc = uSunColor * discMask * uSunDiscIntensity * sunVis * sunScale;

    vec3 upperColor = skyColor + mieGlow + sunGlow + sunDisc;

    // Below-horizon bounce matches warm desert floor blending into horizon haze.
    float downT = clamp(-elev * 2.2, 0.0, 1.0);
    vec3 lowerColor = mix(horizonHaze, uGroundColor, pow(downT, 0.72) * uGroundBounceBlend);

    float aboveMask = smoothstep(-0.03, 0.02, elev);
    vec3 finalLinear = mix(lowerColor, upperColor, aboveMask);

    // Output linear HDR values; tone mapping + sRGB encoding run once in WorldPost.
    gl_FragColor = vec4(max(finalLinear, vec3(0.0)), 1.0);
  }
`;

export function createSkyUniforms(env: WorldEnv): SkyUniforms {
  const sky = worldConfig.sky;
  const fog = worldConfig.fog;
  return {
    uSunDir: { value: new Vector3(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2]).normalize() },
    uZenithColor: { value: getSkyTokenColor(sky.zenithToken) },
    uHorizonColor: { value: getSkyTokenColor(sky.horizonToken) },
    uSunColor: { value: getSkyTokenColor(env.sun.colorToken) },
    uGroundColor: { value: getSkyTokenColor(sky.groundToken) },
    uFogHorizonColor: { value: getFogTokenColor(fog.horizonToken) },
    uFogStormColor: { value: getFogTokenColor(fog.stormToken) },
    uWeatherDensity: { value: env.weather.density01 },
    uSunIntensity: { value: env.sun.intensity },
    uRayleighStrength: { value: sky.rayleighStrength },
    uMieStrength: { value: sky.mieStrength },
    uMieAnisotropy: { value: sky.mieAnisotropy },
    uSunDiscCosAngle: { value: sky.sunDiscCosAngle },
    uSunDiscSoftness: { value: sky.sunDiscSoftness },
    uSunDiscIntensity: { value: sky.sunDiscIntensity },
    uSunGlowPower: { value: sky.sunGlowPower },
    uSunGlowIntensity: { value: sky.sunGlowIntensity },
    uHorizonPower: { value: sky.horizonPower },
    uStormHazeDesat: { value: sky.stormHazeDesat },
    uGroundBounceBlend: { value: sky.groundBounceBlend },
    uSkyMatchHorizonBlend: { value: fog.skyMatchHorizonBlend },
    uTime: { value: env.timeSec },
  };
}

export function syncSkyUniforms(uniforms: SkyUniforms, env: WorldEnv): void {
  uniforms.uSunDir.value.set(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2]).normalize();
  uniforms.uSunColor.value = getSkyTokenColor(env.sun.colorToken, uniforms.uSunColor.value);
  uniforms.uWeatherDensity.value = env.weather.density01;
  uniforms.uSunIntensity.value = env.sun.intensity;
  uniforms.uTime.value = env.timeSec;
}

export function createSkyMaterial(env: WorldEnv): {
  material: ShaderMaterial;
  uniforms: SkyUniforms;
} {
  const uniforms = createSkyUniforms(env);
  const material = new ShaderMaterial({
    name: 'arrakis-sky-dome-material',
    uniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  material.userData.skipWorldFog = true;
  return { material, uniforms };
}
