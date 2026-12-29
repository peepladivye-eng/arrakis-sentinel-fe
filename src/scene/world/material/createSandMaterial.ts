import {
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  MeshPhysicalMaterial,
  NearestFilter,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  Vector3,
  type Texture,
} from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig, type WorldConfig } from '../../../config/world.config';
import { theme } from '../../../theme/theme';
import {
  HEIGHTFIELD_GLSL,
  type ProceduralMatchStats,
} from '../terrain/heightfield';
import type { WorldTerrainGrids } from '../terrain/WorldTerrain';

/**
 * Desaturates a `theme.scene.*` color toward perceptual luminance so sand reads
 * as realistic dry desert mineral rather than saturated orange (no color literals).
 */
export function desaturateThemeColor(hex: string, amount: number): Color {
  const c = new Color(hex);
  const lum = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  const t = Math.max(0, Math.min(1, amount));
  c.r = c.r + (lum - c.r) * t;
  c.g = c.g + (lum - c.g) * t;
  c.b = c.b + (lum - c.b) * t;
  return c;
}

/**
 * Packs the 64×64 play-region tape grids (heights, dune, rock, spice) into an RGBA
 * `UnsignedByteType` `DataTexture` with `NearestFilter` so GLSL performs exact Catmull-Rom
 * bicubic sampling across every WebGL2/SwiftShader driver.
 */
export function createTapeDataTexture(
  grids: WorldTerrainGrids,
  size: number = worldConfig.region.size,
): DataTexture {
  const count = size * size;
  const rgba = new Uint8Array(count * 4);
  const clampByte = (v: number): number =>
    Math.round(Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)) * 255);

  for (let i = 0; i < count; i += 1) {
    const off = i * 4;
    rgba[off] = clampByte(grids.heights[i] ?? 0);
    rgba[off + 1] = clampByte(grids.dune[i] ?? 0);
    rgba[off + 2] = clampByte(grids.rock[i] ?? 0);
    rgba[off + 3] = clampByte(grids.spice[i] ?? 0);
  }

  const texture = new DataTexture(rgba, size, size, RGBAFormat, UnsignedByteType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

export interface SandRingUniforms {
  uRingSpacing: { value: number };
  uSkirtDepth: { value: number };
  uHasParent: { value: number };
  uParentCenter: { value: Vector2 };
  uParentSpacing: { value: number };
  uTime: { value: number };
  uSunDir: { value: Vector3 };
  uWindDir: { value: Vector2 };
  uWindSpeed: { value: number };
  uTapeGrid: { value: Texture };
  uProcMean: { value: number };
  uProcAmpScale: { value: number };
  uTapeMean: { value: number };
  uWorldSeed: { value: number };
}

export interface SandMaterialHandle {
  readonly material: MeshPhysicalMaterial;
  readonly uniforms: SandRingUniforms;
  readonly dispose: () => void;
}

export interface CreateSandMaterialOptions {
  readonly tapeTexture: Texture;
  readonly normalMap: Texture;
  readonly surfaceMap: Texture;
  readonly matchStats: ProceduralMatchStats;
  readonly qualityTier: QualityTierName;
  readonly seed: number;
  readonly ringSpacing: number;
  readonly hasParent: boolean;
  readonly parentSpacing: number;
  readonly config?: WorldConfig;
}

const SAND_VERTEX_PARS = /* glsl */ `
${HEIGHTFIELD_GLSL}

attribute float aMorphRadius;
attribute float aSkirt;

uniform float uRingSpacing;
uniform float uSkirtDepth;
uniform float uHasParent;
uniform vec2 uParentCenter;
uniform float uParentSpacing;
uniform float uGeomorphStart;
uniform float uGeomorphEnd;

varying vec3 vWtWorldPos;
varying float vWtRockMask;
varying float vWtDuneMask;
varying float vWtSpice;
varying float vWtRegionBlend;
varying float vWtSkirt;

float wtSampleParentTriangulated( vec2 worldXZ ) {
  vec2 pg = ( worldXZ - uParentCenter ) / max( 0.001, uParentSpacing );
  vec2 i = floor( pg );
  vec2 f = pg - i;
  vec2 p00 = uParentCenter + i * uParentSpacing;
  float h00 = wtSampleHeightFast( p00 );
  float h10 = wtSampleHeightFast( p00 + vec2( uParentSpacing, 0.0 ) );
  float h01 = wtSampleHeightFast( p00 + vec2( 0.0, uParentSpacing ) );
  float h11 = wtSampleHeightFast( p00 + vec2( uParentSpacing, uParentSpacing ) );
  if ( f.x + f.y <= 1.0 ) {
    return h00 + ( h10 - h00 ) * f.x + ( h01 - h00 ) * f.y;
  }
  return h11 + ( h01 - h11 ) * ( 1.0 - f.x ) + ( h10 - h11 ) * ( 1.0 - f.y );
}
`;

const SAND_VERTEX_BEGIN = /* glsl */ `
vec4 wtWorldPosPre = modelMatrix * vec4( transformed, 1.0 );
WTHeightSample wtS = wtEvaluateHeight( wtWorldPosPre.xz );
float wtHeight = wtS.height;

if ( uHasParent > 0.5 ) {
  float morphW = smoothstep( uGeomorphStart, uGeomorphEnd, aMorphRadius );
  if ( morphW > 0.001 ) {
    float parentH = wtSampleParentTriangulated( wtWorldPosPre.xz );
    wtHeight = mix( wtHeight, parentH, morphW );
  }
}

if ( aSkirt > 0.5 ) {
  wtHeight -= uSkirtDepth;
}

transformed.y = wtHeight;
vec4 wtWorldPosPost = modelMatrix * vec4( transformed, 1.0 );
vWtWorldPos = wtWorldPosPost.xyz;
vWtRockMask = wtS.rockMask;
vWtDuneMask = wtS.duneMask;
vWtSpice = wtS.spice;
vWtRegionBlend = wtS.regionBlend;
vWtSkirt = aSkirt;
`;

function buildSandFragmentPars(shadowSteps: number): string {
  return /* glsl */ `
${HEIGHTFIELD_GLSL}

uniform sampler2D uBakedNormalMap;
uniform sampler2D uBakedSurfaceMap;
uniform float uTime;
uniform vec3 uSunDir;
uniform float uWindSpeed;
uniform float uRippleTileMeters;
uniform float uNormalStrength;
uniform float uRippleFadeStart;
uniform float uRippleFadeEnd;
uniform float uMacroNormalEps;
uniform float uShadowRayMaxDist;
uniform float uShadowSoftness;
uniform float uShadowBias;
uniform float uShadowTintStrength;
uniform float uSandRoughnessPacked;
uniform float uSandRoughnessLoose;
uniform float uRockRoughness;
uniform float uCavityAoStrength;
uniform float uGlitterStrength;
uniform float uGlitterPower;
uniform float uGlitterTileScale;
uniform float uStreakScale;
uniform float uStreakSpeed;
uniform float uStreakStrength;
uniform float uSssWrap;
uniform float uSssStrength;
uniform float uSpiceTintStrength;
uniform vec3 uSandTroughColor;
uniform vec3 uSandBaseColor;
uniform vec3 uSandSlopeColor;
uniform vec3 uSandCrestColor;
uniform vec3 uRockColor;
uniform vec3 uRockHighlightColor;
uniform vec3 uShadowTintColor;
uniform vec3 uSpiceHintColor;
uniform vec3 uSunGlowColor;

varying vec3 vWtWorldPos;
varying float vWtRockMask;
varying float vWtDuneMask;
varying float vWtSpice;
varying float vWtRegionBlend;
varying float vWtSkirt;

const int WT_SHADOW_STEPS = ${shadowSteps};

// Heightfield raymarch soft self-shadow toward the sun.
// Penumbra derived from min((rayHeight - terrainHeight) / t).
float wtRaymarchSoftShadow( vec2 worldXZ, float startH, vec3 sunDir ) {
  #if ${shadowSteps} <= 0
    return 1.0;
  #else
    float horizLen = length( sunDir.xz );
    if ( horizLen < 0.001 || sunDir.y <= 0.02 ) {
      return 1.0;
    }
    vec2 rayDirXZ = sunDir.xz / horizLen;
    float risePerUnit = sunDir.y / horizLen;
    float penumbra = 1.0;
    float dist = max( 0.8, uShadowRayMaxDist / float( WT_SHADOW_STEPS ) * 0.35 );
    float maxDist = uShadowRayMaxDist;

    for ( int i = 0; i < WT_SHADOW_STEPS; i ++ ) {
      float tNorm = ( float( i ) + 1.0 ) / float( WT_SHADOW_STEPS );
      float t = dist + tNorm * tNorm * ( maxDist - dist );
      vec2 sampleXZ = worldXZ + rayDirXZ * t;
      float rayH = startH + uShadowBias + risePerUnit * t;
      float terrainH = wtSampleHeightFast( sampleXZ );
      float clearance = rayH - terrainH;
      if ( clearance < 0.0 ) {
        return 0.0;
      }
      penumbra = min( penumbra, clamp( uShadowSoftness * clearance / max( 0.75, t ), 0.0, 1.0 ) );
    }
    return clamp( penumbra, 0.0, 1.0 );
  #endif
}
`;
}

const SAND_FRAGMENT_COLOR = /* glsl */ `
vec2 wtXZ = vWtWorldPos.xz;
vec2 wtWDir = normalize( uWindDir );
vec2 wtWPerp = vec2( -wtWDir.y, wtWDir.x );
float wtCamDist = length( vViewPosition );

// Analytic macro normal and curvature from the heightfield gradient.
float wtEps = clamp( uMacroNormalEps + wtCamDist * 0.0035, uMacroNormalEps, 2.5 );
WTHeightSample wtSC = wtEvaluateHeight( wtXZ );
float wtHL = wtSampleHeightFast( wtXZ - vec2( wtEps, 0.0 ) );
float wtHR = wtSampleHeightFast( wtXZ + vec2( wtEps, 0.0 ) );
float wtHD = wtSampleHeightFast( wtXZ - vec2( 0.0, wtEps ) );
float wtHU = wtSampleHeightFast( wtXZ + vec2( 0.0, wtEps ) );

vec3 wtMacroN = normalize( vec3( wtHL - wtHR, 2.0 * wtEps, wtHD - wtHU ) );
float wtSlope = clamp( 1.0 - wtMacroN.y, 0.0, 1.0 );
float wtLaplacian = ( wtHL + wtHR + wtHD + wtHU ) - 4.0 * wtSC.height;

// Wind-aligned tileable baked ripple & surface map coordinates.
float wtAlong = dot( wtXZ, wtWDir );
float wtAcross = dot( wtXZ, wtWPerp );
vec2 wtTileUv = vec2( wtAlong, wtAcross ) / max( 0.5, uRippleTileMeters );
vec4 wtBakeSurf = texture2D( uBakedSurfaceMap, wtTileUv );
vec4 wtBakeNormSample = texture2D( uBakedNormalMap, wtTileUv );

float wtRippleFade = 1.0 - smoothstep( uRippleFadeStart, uRippleFadeEnd, wtCamDist );
float wtSandMask = clamp( 1.0 - wtSC.rockMask, 0.0, 1.0 );

// Sand albedo ramp strictly from theme.scene.sand.* (desaturated warm mineral tones).
float wtHeight01 = clamp( ( wtSC.height - ( uTapeMean - 2.6 ) ) / 5.8, 0.0, 1.0 );
float wtCrestFactor = clamp( smoothstep( 0.42, 0.90, wtHeight01 ) * 0.65 + wtSC.duneMask * 0.35, 0.0, 1.0 );
float wtSlopeFactor = smoothstep( 0.05, 0.34, wtSlope );

vec3 wtSandCol = mix( uSandTroughColor, uSandBaseColor, smoothstep( 0.08, 0.54, wtHeight01 ) );
wtSandCol = mix( wtSandCol, uSandSlopeColor, wtSlopeFactor * 0.62 );
wtSandCol = mix( wtSandCol, uSandCrestColor, wtCrestFactor * 0.72 * wtBakeSurf.a );

// Subtle wind-blown streaking advected along wind.dir across crests.
float wtAdvect = uTime * uStreakSpeed * max( 0.3, uWindSpeed / 6.5 );
vec2 wtStreakUv = vec2( wtAlong * uStreakScale * 0.55 - wtAdvect, wtAcross * uStreakScale * 2.1 );
float wtStreakA = wtValueNoise( wtStreakUv, uWorldSeed + 91.0 );
float wtStreakB = wtValueNoise( wtStreakUv * 2.3 + vec2( -wtAdvect * 0.6, 3.7 ), uWorldSeed + 107.0 );
float wtStreak = smoothstep( 0.42, 0.92, wtStreakA * 0.62 + wtStreakB * 0.38 );
float wtCrestGate = smoothstep( 0.38, 0.85, wtCrestFactor ) * wtSandMask * ( 1.0 - vWtSkirt );
wtSandCol = mix( wtSandCol, uSandCrestColor, wtStreak * wtCrestGate * uStreakStrength );

// Sparse weathered rock outcrops from cellular noise + tape rock mask.
float wtRockMicro = wtValueNoise( wtXZ * 0.65, uWorldSeed + 131.0 );
vec3 wtRockCol = mix( uRockColor, uRockHighlightColor, clamp( wtRockMicro * 0.6 + wtHeight01 * 0.4, 0.0, 1.0 ) );

vec3 wtAlbedo = mix( wtSandCol, wtRockCol, smoothstep( 0.28, 0.78, wtSC.rockMask ) );

// Subtle mineral spice hint inside the play region only.
float wtSpiceMask = smoothstep( 0.56, 0.88, wtSC.spice ) * wtSandMask;
wtAlbedo = mix( wtAlbedo, uSpiceHintColor, wtSpiceMask * uSpiceTintStrength );

diffuseColor.rgb = wtAlbedo;
`;

const SAND_FRAGMENT_ROUGHNESS = /* glsl */ `
float wtSandRough = mix( uSandRoughnessLoose, uSandRoughnessPacked, clamp( wtBakeSurf.a, 0.0, 1.0 ) );
float wtMicroRough = mix( wtSandRough, clamp( wtSandRough + ( wtBakeSurf.r - 0.5 ) * 0.18, 0.55, 0.98 ), wtRippleFade );
roughnessFactor = mix( wtMicroRough, uRockRoughness, smoothstep( 0.3, 0.75, wtSC.rockMask ) );
`;

const SAND_FRAGMENT_NORMALS = /* glsl */ `
vec2 wtBakedSlope = ( wtBakeNormSample.xy * 2.0 - 1.0 ) * uNormalStrength * wtSandMask * wtRippleFade;
vec3 wtRippleDelta = vec3(
  wtWDir.x * wtBakedSlope.x + wtWPerp.x * wtBakedSlope.y,
  0.0,
  wtWDir.y * wtBakedSlope.x + wtWPerp.y * wtBakedSlope.y
);
vec3 wtFinalWorldN = normalize( wtMacroN + wtRippleDelta * 0.42 );
normal = normalize( mat3( viewMatrix ) * wtFinalWorldN );
`;

const SAND_FRAGMENT_AO = /* glsl */ `
float wtMacroCurvAo = clamp( 1.0 - max( 0.0, wtLaplacian ) * 1.45 - wtSlope * 0.28, 0.42, 1.0 );
float wtBakedAo = mix( 1.0, wtBakeSurf.g, wtRippleFade * wtSandMask );
float wtCombinedAo = mix( 1.0, wtMacroCurvAo * wtBakedAo, uCavityAoStrength );
reflectedLight.indirectDiffuse *= wtCombinedAo;
reflectedLight.indirectSpecular *= mix( 1.0, wtCombinedAo, 0.65 );
`;

const SAND_FRAGMENT_LIGHTING = /* glsl */ `
vec3 wtSunDirW = normalize( uSunDir );
vec3 wtSunDirV = normalize( ( viewMatrix * vec4( wtSunDirW, 0.0 ) ).xyz );
vec3 wtViewDirV = normalize( vViewPosition );

// Soft heightfield self-shadow toward the sun (off on low tier, falls back to N dot L).
float wtNdotL = dot( wtFinalWorldN, wtSunDirW );
float wtSelfShadow = 1.0;
if ( WT_SHADOW_STEPS > 0 && wtNdotL > -0.15 ) {
  wtSelfShadow = wtRaymarchSoftShadow( wtXZ, wtSC.height, wtSunDirW );
} else if ( WT_SHADOW_STEPS > 0 ) {
  wtSelfShadow = 0.0;
} else {
  wtSelfShadow = smoothstep( -0.05, 0.25, wtNdotL );
}

// Apply soft self-shadow to direct lighting (stacks cleanly with Three's entity shadow map).
reflectedLight.directDiffuse *= mix( 0.22, 1.0, wtSelfShadow );
reflectedLight.directSpecular *= wtSelfShadow;

// Subtle cool/desaturated mineral tint in self-shadowed troughs.
float wtShadowMask = ( 1.0 - wtSelfShadow ) * smoothstep( 0.35, -0.08, wtNdotL ) * 0.55 + ( 1.0 - wtSelfShadow ) * 0.45;
reflectedLight.indirectDiffuse = mix(
  reflectedLight.indirectDiffuse,
  reflectedLight.indirectDiffuse * uShadowTintColor * 1.45,
  clamp( wtShadowMask * uShadowTintStrength, 0.0, 0.72 )
);

// Approximate subsurface scattering: wrap diffuse + warm terminator glow on thin dune crests.
float wtWrap = clamp( ( wtNdotL + uSssWrap ) / ( 1.0 + uSssWrap ), 0.0, 1.0 );
float wtTerminator = exp( -pow( ( wtNdotL - 0.05 ) * 4.2, 2.0 ) );
float wtThinCrest = ( 0.35 + 0.65 * wtCrestFactor ) * wtSandMask;
float wtSssLit = mix( 0.28, 1.0, wtSelfShadow );
reflectedLight.directDiffuse += diffuseColor.rgb * uSunGlowColor * (
  ( wtWrap * 0.22 + wtTerminator * 0.48 ) * wtThinCrest * uSssStrength * wtSssLit
);

// Sun glitter micro-facets at grazing angles using baked tileable glitter mask.
vec2 wtGlitterUv = wtTileUv * uGlitterTileScale + vec2( wtAlong * 0.03, -wtAcross * 0.02 );
float wtGlitterMask = texture2D( uBakedSurfaceMap, wtGlitterUv ).b * wtSandMask * wtRippleFade;
vec3 wtHalfV = normalize( wtSunDirV + wtViewDirV );
float wtNdotH = max( dot( normal, wtHalfV ), 0.0 );
float wtGrazing = pow( 1.0 - clamp( dot( normal, wtViewDirV ), 0.0, 1.0 ), 1.8 );
float wtSparkle = pow( wtNdotH, uGlitterPower ) * wtGlitterMask * ( 0.35 + 1.15 * wtGrazing );
reflectedLight.directSpecular += uSunGlowColor * wtSparkle * uGlitterStrength * wtSelfShadow;
`;

/**
 * Builds a single clipmap ring's `MeshPhysicalMaterial` injected via `onBeforeCompile`.
 * Keeps Three.js physical lights, shadow maps, and fog chunks intact.
 * All ring materials within the same tier share `customProgramCacheKey` so the GPU
 * compiles the shader program once.
 */
export function createSandMaterial(options: CreateSandMaterialOptions): SandMaterialHandle {
  const {
    tapeTexture,
    normalMap,
    surfaceMap,
    matchStats,
    qualityTier,
    seed,
    ringSpacing,
    hasParent,
    parentSpacing,
    config = worldConfig,
  } = options;

  const tCfg = config.terrain;
  const shadowSteps = tCfg.softShadowEnabled[qualityTier]
    ? config.tiers[qualityTier].softShadowSteps
    : 0;

  const desat = tCfg.sandDesaturation;
  const troughColor = desaturateThemeColor(theme.scene.sand.trough, desat);
  const baseColor = desaturateThemeColor(theme.scene.sand.base, desat);
  const slopeColor = desaturateThemeColor(theme.scene.sand.slope, desat);
  const crestColor = desaturateThemeColor(theme.scene.sand.crest, desat * 0.85);
  const rockColor = desaturateThemeColor(theme.scene.sand.rock, desat * 0.5);
  const rockHighlightColor = desaturateThemeColor(theme.scene.sand.rockHighlight, desat * 0.5);
  const shadowTintColor = desaturateThemeColor(theme.scene.rim.cool, 0.45);
  const spiceHintColor = desaturateThemeColor(theme.scene.rim.dust, 0.25);
  const sunGlowColor = desaturateThemeColor(theme.scene.sky[config.sun.colorToken], 0.15);

  const material = new MeshPhysicalMaterial({
    color: baseColor.clone(),
    roughness: tCfg.sandRoughnessPacked,
    metalness: 0.0,
    sheen: tCfg.sheenStrength,
    sheenRoughness: tCfg.sheenRoughness,
    sheenColor: crestColor.clone(),
    reflectivity: 0.22,
  });

  const ringUniforms: SandRingUniforms = {
    uRingSpacing: { value: ringSpacing },
    uSkirtDepth: { value: Math.max(1.5, ringSpacing * tCfg.skirtDepthFactor) },
    uHasParent: { value: hasParent ? 1.0 : 0.0 },
    uParentCenter: { value: new Vector2(0, 0) },
    uParentSpacing: { value: parentSpacing },
    uTime: { value: 0 },
    uSunDir: { value: new Vector3(config.sun.dir[0], config.sun.dir[1], config.sun.dir[2]).normalize() },
    uWindDir: { value: new Vector2(config.wind.dir[0], config.wind.dir[1]).normalize() },
    uWindSpeed: { value: config.wind.speed },
    uTapeGrid: { value: tapeTexture },
    uProcMean: { value: matchStats.procMean },
    uProcAmpScale: { value: matchStats.procAmpScale },
    uTapeMean: { value: matchStats.tapeMean },
    uWorldSeed: { value: seed },
  };

  const staticUniforms = {
    uRegionSize: { value: config.region.size },
    uWorldUnitsPerCell: { value: config.region.worldUnitsPerCell },
    uHeightScale: { value: config.region.heightScale },
    uDuneReliefScale: { value: config.region.duneReliefScale },
    uBlendWidth: { value: tCfg.blendWidth },
    uDuneWavelength: { value: config.dunes.wavelength },
    uDuneAmplitude: { value: config.dunes.amplitude },
    uWindAnisotropy: { value: config.dunes.windAnisotropy },
    uDomainWarp: { value: config.dunes.domainWarp },
    uSecondaryWavelength: { value: config.dunes.secondaryWavelength },
    uSecondaryAmplitude: { value: config.dunes.secondaryAmplitude },
    uRidgeSharpness: { value: config.dunes.ridgeSharpness },
    uRidgeOctaves: { value: tCfg.ridgeOctaves },
    uRidgeLacunarity: { value: tCfg.ridgeLacunarity },
    uRidgeGain: { value: tCfg.ridgeGain },
    uRidgeWarpFreq: { value: tCfg.ridgeWarpFreq },
    uAsymWindwardPower: { value: tCfg.asymWindwardPower },
    uAsymSlipFacePower: { value: tCfg.asymSlipFacePower },
    uAsymCrestBias: { value: tCfg.asymCrestBias },
    uCrestRippleFreq: { value: tCfg.crestRippleFreq },
    uCrestRippleAmp: { value: tCfg.crestRippleAmp },
    uDetailAmp: { value: config.detailAmp },
    uRockOutcropScale: { value: tCfg.rockOutcropScale },
    uRockOutcropThreshold: { value: tCfg.rockOutcropThreshold },
    uRockOutcropSoftness: { value: tCfg.rockOutcropSoftness },
    uRockOutcropHeight: { value: tCfg.rockOutcropHeight },
    uGeomorphStart: { value: tCfg.geomorphStart },
    uGeomorphEnd: { value: tCfg.geomorphEnd },
    uBakedNormalMap: { value: normalMap },
    uBakedSurfaceMap: { value: surfaceMap },
    uRippleTileMeters: { value: tCfg.rippleTileMeters },
    uNormalStrength: { value: tCfg.normalStrength },
    uRippleFadeStart: { value: tCfg.rippleFadeStart },
    uRippleFadeEnd: { value: tCfg.rippleFadeEnd },
    uMacroNormalEps: { value: tCfg.macroNormalEps },
    uShadowRayMaxDist: { value: tCfg.shadowRayMaxDist },
    uShadowSoftness: { value: tCfg.shadowSoftness },
    uShadowBias: { value: tCfg.shadowBias },
    uShadowTintStrength: { value: tCfg.shadowTintStrength },
    uSandRoughnessPacked: { value: tCfg.sandRoughnessPacked },
    uSandRoughnessLoose: { value: tCfg.sandRoughnessLoose },
    uRockRoughness: { value: tCfg.rockRoughness },
    uCavityAoStrength: { value: tCfg.cavityAoStrength },
    uGlitterStrength: { value: tCfg.glitterStrength },
    uGlitterPower: { value: tCfg.glitterPower },
    uGlitterTileScale: { value: tCfg.glitterTileScale },
    uStreakScale: { value: tCfg.streakScale },
    uStreakSpeed: { value: tCfg.streakSpeed },
    uStreakStrength: { value: tCfg.streakStrength },
    uSssWrap: { value: tCfg.sssWrap },
    uSssStrength: { value: tCfg.sssStrength },
    uSpiceTintStrength: { value: tCfg.spiceTintStrength },
    uSandTroughColor: { value: troughColor },
    uSandBaseColor: { value: baseColor },
    uSandSlopeColor: { value: slopeColor },
    uSandCrestColor: { value: crestColor },
    uRockColor: { value: rockColor },
    uRockHighlightColor: { value: rockHighlightColor },
    uShadowTintColor: { value: shadowTintColor },
    uSpiceHintColor: { value: spiceHintColor },
    uSunGlowColor: { value: sunGlowColor },
  };

  const fragmentPars = buildSandFragmentPars(shadowSteps);

  material.customProgramCacheKey = () => `arrakis-sand-clipmap-v1-sh${shadowSteps}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, staticUniforms, ringUniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SAND_VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SAND_VERTEX_BEGIN}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${SAND_FRAGMENT_COLOR}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n${SAND_FRAGMENT_ROUGHNESS}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${SAND_FRAGMENT_NORMALS}`,
      )
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${SAND_FRAGMENT_AO}`)
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>\n${SAND_FRAGMENT_LIGHTING}`,
      );
  };
  material.needsUpdate = true;

  return {
    material,
    uniforms: ringUniforms,
    dispose: () => {
      material.dispose();
    },
  };
}
