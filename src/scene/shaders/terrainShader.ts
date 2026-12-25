import { Color, type DataTexture, type MeshStandardMaterial } from 'three';
import type { TerrainConfig } from '../../config/terrain.config';

export interface TerrainShaderUniforms {
  uTerrainData: { value: DataTexture };
  uTime: { value: number };
  uSandLow: { value: Color };
  uSandMid: { value: Color };
  uSandHigh: { value: Color };
  uSandSlope: { value: Color };
  uRockBase: { value: Color };
  uRockHighlight: { value: Color };
  uSpiceEmissive: { value: Color };
  uBaseRoughness: { value: number };
  uRockRoughness: { value: number };
  uSandCrestRoughness: { value: number };
  uSlopeStart: { value: number };
  uSlopeEnd: { value: number };
  uHeightLow: { value: number };
  uHeightMid: { value: number };
  uHeightHigh: { value: number };
  uRockThreshold: { value: number };
  uRockSoftWidth: { value: number };
  uWindAngle: { value: number };
  uRippleFreq: { value: number };
  uRippleCrossFreq: { value: number };
  uRippleAmp: { value: number };
  uRippleDetailFreq: { value: number };
  uRippleDetailAmp: { value: number };
  uRippleFadeDist: { value: number };
  uSpiceThreshold: { value: number };
  uSpiceSoftWidth: { value: number };
  uSpiceEmissiveIntensity: { value: number };
  uSpiceVeinFreq: { value: number };
  uSpiceVeinSharpness: { value: number };
  uSpicePulseHz: { value: number };
}

export function createTerrainUniforms(
  dataTexture: DataTexture,
  config: TerrainConfig,
): TerrainShaderUniforms {
  return {
    uTerrainData: { value: dataTexture },
    uTime: { value: 0 },
    uSandLow: { value: new Color(config.palette.sandLow) },
    uSandMid: { value: new Color(config.palette.sandMid) },
    uSandHigh: { value: new Color(config.palette.sandHigh) },
    uSandSlope: { value: new Color(config.palette.sandSlope) },
    uRockBase: { value: new Color(config.palette.rockBase) },
    uRockHighlight: { value: new Color(config.palette.rockHighlight) },
    uSpiceEmissive: { value: new Color(config.palette.spiceEmissive) },
    uBaseRoughness: { value: config.material.baseRoughness },
    uRockRoughness: { value: config.material.rockRoughness },
    uSandCrestRoughness: { value: config.material.sandCrestRoughness },
    uSlopeStart: { value: config.material.slopeStart },
    uSlopeEnd: { value: config.material.slopeEnd },
    uHeightLow: { value: config.material.heightLow },
    uHeightMid: { value: config.material.heightMid },
    uHeightHigh: { value: config.material.heightHigh },
    uRockThreshold: { value: config.rockMask.threshold },
    uRockSoftWidth: { value: config.rockMask.softWidth },
    uWindAngle: { value: config.ripples.windAngleRad },
    uRippleFreq: { value: config.ripples.frequency },
    uRippleCrossFreq: { value: config.ripples.crossFrequency },
    uRippleAmp: { value: config.ripples.amplitude },
    uRippleDetailFreq: { value: config.ripples.detailFrequency },
    uRippleDetailAmp: { value: config.ripples.detailAmplitude },
    uRippleFadeDist: { value: config.ripples.fadeDistance },
    uSpiceThreshold: { value: config.spice.threshold },
    uSpiceSoftWidth: { value: config.spice.softWidth },
    uSpiceEmissiveIntensity: { value: config.spice.emissiveIntensity },
    uSpiceVeinFreq: { value: config.spice.veinFrequency },
    uSpiceVeinSharpness: { value: config.spice.veinSharpness },
    uSpicePulseHz: { value: config.spice.pulseHz },
  };
}

export function syncTerrainUniforms(
  uniforms: TerrainShaderUniforms,
  dataTexture: DataTexture,
  config: TerrainConfig,
): void {
  uniforms.uTerrainData.value = dataTexture;
  uniforms.uSandLow.value.set(config.palette.sandLow);
  uniforms.uSandMid.value.set(config.palette.sandMid);
  uniforms.uSandHigh.value.set(config.palette.sandHigh);
  uniforms.uSandSlope.value.set(config.palette.sandSlope);
  uniforms.uRockBase.value.set(config.palette.rockBase);
  uniforms.uRockHighlight.value.set(config.palette.rockHighlight);
  uniforms.uSpiceEmissive.value.set(config.palette.spiceEmissive);
  uniforms.uBaseRoughness.value = config.material.baseRoughness;
  uniforms.uRockRoughness.value = config.material.rockRoughness;
  uniforms.uSandCrestRoughness.value = config.material.sandCrestRoughness;
  uniforms.uSlopeStart.value = config.material.slopeStart;
  uniforms.uSlopeEnd.value = config.material.slopeEnd;
  uniforms.uHeightLow.value = config.material.heightLow;
  uniforms.uHeightMid.value = config.material.heightMid;
  uniforms.uHeightHigh.value = config.material.heightHigh;
  uniforms.uRockThreshold.value = config.rockMask.threshold;
  uniforms.uRockSoftWidth.value = config.rockMask.softWidth;
  uniforms.uWindAngle.value = config.ripples.windAngleRad;
  uniforms.uRippleFreq.value = config.ripples.frequency;
  uniforms.uRippleCrossFreq.value = config.ripples.crossFrequency;
  uniforms.uRippleAmp.value = config.ripples.amplitude;
  uniforms.uRippleDetailFreq.value = config.ripples.detailFrequency;
  uniforms.uRippleDetailAmp.value = config.ripples.detailAmplitude;
  uniforms.uRippleFadeDist.value = config.ripples.fadeDistance;
  uniforms.uSpiceThreshold.value = config.spice.threshold;
  uniforms.uSpiceSoftWidth.value = config.spice.softWidth;
  uniforms.uSpiceEmissiveIntensity.value = config.spice.emissiveIntensity;
  uniforms.uSpiceVeinFreq.value = config.spice.veinFrequency;
  uniforms.uSpiceVeinSharpness.value = config.spice.veinSharpness;
  uniforms.uSpicePulseHz.value = config.spice.pulseHz;
}

const TERRAIN_VERTEX_PARS = /* glsl */ `
varying vec2 vTerrainUv;
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
`;

const TERRAIN_VERTEX_BODY = /* glsl */ `
vTerrainUv = uv;
vTerrainWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
vec4 terrainWp = modelMatrix * vec4( transformed, 1.0 );
vTerrainWorldPos = terrainWp.xyz;
`;

const TERRAIN_FRAGMENT_PARS = /* glsl */ `
uniform sampler2D uTerrainData;
uniform float uTime;
uniform vec3 uSandLow;
uniform vec3 uSandMid;
uniform vec3 uSandHigh;
uniform vec3 uSandSlope;
uniform vec3 uRockBase;
uniform vec3 uRockHighlight;
uniform vec3 uSpiceEmissive;
uniform float uBaseRoughness;
uniform float uRockRoughness;
uniform float uSandCrestRoughness;
uniform float uSlopeStart;
uniform float uSlopeEnd;
uniform float uHeightLow;
uniform float uHeightMid;
uniform float uHeightHigh;
uniform float uRockThreshold;
uniform float uRockSoftWidth;
uniform float uWindAngle;
uniform float uRippleFreq;
uniform float uRippleCrossFreq;
uniform float uRippleAmp;
uniform float uRippleDetailFreq;
uniform float uRippleDetailAmp;
uniform float uRippleFadeDist;
uniform float uSpiceThreshold;
uniform float uSpiceSoftWidth;
uniform float uSpiceEmissiveIntensity;
uniform float uSpiceVeinFreq;
uniform float uSpiceVeinSharpness;
uniform float uSpicePulseHz;

varying vec2 vTerrainUv;
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;

float terrainHash( vec2 p ) {
  return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453123 );
}

float terrainNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( terrainHash( i + vec2( 0.0, 0.0 ) ), terrainHash( i + vec2( 1.0, 0.0 ) ), u.x ),
    mix( terrainHash( i + vec2( 0.0, 1.0 ) ), terrainHash( i + vec2( 1.0, 1.0 ) ), u.x ),
    u.y
  );
}
`;

const TERRAIN_FRAGMENT_COLOR = /* glsl */ `
vec4 terrainSample = texture2D( uTerrainData, vTerrainUv );
float tHeight = terrainSample.r;
float tDune = terrainSample.g;
float tRockRaw = terrainSample.b;
float tSpice = terrainSample.a;

float tRockMask = smoothstep(
  uRockThreshold - uRockSoftWidth,
  uRockThreshold + uRockSoftWidth,
  tRockRaw
);
float tSlope = 1.0 - clamp( normalize( vTerrainWorldNormal ).y, 0.0, 1.0 );
float tSlopeFactor = smoothstep( uSlopeStart, uSlopeEnd, tSlope );

// Sand color graded by elevation + slope slip-face shading
float lowToMid = smoothstep( uHeightLow, uHeightMid, tHeight );
float midToHigh = smoothstep( uHeightMid, uHeightHigh, tHeight );
vec3 sandColor = mix( uSandLow, uSandMid, lowToMid );
sandColor = mix( sandColor, uSandHigh, midToHigh * ( 0.45 + 0.55 * tDune ) );
sandColor = mix( sandColor, uSandSlope, tSlopeFactor * 0.72 );

// Darker, weathered rock outcrops
float rockRidge = smoothstep( uHeightMid, uHeightHigh, tHeight );
float rockMicro = terrainNoise( vTerrainWorldPos.xz * 0.85 );
vec3 rockColor = mix( uRockBase, uRockHighlight, clamp( rockRidge * 0.55 + rockMicro * 0.35, 0.0, 1.0 ) );

// Slight amber tint where high spice concentrates on sand
float spiceTint = smoothstep( uSpiceThreshold - 0.14, uSpiceThreshold + 0.18, tSpice ) * ( 1.0 - tRockMask );
vec3 baseSurface = mix( sandColor, rockColor, tRockMask );
baseSurface = mix( baseSurface, mix( sandColor, uSpiceEmissive, 0.55 ), spiceTint * 0.35 );

diffuseColor.rgb = baseSurface;
`;

const TERRAIN_FRAGMENT_ROUGHNESS = /* glsl */ `
float tSandRough = mix( uBaseRoughness, uSandCrestRoughness, smoothstep( uHeightMid, uHeightHigh, tHeight ) );
roughnessFactor = mix( tSandRough, uRockRoughness, tRockMask );
`;

const TERRAIN_FRAGMENT_NORMALS = /* glsl */ `
vec2 windDir = vec2( cos( uWindAngle ), sin( uWindAngle ) );
vec2 windPerp = vec2( -windDir.y, windDir.x );
vec2 worldXZ = vTerrainWorldPos.xz;
float along = dot( worldXZ, windDir );
float across = dot( worldXZ, windPerp );

// Soft domain warp for organic wind-sculpted ripples
float warp = terrainNoise( vec2( along * 0.08, across * 0.08 ) ) * 2.4 + tDune * 1.1;
float phaseMain = along * ( uRippleFreq * 0.18 ) + sin( across * ( uRippleCrossFreq * 0.15 ) + warp ) * 1.15;
float phaseDetail = along * ( uRippleDetailFreq * 0.18 ) + cos( across * 0.45 + warp * 1.5 ) * 0.8;

float dAlong =
  cos( phaseMain ) * uRippleAmp +
  cos( phaseDetail ) * uRippleDetailAmp;
float dAcross =
  cos( phaseMain ) * cos( across * ( uRippleCrossFreq * 0.15 ) + warp ) * ( uRippleAmp * 0.32 );

// Mask ripples down on rock and fade with camera distance to avoid aliasing
float camDist = length( vViewPosition );
float rippleFade = 1.0 - smoothstep( uRippleFadeDist * 0.35, uRippleFadeDist, camDist );
float sandMask = ( 1.0 - tRockMask ) * ( 0.38 + 0.62 * tDune ) * rippleFade;

vec3 worldPerturb = normalize( vec3(
  -( windDir.x * dAlong + windPerp.x * dAcross ) * sandMask,
  1.0,
  -( windDir.y * dAlong + windPerp.y * dAcross ) * sandMask
) );

// Convert tangent-like XZ perturbation into view space and blend with geometric normal
vec3 viewPerturb = normalize( mat3( viewMatrix ) * ( worldPerturb - vec3( 0.0, 1.0, 0.0 ) ) + normal );
normal = viewPerturb;
`;

const TERRAIN_FRAGMENT_EMISSIVE = /* glsl */ `
float spiceStrength = smoothstep(
  uSpiceThreshold,
  uSpiceThreshold + uSpiceSoftWidth,
  tSpice
) * ( 1.0 - tRockMask );

if ( spiceStrength > 0.001 ) {
  vec2 veinUv = vTerrainWorldPos.xz * ( uSpiceVeinFreq * 0.045 );
  float nA = terrainNoise( veinUv );
  float nB = terrainNoise( veinUv * 2.15 + vec2( 4.3, -2.7 ) );
  float veinSignal = abs( sin( ( veinUv.x * 1.6 + veinUv.y * 0.9 ) * 3.14159 + nA * 5.2 + nB * 2.8 ) );
  float veins = pow( clamp( 1.0 - veinSignal, 0.0, 1.0 ), uSpiceVeinSharpness );
  float coreGlow = smoothstep( uSpiceThreshold + 0.12, 0.98, tSpice ) * 0.45;
  float pulse = 0.88 + 0.12 * sin( uTime * uSpicePulseHz * 6.2831853 );
  totalEmissiveRadiance += uSpiceEmissive * ( veins + coreGlow ) * spiceStrength * uSpiceEmissiveIntensity * pulse;
}
`;

export function applyTerrainShader(
  material: MeshStandardMaterial,
  uniforms: TerrainShaderUniforms,
): void {
  material.customProgramCacheKey = () => 'arrakis-terrain-v1';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${TERRAIN_VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TERRAIN_VERTEX_BODY}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TERRAIN_FRAGMENT_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${TERRAIN_FRAGMENT_COLOR}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n${TERRAIN_FRAGMENT_ROUGHNESS}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${TERRAIN_FRAGMENT_NORMALS}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${TERRAIN_FRAGMENT_EMISSIVE}`,
      );
  };
  material.needsUpdate = true;
}
