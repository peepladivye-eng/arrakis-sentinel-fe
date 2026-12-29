import {
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  LinearFilter,
  RedFormat,
  UnsignedByteType,
  Vector2,
  Vector3,
  type Fog,
  type FogExp2,
  type Material,
  type Scene,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { getSkyTokenColor } from '../sky/colorSpace';
import type { WorldEnv, WorldEnvRef } from '../types';
import {
  clamp01,
  computeHorizonFogColor,
  densityFromWeather,
  packStormFieldTextureData,
} from './fogMath';

export interface ApplyWorldFogOptions {
  /** Target Three.js scene receiving atmospheric fog/aerial perspective settings. */
  scene: Scene;
  /** Shared per-frame environment ref (sun dir, weather density01, visibilityM). */
  envRef: WorldEnvRef;
  /** Active quality tier controlling `worldConfig.tiers[tier].fogQuality`. */
  qualityTier: QualityTierName;
  /** Optional single material to patch immediately with world fog chunks. */
  material?: Material;
}

export interface WorldFogHandle {
  /** Syncs fog uniforms & storm field texture from the latest `WorldEnv` inside `useFrame`. */
  update: (env: WorldEnv) => void;
  /** Patches an individual material with the shared world fog uniforms & GLSL chunks. */
  patchMaterial: (material: Material) => void;
  /** Shared 64x64 storm field DataTexture owned by this fog handle. */
  stormTexture: DataTexture;
  /** Restores/cleans up fog hooks and releases GPU resources. */
  dispose: () => void;
}

export interface WorldFogUniforms {
  [uniform: string]: { value: unknown };
  uWorldFogColor: { value: Color };
  uWorldFogSunColor: { value: Color };
  uWorldFogSunDir: { value: Vector3 };
  uWorldFogWindDir: { value: Vector2 };
  uWorldFogDensity: { value: number };
  uWorldFogVisibilityM: { value: number };
  uWorldFogDensity01: { value: number };
  uWorldFogMaxFactor: { value: number };
  uWorldFogHeightBase: { value: number };
  uWorldFogHeightFalloff: { value: number };
  uWorldFogHeightScale: { value: number };
  uWorldFogInScatterStrength: { value: number };
  uWorldFogInScatterG: { value: number };
  uWorldFogRegionSize: { value: number };
  uWorldFogStormMultiplier: { value: number };
  uWorldFogNoiseScale: { value: number };
  uWorldFogNoiseStrength: { value: number };
  uWorldFogNoiseSpeed: { value: number };
  uWorldFogTime: { value: number };
  uWorldFogEnableNoise: { value: number };
  uWorldFogEnableInScatter: { value: number };
  uWorldFogStormTex: { value: DataTexture };
}

interface PatchedMaterialRecord {
  material: Material;
  prevOnBeforeCompile: Material['onBeforeCompile'];
  prevCustomProgramCacheKey: Material['customProgramCacheKey'];
}

interface SceneFogState {
  uniforms: WorldFogUniforms;
  stormTexture: DataTexture;
  stormBytes: Uint8Array;
  lastStormFieldRef: Float32Array | null;
  patched: Set<Material>;
  records: PatchedMaterialRecord[];
  savedSceneFog: Fog | FogExp2 | null;
  didCaptureSceneFog: boolean;
  refCount: number;
  lastTraverseCheck: number;
}

const sceneFogStates = new WeakMap<Scene, SceneFogState>();

const WORLD_FOG_VERTEX_PARS = /* glsl */ `
varying float vWorldFogDepth;
varying vec3 vWorldFogPos;
`;

const WORLD_FOG_VERTEX_BODY = /* glsl */ `
vWorldFogDepth = -mvPosition.z;
vec4 wfWorldPos = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  wfWorldPos = batchingMatrix * wfWorldPos;
#endif
#ifdef USE_INSTANCING
  wfWorldPos = instanceMatrix * wfWorldPos;
#endif
wfWorldPos = modelMatrix * wfWorldPos;
vWorldFogPos = wfWorldPos.xyz;
`;

const WORLD_FOG_FRAGMENT_PARS = /* glsl */ `
uniform vec3 uWorldFogColor;
uniform vec3 uWorldFogSunColor;
uniform vec3 uWorldFogSunDir;
uniform vec2 uWorldFogWindDir;
uniform float uWorldFogDensity;
uniform float uWorldFogVisibilityM;
uniform float uWorldFogDensity01;
uniform float uWorldFogMaxFactor;
uniform float uWorldFogHeightBase;
uniform float uWorldFogHeightFalloff;
uniform float uWorldFogHeightScale;
uniform float uWorldFogInScatterStrength;
uniform float uWorldFogInScatterG;
uniform float uWorldFogRegionSize;
uniform float uWorldFogStormMultiplier;
uniform float uWorldFogNoiseScale;
uniform float uWorldFogNoiseStrength;
uniform float uWorldFogNoiseSpeed;
uniform float uWorldFogTime;
uniform float uWorldFogEnableNoise;
uniform float uWorldFogEnableInScatter;
uniform sampler2D uWorldFogStormTex;

varying float vWorldFogDepth;
varying vec3 vWorldFogPos;

float wfHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float wfValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(wfHash(i + vec2(0.0, 0.0)), wfHash(i + vec2(1.0, 0.0)), u.x),
    mix(wfHash(i + vec2(0.0, 1.0)), wfHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float wfMiePhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(0.001, 1.0 + g2 - 2.0 * g * cosTheta);
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
}
`;

// Applied right BEFORE <tonemapping_fragment> so fog blends strictly in linear HDR space.
const WORLD_FOG_FRAGMENT_BODY = /* glsl */ `
{
  float wfDist = max(0.0, vWorldFogDepth);
  float wfHalf = uWorldFogRegionSize * 0.5;
  vec2 wfUv = (vWorldFogPos.xz + wfHalf) / uWorldFogRegionSize;
  float wfInside = step(0.0, wfUv.x) * step(wfUv.x, 1.0) * step(0.0, wfUv.y) * step(wfUv.y, 1.0);
  float wfEdgeX = min(wfUv.x, 1.0 - wfUv.x);
  float wfEdgeZ = min(wfUv.y, 1.0 - wfUv.y);
  float wfEdgeFade = clamp(min(wfEdgeX, wfEdgeZ) / 0.12, 0.0, 1.0);
  float wfStormSample = texture2D(uWorldFogStormTex, clamp(wfUv, 0.0, 1.0)).r * wfInside * wfEdgeFade;

  float wfStormMult = 1.0 + wfStormSample * uWorldFogStormMultiplier;
  if (uWorldFogEnableNoise > 0.5) {
    vec2 wfAdvect = uWorldFogWindDir * (uWorldFogTime * uWorldFogNoiseSpeed);
    vec2 wfNuv = vWorldFogPos.xz * uWorldFogNoiseScale - wfAdvect;
    float wfNoise = wfValueNoise(wfNuv) * 0.65 + wfValueNoise(wfNuv * 2.13 + vec2(3.7, -1.9)) * 0.35;
    float wfNoiseWeight = (0.28 + wfStormSample * 0.72 + uWorldFogDensity01 * 0.45);
    wfStormMult *= 1.0 + (wfNoise - 0.5) * 2.0 * uWorldFogNoiseStrength * wfNoiseWeight;
  }

  float wfAvgY = 0.5 * (vWorldFogPos.y + cameraPosition.y) - uWorldFogHeightBase;
  float wfHeightAtten = exp(-max(0.0, wfAvgY) * uWorldFogHeightFalloff * uWorldFogHeightScale);
  float wfEffDensity = max(0.0, uWorldFogDensity * wfStormMult);
  float wfOptical = wfEffDensity * wfDist * (0.35 + 0.65 * wfHeightAtten);
  float wfFactor = clamp(
    1.0 - exp(-wfOptical * wfOptical * 1.4 - wfOptical * 0.85),
    0.0,
    uWorldFogMaxFactor
  );

  vec3 wfFogRgb = uWorldFogColor;
  if (uWorldFogEnableInScatter > 0.5) {
    vec3 wfViewDir = normalize(vWorldFogPos - cameraPosition);
    float wfCos = dot(wfViewDir, normalize(uWorldFogSunDir));
    float wfMie = clamp(wfMiePhase(wfCos, uWorldFogInScatterG) * 0.42, 0.0, 1.5);
    wfFogRgb += uWorldFogSunColor * wfMie * uWorldFogInScatterStrength;
  }

  gl_FragColor.rgb = mix(gl_FragColor.rgb, wfFogRgb, wfFactor);
}
`;

function createFogUniforms(
  env: WorldEnv,
  qualityTier: QualityTierName,
  stormTexture: DataTexture,
): WorldFogUniforms {
  const fog = worldConfig.fog;
  const fogQuality = worldConfig.tiers[qualityTier].fogQuality;
  const qFlags = fog.qualityFlags[fogQuality];

  return {
    uWorldFogColor: { value: computeHorizonFogColor(env.weather.density01) },
    uWorldFogSunColor: { value: getSkyTokenColor(env.sun.colorToken) },
    uWorldFogSunDir: { value: new Vector3(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2]).normalize() },
    uWorldFogWindDir: { value: new Vector2(env.wind.dir[0], env.wind.dir[1]).normalize() },
    uWorldFogDensity: {
      value: densityFromWeather(env.weather.density01, env.weather.visibilityM),
    },
    uWorldFogVisibilityM: { value: env.weather.visibilityM },
    uWorldFogDensity01: { value: clamp01(env.weather.density01) },
    uWorldFogMaxFactor: { value: fog.maxDistanceFactor },
    uWorldFogHeightBase: { value: fog.heightBase },
    uWorldFogHeightFalloff: { value: fog.heightFalloff },
    uWorldFogHeightScale: { value: fog.heightScale },
    uWorldFogInScatterStrength: { value: fog.inScatterStrength },
    uWorldFogInScatterG: { value: fog.inScatterG },
    uWorldFogRegionSize: { value: worldConfig.region.size },
    uWorldFogStormMultiplier: { value: fog.stormFieldMultiplier },
    uWorldFogNoiseScale: { value: fog.stormNoiseScale },
    uWorldFogNoiseStrength: { value: fog.stormNoiseStrength },
    uWorldFogNoiseSpeed: { value: fog.stormNoiseSpeed },
    uWorldFogTime: { value: env.timeSec },
    uWorldFogEnableNoise: { value: qFlags.enableNoise ? 1 : 0 },
    uWorldFogEnableInScatter: { value: qFlags.enableInScatter ? 1 : 0 },
    uWorldFogStormTex: { value: stormTexture },
  };
}

function getOrCreateSceneFogState(
  scene: Scene,
  env: WorldEnv,
  qualityTier: QualityTierName,
): SceneFogState {
  const existing = sceneFogStates.get(scene);
  if (existing) {
    existing.refCount += 1;
    const qFlags = worldConfig.fog.qualityFlags[worldConfig.tiers[qualityTier].fogQuality];
    existing.uniforms.uWorldFogEnableNoise.value = qFlags.enableNoise ? 1 : 0;
    existing.uniforms.uWorldFogEnableInScatter.value = qFlags.enableInScatter ? 1 : 0;
    return existing;
  }

  const size = worldConfig.weather.gridSize;
  const stormBytes = new Uint8Array(size * size);
  packStormFieldTextureData(env.weather.stormField, stormBytes);
  const stormTexture = new DataTexture(stormBytes, size, size, RedFormat, UnsignedByteType);
  stormTexture.name = 'arrakis-world-fog-storm-field';
  stormTexture.minFilter = LinearFilter;
  stormTexture.magFilter = LinearFilter;
  stormTexture.wrapS = ClampToEdgeWrapping;
  stormTexture.wrapT = ClampToEdgeWrapping;
  stormTexture.generateMipmaps = false;
  stormTexture.flipY = false;
  stormTexture.needsUpdate = true;

  const state: SceneFogState = {
    uniforms: createFogUniforms(env, qualityTier, stormTexture),
    stormTexture,
    stormBytes,
    lastStormFieldRef: env.weather.stormField,
    patched: new Set<Material>(),
    records: [],
    savedSceneFog: scene.fog,
    didCaptureSceneFog: true,
    refCount: 1,
    lastTraverseCheck: -1,
  };
  sceneFogStates.set(scene, state);
  return state;
}

function isEligibleMaterial(material: Material): boolean {
  if (material.userData?.skipWorldFog === true) return false;
  // Only patch Three.js built-in materials that expose the standard fog/tonemapping chunks.
  const t = material.type;
  return (
    t === 'MeshStandardMaterial' ||
    t === 'MeshPhysicalMaterial' ||
    t === 'MeshLambertMaterial' ||
    t === 'MeshPhongMaterial' ||
    t === 'MeshBasicMaterial'
  );
}

/**
 * Replaces Three.js fog chunks on a shader program definition with the Arrakis world fog model.
 * Exported for pure unit tests verifying shader transformation correctness.
 */
export function injectWorldFogChunks(
  shader: Pick<WebGLProgramParametersWithUniforms, 'vertexShader' | 'fragmentShader'>,
): void {
  if (shader.vertexShader.includes('#include <fog_pars_vertex>')) {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <fog_pars_vertex>',
      WORLD_FOG_VERTEX_PARS,
    );
  }
  if (shader.vertexShader.includes('#include <fog_vertex>')) {
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', WORLD_FOG_VERTEX_BODY);
  }
  if (shader.fragmentShader.includes('#include <fog_pars_fragment>')) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_pars_fragment>',
      WORLD_FOG_FRAGMENT_PARS,
    );
  }
  if (shader.fragmentShader.includes('#include <fog_fragment>')) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      '/* world fog applied pre-tonemapping in linear space */',
    );
  }
  if (shader.fragmentShader.includes('#include <tonemapping_fragment>')) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `${WORLD_FOG_FRAGMENT_BODY}\n#include <tonemapping_fragment>`,
    );
  }
}

function patchSingleMaterial(state: SceneFogState, material: Material): void {
  if (state.patched.has(material) || !isEligibleMaterial(material)) return;
  state.patched.add(material);

  const prevOnBeforeCompile = material.onBeforeCompile;
  const prevCustomProgramCacheKey = material.customProgramCacheKey;

  state.records.push({
    material,
    prevOnBeforeCompile,
    prevCustomProgramCacheKey,
  });

  material.customProgramCacheKey = () => {
    const baseKey = prevCustomProgramCacheKey ? prevCustomProgramCacheKey.call(material) : '';
    return `${baseKey}|arrakis-world-fog-v1`;
  };

  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile.call(material, shader, renderer);
    }
    Object.assign(shader.uniforms, state.uniforms);
    injectWorldFogChunks(shader);
  };

  material.needsUpdate = true;
}

function patchEligibleSceneMaterials(scene: Scene, state: SceneFogState): void {
  scene.traverse((obj) => {
    if (obj.userData?.skipWorldFog === true) return;
    const candidate = obj as { material?: Material | Material[] };
    const mat = candidate.material;
    if (!mat) return;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i += 1) {
        const entry = mat[i];
        if (entry) patchSingleMaterial(state, entry);
      }
    } else {
      patchSingleMaterial(state, mat);
    }
  });
}

function syncFogUniformsFromEnv(state: SceneFogState, env: WorldEnv): void {
  const u = state.uniforms;
  computeHorizonFogColor(env.weather.density01, u.uWorldFogColor.value);
  getSkyTokenColor(env.sun.colorToken, u.uWorldFogSunColor.value);
  u.uWorldFogSunDir.value.set(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2]).normalize();
  u.uWorldFogWindDir.value.set(env.wind.dir[0], env.wind.dir[1]).normalize();
  u.uWorldFogDensity.value = densityFromWeather(env.weather.density01, env.weather.visibilityM);
  u.uWorldFogVisibilityM.value = env.weather.visibilityM;
  u.uWorldFogDensity01.value = clamp01(env.weather.density01);
  u.uWorldFogTime.value = env.timeSec;

  if (env.weather.stormField !== state.lastStormFieldRef) {
    state.lastStormFieldRef = env.weather.stormField;
    packStormFieldTextureData(env.weather.stormField, state.stormBytes);
    state.stormTexture.needsUpdate = true;
  }
}

/**
 * Applies Arrakis height-exponential + distance + Mie in-scatter + storm-field fog
 * to a single material or across all eligible scene materials through one shared helper.
 * Disables legacy `scene.fog` (`fogExp2`) while `worldConfig.enabled` is true.
 */
export function applyWorldFog({
  scene,
  envRef,
  qualityTier,
  material,
}: ApplyWorldFogOptions): WorldFogHandle {
  const state = getOrCreateSceneFogState(scene, envRef.current, qualityTier);

  // Remove legacy fogExp2 when world.enabled so distant terrain reaches the hazy horizon.
  if (worldConfig.enabled && scene.fog !== null) {
    if (!state.didCaptureSceneFog) {
      state.savedSceneFog = scene.fog;
      state.didCaptureSceneFog = true;
    }
    scene.fog = null;
  }

  if (material) {
    patchSingleMaterial(state, material);
  } else {
    patchEligibleSceneMaterials(scene, state);
  }

  syncFogUniformsFromEnv(state, envRef.current);

  const patchMaterial = (target: Material): void => {
    patchSingleMaterial(state, target);
  };

  const update = (env: WorldEnv): void => {
    // Guard against legacy TerrainLighting re-attaching fogExp2 after mount.
    if (worldConfig.enabled && scene.fog !== null) {
      state.savedSceneFog = scene.fog;
      state.didCaptureSceneFog = true;
      scene.fog = null;
    }

    syncFogUniformsFromEnv(state, env);

    // Periodically catch newly mounted entity/terrain materials without per-frame traversal.
    if (!material && (state.lastTraverseCheck < 0 || env.timeSec - state.lastTraverseCheck > 1.0)) {
      state.lastTraverseCheck = env.timeSec;
      patchEligibleSceneMaterials(scene, state);
    }
  };

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    state.refCount -= 1;
    if (state.refCount > 0) return;

    for (let i = 0; i < state.records.length; i += 1) {
      const rec = state.records[i];
      if (!rec) continue;
      rec.material.onBeforeCompile = rec.prevOnBeforeCompile;
      rec.material.customProgramCacheKey = rec.prevCustomProgramCacheKey;
      rec.material.needsUpdate = true;
    }
    state.records.length = 0;
    state.patched.clear();
    state.stormTexture.dispose();

    if (state.didCaptureSceneFog) {
      scene.fog = state.savedSceneFog;
    }
    sceneFogStates.delete(scene);
  };

  return {
    update,
    patchMaterial,
    stormTexture: state.stormTexture,
    dispose,
  };
}
