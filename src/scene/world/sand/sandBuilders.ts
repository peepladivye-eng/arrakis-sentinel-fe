import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  OctahedronGeometry,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { theme } from '../../../theme/theme';
import { createFxSeededRng } from '../../fx/rng';
import type { SandEmitterPool } from './sandDisturbanceMath';

const IDENTITY_MATRIX = new Matrix4();

/**
 * Generates deterministic per-instance seed tuples `(angle01, speed01, phase01, size01)`
 * using Lane FX's shared Mulberry32 PRNG (no `Math.random()`).
 */
export function buildDeterministicInstanceSeeds(count: number, seed: number): Float32Array {
  const safeCount = Math.max(0, Math.floor(count));
  const out = new Float32Array(safeCount * 4);
  const rng = createFxSeededRng(seed);
  for (let i = 0; i < safeCount; i += 1) {
    const base = i * 4;
    out[base] = rng();
    out[base + 1] = rng();
    out[base + 2] = rng();
    out[base + 3] = 0.65 + rng() * 0.7;
  }
  return out;
}

/**
 * CPU reference ballistic evaluation mirroring the SandGrains vertex shader.
 * Used by unit tests to verify determinism, gravity drop, and wind drift bounds.
 */
export function evaluateBallisticGrainPosition(
  originX: number,
  originY: number,
  originZ: number,
  radius: number,
  strength: number,
  kindCode: number,
  spawnTimeSec: number,
  cycleSec: number,
  seedAngle01: number,
  seedSpeed01: number,
  seedPhase01: number,
  timeSec: number,
  windDirX: number = worldConfig.wind.dir[0],
  windDirZ: number = worldConfig.wind.dir[1],
  windSpeed: number = worldConfig.wind.speed,
): [number, number, number] {
  const cfg = worldConfig.sand.grains;
  const safeCycle = Math.max(0.05, cycleSec);
  const rawAge = (timeSec - spawnTimeSec + seedPhase01 * safeCycle) / safeCycle;
  const age = (rawAge - Math.floor(rawAge)) * safeCycle;

  const isWorm = kindCode < 0.5;
  const speedMin = isWorm ? cfg.wormLaunchSpeedMin : cfg.thumperLaunchSpeedMin;
  const speedMax = isWorm ? cfg.wormLaunchSpeedMax : cfg.thumperLaunchSpeedMax;
  const speed = (speedMin + (speedMax - speedMin) * seedSpeed01) * (0.65 + 0.55 * strength);

  const angle = seedAngle01 * Math.PI * 2;
  const fracElev = seedAngle01 * 7.13 + seedSpeed01 * 3.71;
  const elev = 0.65 + (fracElev - Math.floor(fracElev)) * 0.6;
  const radialStart = radius * (0.08 + 0.35 * seedPhase01);

  const sx = originX + Math.cos(angle) * radialStart;
  const sy = originY;
  const sz = originZ + Math.sin(angle) * radialStart;

  const vx = Math.cos(angle) * speed * 0.55;
  const vy = speed * elev;
  const vz = Math.sin(angle) * speed * 0.55;

  const drift = windSpeed * cfg.windDriftFactor * age * age * 0.35;
  const x = sx + vx * age + windDirX * drift;
  const y = Math.max(originY - 0.12, sy + vy * age - 0.5 * cfg.gravity * age * age);
  const z = sz + vz * age + windDirZ * drift;
  return [x, y, z];
}

function computeFogDensityFactor(density01: number, visibilityM: number): number {
  const safeVis = Math.max(200, visibilityM);
  const visFactor = 2.4 / safeVis;
  return Math.max(0.0004, visFactor + density01 * 0.011);
}

function populateEmitterInstanceAttributes(
  pool: SandEmitterPool,
  totalCount: number,
  cycleSec: number,
  originArr: Float32Array,
  spawnArr: Float32Array,
): number {
  const activeCount = pool.count;
  if (activeCount <= 0 || totalCount <= 0) {
    return 0;
  }

  for (let i = 0; i < totalCount; i += 1) {
    const emitter = pool.items[i % activeCount];
    const base = i * 4;
    if (!emitter || !emitter.active) {
      spawnArr[base + 3] = 0;
      continue;
    }
    originArr[base] = emitter.x;
    originArr[base + 1] = emitter.y;
    originArr[base + 2] = emitter.z;
    originArr[base + 3] = emitter.radius;

    spawnArr[base] = emitter.spawnTimeSec;
    spawnArr[base + 1] = emitter.kind === 'worm' ? cycleSec : cycleSec * 0.85;
    spawnArr[base + 2] = emitter.kind === 'worm' ? 0 : 1;
    spawnArr[base + 3] = emitter.strength;
  }

  return totalCount;
}

/* -------------------------------------------------------------------------- */
/* 1. SandGrains (1 instanced draw call)                                      */
/* -------------------------------------------------------------------------- */

export interface SandGrainsResources {
  mesh: InstancedMesh;
  geometry: OctahedronGeometry;
  material: ShaderMaterial;
  originAttr: InstancedBufferAttribute;
  spawnAttr: InstancedBufferAttribute;
  maxCount: number;
  update: (
    pool: SandEmitterPool,
    timeSec: number,
    windDirX: number,
    windDirZ: number,
    windSpeed: number,
    sunDir: readonly [number, number, number],
    density01: number,
    visibilityM: number,
  ) => number;
  dispose: () => void;
}

export function createSandGrainsResources(
  qualityTier: QualityTierName,
  seed: number = worldConfig.sand.defaultSeed,
): SandGrainsResources {
  const cfg = worldConfig.sand.grains;
  const maxCount = worldConfig.sand.tiers[qualityTier].grainCount;

  const geometry = new OctahedronGeometry(cfg.size, 0);
  const seeds = buildDeterministicInstanceSeeds(maxCount, seed ^ 0x4f1bbcdc);
  const origins = new Float32Array(maxCount * 4);
  const spawns = new Float32Array(maxCount * 4);

  const seedAttr = new InstancedBufferAttribute(seeds, 4);
  const originAttr = new InstancedBufferAttribute(origins, 4);
  const spawnAttr = new InstancedBufferAttribute(spawns, 4);
  originAttr.setUsage(DynamicDrawUsage);
  spawnAttr.setUsage(DynamicDrawUsage);

  geometry.setAttribute('aSeed', seedAttr);
  geometry.setAttribute('aOrigin', originAttr);
  geometry.setAttribute('aSpawn', spawnAttr);

  const uniforms = {
    uTime: { value: 0 },
    uGravity: { value: cfg.gravity },
    uWindDir: { value: new Vector2(worldConfig.wind.dir[0], worldConfig.wind.dir[1]) },
    uWindSpeed: { value: worldConfig.wind.speed },
    uWindDrift: { value: cfg.windDriftFactor },
    uWormSpeedRange: { value: new Vector2(cfg.wormLaunchSpeedMin, cfg.wormLaunchSpeedMax) },
    uThumperSpeedRange: {
      value: new Vector2(cfg.thumperLaunchSpeedMin, cfg.thumperLaunchSpeedMax),
    },
    uSunDir: {
      value: new Vector3(worldConfig.sun.dir[0], worldConfig.sun.dir[1], worldConfig.sun.dir[2]),
    },
    uBaseColor: { value: new Color(theme.scene.sand[cfg.baseColorToken]) },
    uCrestColor: { value: new Color(theme.scene.sand[cfg.crestColorToken]) },
    uRimColor: { value: new Color(theme.scene.rim[cfg.dustRimColorToken]) },
    uFogColor: { value: new Color(theme.scene.fog.clear) },
    uFogStormColor: { value: new Color(theme.scene.fog.storm) },
    uFogDensity: {
      value: computeFogDensityFactor(
        worldConfig.weather.baseDensity,
        worldConfig.weather.clearVisibilityM,
      ),
    },
    uStormMix: { value: worldConfig.weather.baseDensity },
  };

  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute vec4 aOrigin;
      attribute vec4 aSpawn;

      uniform float uTime;
      uniform float uGravity;
      uniform vec2 uWindDir;
      uniform float uWindSpeed;
      uniform float uWindDrift;
      uniform vec2 uWormSpeedRange;
      uniform vec2 uThumperSpeedRange;
      uniform vec3 uSunDir;

      varying float vLife;
      varying float vLight;
      varying float vFogDepth;
      varying float vKind;

      void main() {
        float strength = aSpawn.w;
        if (strength <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vLife = 0.0;
          vLight = 0.0;
          vFogDepth = 0.0;
          vKind = 0.0;
          return;
        }

        float cycle = max(0.05, aSpawn.y);
        float age = mod(uTime - aSpawn.x + aSeed.z * cycle, cycle);
        float life01 = clamp(age / cycle, 0.0, 1.0);
        vLife = sin(life01 * 3.14159265) * strength;
        vKind = aSpawn.z;

        bool isWorm = aSpawn.z < 0.5;
        vec2 speedRange = isWorm ? uWormSpeedRange : uThumperSpeedRange;
        float speed = mix(speedRange.x, speedRange.y, aSeed.y) * (0.65 + 0.55 * strength);
        float angle = aSeed.x * 6.2831853;
        float elev = mix(0.65, 1.25, fract(aSeed.x * 7.13 + aSeed.y * 3.71));
        float radialStart = aOrigin.w * (0.08 + 0.35 * aSeed.z);

        vec3 startPos = aOrigin.xyz + vec3(cos(angle), 0.0, sin(angle)) * radialStart;
        vec3 vel = vec3(cos(angle) * speed * 0.55, speed * elev, sin(angle) * speed * 0.55);

        vec3 worldCenter = startPos + vel * age + vec3(0.0, -0.5 * uGravity * age * age, 0.0);
        float drift = uWindSpeed * uWindDrift * age * age * 0.35;
        worldCenter.xz += uWindDir * drift;
        worldCenter.y = max(aOrigin.y - 0.12, worldCenter.y);

        float scale = aSeed.w * (0.45 + 0.85 * strength) * (1.0 - life01 * 0.45);
        vec3 worldPos = worldCenter + position * scale;

        vec3 n = normalize(normal);
        vLight = clamp(dot(n, normalize(uSunDir)) * 0.5 + 0.5, 0.15, 1.0);

        vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uCrestColor;
      uniform vec3 uRimColor;
      uniform vec3 uFogColor;
      uniform vec3 uFogStormColor;
      uniform float uFogDensity;
      uniform float uStormMix;

      varying float vLife;
      varying float vLight;
      varying float vFogDepth;
      varying float vKind;

      void main() {
        float alpha = clamp(vLife * 1.15, 0.0, 0.95);
        if (alpha < 0.02) discard;

        vec3 grainColor = mix(uBaseColor, uCrestColor, vLight);
        grainColor = mix(grainColor, uRimColor, (1.0 - vKind) * 0.22);

        float fogFactor = 1.0 - exp(-pow(max(vFogDepth, 0.0) * uFogDensity, 2.0));
        vec3 fogTint = mix(uFogColor, uFogStormColor, clamp(uStormMix, 0.0, 1.0));
        vec3 finalColor = mix(grainColor, fogTint, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(finalColor, alpha * (1.0 - fogFactor * 0.55));
      }
    `,
  });

  const mesh = new InstancedMesh(geometry, material, maxCount);
  mesh.name = 'sand-grains-instanced';
  mesh.frustumCulled = false;
  mesh.count = 0;

  for (let i = 0; i < maxCount; i += 1) {
    mesh.setMatrixAt(i, IDENTITY_MATRIX);
  }
  mesh.instanceMatrix.needsUpdate = true;

  const update: SandGrainsResources['update'] = (
    pool,
    timeSec,
    windDirX,
    windDirZ,
    windSpeed,
    sunDir,
    density01,
    visibilityM,
  ) => {
    const active = populateEmitterInstanceAttributes(
      pool,
      maxCount,
      cfg.cycleSec,
      originAttr.array as Float32Array,
      spawnAttr.array as Float32Array,
    );
    mesh.count = active;
    if (active > 0) {
      originAttr.needsUpdate = true;
      spawnAttr.needsUpdate = true;
    }

    uniforms.uTime.value = timeSec;
    uniforms.uWindDir.value.set(windDirX, windDirZ);
    uniforms.uWindSpeed.value = windSpeed;
    uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]);
    uniforms.uFogDensity.value = computeFogDensityFactor(density01, visibilityM);
    uniforms.uStormMix.value = density01;
    return active;
  };

  return {
    mesh,
    geometry,
    material,
    originAttr,
    spawnAttr,
    maxCount,
    update,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 2. DustPlume (1 instanced draw call)                                       */
/* -------------------------------------------------------------------------- */

export interface DustPlumeResources {
  mesh: InstancedMesh;
  geometry: PlaneGeometry;
  material: ShaderMaterial;
  originAttr: InstancedBufferAttribute;
  spawnAttr: InstancedBufferAttribute;
  maxCount: number;
  update: (
    pool: SandEmitterPool,
    timeSec: number,
    windDirX: number,
    windDirZ: number,
    windSpeed: number,
    sunDir: readonly [number, number, number],
    sunIntensity: number,
    density01: number,
    visibilityM: number,
  ) => number;
  dispose: () => void;
}

export function createDustPlumeResources(
  qualityTier: QualityTierName,
  seed: number = worldConfig.sand.defaultSeed,
): DustPlumeResources {
  const cfg = worldConfig.sand.plume;
  const maxCount = worldConfig.sand.tiers[qualityTier].plumeCount;

  const geometry = new PlaneGeometry(1, 1);
  const seeds = buildDeterministicInstanceSeeds(maxCount, seed ^ 0x85ebca6b);
  const origins = new Float32Array(maxCount * 4);
  const spawns = new Float32Array(maxCount * 4);

  const seedAttr = new InstancedBufferAttribute(seeds, 4);
  const originAttr = new InstancedBufferAttribute(origins, 4);
  const spawnAttr = new InstancedBufferAttribute(spawns, 4);
  originAttr.setUsage(DynamicDrawUsage);
  spawnAttr.setUsage(DynamicDrawUsage);

  geometry.setAttribute('aSeed', seedAttr);
  geometry.setAttribute('aOrigin', originAttr);
  geometry.setAttribute('aSpawn', spawnAttr);

  const uniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new Vector2(worldConfig.wind.dir[0], worldConfig.wind.dir[1]) },
    uWindSpeed: { value: worldConfig.wind.speed },
    uWindDrift: { value: cfg.windDriftFactor },
    uRiseRange: { value: new Vector2(cfg.riseSpeedMin, cfg.riseSpeedMax) },
    uSpreadRadius: { value: cfg.spreadRadius },
    uSizeRange: { value: new Vector2(cfg.startSize, cfg.endSize) },
    uOpacity: { value: cfg.opacity },
    uThumperOpacityScale: { value: cfg.thumperOpacityScale },
    uSunDir: {
      value: new Vector3(worldConfig.sun.dir[0], worldConfig.sun.dir[1], worldConfig.sun.dir[2]),
    },
    uSunIntensity: { value: worldConfig.sun.intensity },
    uDustColor: { value: new Color(theme.scene.rim[cfg.dustColorToken]) },
    uSunColor: { value: new Color(theme.scene.sky[cfg.sunColorToken]) },
    uAmbientColor: { value: new Color(theme.scene.sky[cfg.ambientColorToken]) },
    uFogColor: { value: new Color(theme.scene.fog[cfg.fogClearColorToken]) },
    uFogStormColor: { value: new Color(theme.scene.fog[cfg.fogStormColorToken]) },
    uFogDensity: {
      value: computeFogDensityFactor(
        worldConfig.weather.baseDensity,
        worldConfig.weather.clearVisibilityM,
      ),
    },
    uStormMix: { value: worldConfig.weather.baseDensity },
  };

  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute vec4 aOrigin;
      attribute vec4 aSpawn;

      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindSpeed;
      uniform float uWindDrift;
      uniform vec2 uRiseRange;
      uniform float uSpreadRadius;
      uniform vec2 uSizeRange;
      uniform vec3 uSunDir;

      varying vec2 vUv;
      varying float vLife;
      varying float vSeed;
      varying float vKind;
      varying float vStrength;
      varying float vFogDepth;
      varying float vSunFacing;

      void main() {
        float strength = aSpawn.w;
        if (strength <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vUv = uv;
          vLife = 0.0;
          vSeed = 0.0;
          vKind = 0.0;
          vStrength = 0.0;
          vFogDepth = 0.0;
          vSunFacing = 0.5;
          return;
        }

        vUv = uv;
        vSeed = aSeed.x;
        vKind = aSpawn.z;
        vStrength = strength;

        float cycle = max(0.1, aSpawn.y);
        float age = mod(uTime - aSpawn.x + aSeed.z * cycle, cycle);
        float life01 = clamp(age / cycle, 0.0, 1.0);
        vLife = life01;

        float angle = aSeed.x * 6.2831853;
        float spread = uSpreadRadius * (0.25 + 0.75 * aSeed.y) * (0.4 + 0.9 * life01);
        float rise = mix(uRiseRange.x, uRiseRange.y, aSeed.y) * (0.7 + 0.5 * strength);

        vec3 worldCenter = aOrigin.xyz;
        worldCenter.xz += vec2(cos(angle), sin(angle)) * (aOrigin.w * 0.25 + spread);
        worldCenter.xz += uWindDir * (uWindSpeed * uWindDrift * age * 0.42);
        worldCenter.y += rise * age * (0.72 + 0.28 * aSeed.z);

        float size = mix(uSizeRange.x, uSizeRange.y, pow(life01, 0.75)) * aSeed.w;
        size *= mix(1.0, 0.65, aSpawn.z);

        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float rot = aSeed.x * 6.2831853 + age * (aSeed.y - 0.5) * 0.5;
        float c = cos(rot);
        float s = sin(rot);
        vec2 rotated = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * size;
        vec3 worldPos = worldCenter + camRight * rotated.x + camUp * rotated.y;

        vec3 toSun = normalize(uSunDir);
        vec3 viewDir = normalize(cameraPosition - worldCenter);
        vSunFacing = clamp(dot(-viewDir, toSun) * 0.5 + 0.5, 0.0, 1.0);

        vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uThumperOpacityScale;
      uniform float uSunIntensity;
      uniform vec3 uDustColor;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientColor;
      uniform vec3 uFogColor;
      uniform vec3 uFogStormColor;
      uniform float uFogDensity;
      uniform float uStormMix;

      varying vec2 vUv;
      varying float vLife;
      varying float vSeed;
      varying float vKind;
      varying float vStrength;
      varying float vFogDepth;
      varying float vSunFacing;

      float plumeHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float plumeNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = plumeHash(i);
        float b = plumeHash(i + vec2(1.0, 0.0));
        float c = plumeHash(i + vec2(0.0, 1.0));
        float d = plumeHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float plumeFbm(vec2 p) {
        float sum = 0.0;
        sum += 0.55 * plumeNoise(p);
        sum += 0.30 * plumeNoise(p * 2.07 + vec2(3.1, -1.7));
        sum += 0.15 * plumeNoise(p * 4.13 + vec2(-2.4, 5.2));
        return sum;
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float r = length(centered) * 2.0;
        if (r >= 1.0) discard;

        vec2 noiseUv = vUv * 3.2 + vec2(vSeed * 11.7, -uTime * 0.14 + vSeed * 5.3);
        float n = plumeFbm(noiseUv);
        float softMask = pow(1.0 - smoothstep(0.1, 1.0, r), 1.65);
        float cloud = smoothstep(0.24, 0.85, n) * softMask;

        float fade = smoothstep(0.0, 0.18, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
        float kindScale = mix(1.0, uThumperOpacityScale, vKind);
        float alpha = cloud * fade * uOpacity * kindScale * vStrength;
        if (alpha < 0.01) discard;

        float heightShade = clamp(vUv.y * 0.7 + 0.3, 0.0, 1.0);
        float scatter = 0.35 + 0.65 * vSunFacing;
        vec3 lit = uDustColor * (uAmbientColor * 0.75 + uSunColor * min(1.15, uSunIntensity * 0.28) * heightShade * scatter);

        float fogFactor = 1.0 - exp(-pow(max(vFogDepth, 0.0) * uFogDensity, 2.0));
        vec3 fogTint = mix(uFogColor, uFogStormColor, clamp(uStormMix, 0.0, 1.0));
        vec3 finalColor = mix(lit, fogTint, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(finalColor, alpha * (1.0 - fogFactor * 0.7));
      }
    `,
  });

  const mesh = new InstancedMesh(geometry, material, maxCount);
  mesh.name = 'sand-dust-plume-instanced';
  mesh.frustumCulled = false;
  mesh.count = 0;

  for (let i = 0; i < maxCount; i += 1) {
    mesh.setMatrixAt(i, IDENTITY_MATRIX);
  }
  mesh.instanceMatrix.needsUpdate = true;

  const update: DustPlumeResources['update'] = (
    pool,
    timeSec,
    windDirX,
    windDirZ,
    windSpeed,
    sunDir,
    sunIntensity,
    density01,
    visibilityM,
  ) => {
    const active = populateEmitterInstanceAttributes(
      pool,
      maxCount,
      cfg.cycleSec,
      originAttr.array as Float32Array,
      spawnAttr.array as Float32Array,
    );
    mesh.count = active;
    if (active > 0) {
      originAttr.needsUpdate = true;
      spawnAttr.needsUpdate = true;
    }

    uniforms.uTime.value = timeSec;
    uniforms.uWindDir.value.set(windDirX, windDirZ);
    uniforms.uWindSpeed.value = windSpeed;
    uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]);
    uniforms.uSunIntensity.value = sunIntensity;
    uniforms.uFogDensity.value = computeFogDensityFactor(density01, visibilityM);
    uniforms.uStormMix.value = density01;
    return active;
  };

  return {
    mesh,
    geometry,
    material,
    originAttr,
    spawnAttr,
    maxCount,
    update,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 3. TremorRidge (1 instanced draw call for all worm paths)                  */
/* -------------------------------------------------------------------------- */

export interface TremorRidgeResources {
  mesh: InstancedMesh;
  geometry: PlaneGeometry;
  material: ShaderMaterial;
  maxCount: number;
  update: (
    wormPool: SandEmitterPool,
    timeSec: number,
    sunDir: readonly [number, number, number],
    density01: number,
    visibilityM: number,
  ) => number;
  dispose: () => void;
}

export function createTremorRidgeResources(qualityTier: QualityTierName): TremorRidgeResources {
  const cfg = worldConfig.sand.ridge;
  const tierCfg = worldConfig.sand.tiers[qualityTier];
  const maxCount = worldConfig.sand.maxRidges;

  const geometry = new PlaneGeometry(1, 1, tierCfg.ridgeSegmentsX, tierCfg.ridgeSegmentsZ);
  geometry.rotateX(-Math.PI / 2);

  const strengths = new Float32Array(maxCount);
  const strengthAttr = new InstancedBufferAttribute(strengths, 1);
  strengthAttr.setUsage(DynamicDrawUsage);
  geometry.setAttribute('aStrength', strengthAttr);

  const uniforms = {
    uTime: { value: 0 },
    uHeightAmp: { value: cfg.heightAmplitude },
    uStreakFreq: { value: cfg.streakFreq },
    uStreakSpeed: { value: cfg.streakSpeed },
    uSunDir: {
      value: new Vector3(worldConfig.sun.dir[0], worldConfig.sun.dir[1], worldConfig.sun.dir[2]),
    },
    uCrestColor: { value: new Color(theme.scene.sand[cfg.crestColorToken]) },
    uSlopeColor: { value: new Color(theme.scene.sand[cfg.slopeColorToken]) },
    uTroughColor: { value: new Color(theme.scene.sand[cfg.troughColorToken]) },
    uWarmRimColor: { value: new Color(theme.scene.rim[cfg.warmRimColorToken]) },
    uSunColor: { value: new Color(theme.scene.sky[cfg.sunColorToken]) },
    uAmbientColor: { value: new Color(theme.scene.sky[cfg.ambientColorToken]) },
    uFogColor: { value: new Color(theme.scene.fog[cfg.fogClearColorToken]) },
    uFogStormColor: { value: new Color(theme.scene.fog[cfg.fogStormColorToken]) },
    uFogDensity: {
      value: computeFogDensityFactor(
        worldConfig.weather.baseDensity,
        worldConfig.weather.clearVisibilityM,
      ),
    },
    uStormMix: { value: worldConfig.weather.baseDensity },
  };

  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aStrength;

      uniform float uTime;
      uniform float uHeightAmp;
      uniform float uStreakSpeed;

      varying vec2 vUv;
      varying float vHeight01;
      varying float vStrength;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        vStrength = aStrength;

        // X = across ridge, Z = along travel heading (+Z forward in local space)
        float along = (uv.y - 0.5) * 2.0;
        float across = (uv.x - 0.5) * 2.0;

        float headMask = exp(-pow((along - 0.18) * 1.45, 2.0));
        float tailTrail = smoothstep(-1.0, 0.2, along) * exp(-across * across * 3.4);
        float crestWave = 0.85 + 0.15 * sin(along * 10.0 - uTime * uStreakSpeed * 2.4);
        float mound = exp(-across * across * 4.2) * (headMask * 0.9 + tailTrail * 0.45) * crestWave;
        float edgeFade = (1.0 - smoothstep(0.65, 1.0, abs(across))) * (1.0 - smoothstep(0.75, 1.0, abs(along)));

        float disp = mound * edgeFade * uHeightAmp * aStrength;
        vec3 localPos = position + vec3(0.0, disp, 0.0);

        float dAcross = -across * 8.4 * mound * edgeFade * uHeightAmp * aStrength;
        float dAlong = -((along - 0.18) * 4.2) * headMask * edgeFade * uHeightAmp * aStrength;
        vec3 localNormal = normalize(vec3(-dAcross, 1.0, -dAlong));

        vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize((modelMatrix * instanceMatrix * vec4(localNormal, 0.0)).xyz);
        vHeight01 = clamp(mound * edgeFade, 0.0, 1.0);

        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStreakFreq;
      uniform float uStreakSpeed;
      uniform vec3 uSunDir;
      uniform vec3 uCrestColor;
      uniform vec3 uSlopeColor;
      uniform vec3 uTroughColor;
      uniform vec3 uWarmRimColor;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientColor;
      uniform vec3 uFogColor;
      uniform vec3 uFogStormColor;
      uniform float uFogDensity;
      uniform float uStormMix;

      varying vec2 vUv;
      varying float vHeight01;
      varying float vStrength;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        float along = (vUv.y - 0.5) * 2.0;
        float across = (vUv.x - 0.5) * 2.0;
        float edgeMask = (1.0 - smoothstep(0.55, 0.98, abs(across))) * (1.0 - smoothstep(0.6, 1.0, abs(along)));
        float alpha = edgeMask * smoothstep(0.02, 0.25, vHeight01) * vStrength;
        if (alpha < 0.02) discard;

        // Animated chevron crest streaks radiating back from the travelling worm nose
        float chevron = sin((along + abs(across) * 0.65) * uStreakFreq + uTime * uStreakSpeed * 3.2);
        float streak = smoothstep(0.35, 0.92, chevron) * smoothstep(0.15, 0.65, vHeight01);

        vec3 baseSand = mix(uTroughColor, uSlopeColor, smoothstep(0.1, 0.6, vHeight01));
        vec3 albedo = mix(baseSand, uCrestColor, clamp(vHeight01 * 0.75 + streak * 0.55, 0.0, 1.0));

        vec3 n = normalize(vWorldNormal);
        vec3 l = normalize(uSunDir);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float ndl = max(dot(n, l), 0.0);
        float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);

        vec3 lit = albedo * (uAmbientColor * 0.65 + uSunColor * ndl * 0.95) + uWarmRimColor * rim * 0.42;

        float fogFactor = 1.0 - exp(-pow(max(vFogDepth, 0.0) * uFogDensity, 2.0));
        vec3 fogTint = mix(uFogColor, uFogStormColor, clamp(uStormMix, 0.0, 1.0));
        vec3 finalColor = mix(lit, fogTint, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(finalColor, alpha);
      }
    `,
  });

  const mesh = new InstancedMesh(geometry, material, maxCount);
  mesh.name = 'sand-tremor-ridge-instanced';
  mesh.frustumCulled = false;
  mesh.count = 0;

  const scratchPos = new Vector3();
  const scratchQuat = new Matrix4();
  const scratchScale = new Matrix4();
  const scratchMat = new Matrix4();

  const update: TremorRidgeResources['update'] = (
    wormPool,
    timeSec,
    sunDir,
    density01,
    visibilityM,
  ) => {
    const arr = strengthAttr.array as Float32Array;
    const count = Math.min(maxCount, wormPool.count);
    let written = 0;

    for (let i = 0; i < count; i += 1) {
      const worm = wormPool.items[i];
      if (!worm || !worm.active || worm.kind !== 'worm') continue;

      const width = Math.max(1.5, worm.radius * cfg.widthFactor);
      const length = Math.max(3.0, worm.radius * cfg.lengthFactor);
      // Local +Z aligns with (cos(heading), sin(heading)) via rotationY(atan2(dx, dz)).
      const yaw = Math.atan2(Math.cos(worm.headingRad), Math.sin(worm.headingRad));

      scratchPos.set(worm.x, worm.y + cfg.yOffset, worm.z);
      scratchQuat.makeRotationY(yaw);
      scratchScale.makeScale(width, 1, length);
      scratchMat.identity().makeTranslation(scratchPos.x, scratchPos.y, scratchPos.z);
      scratchMat.multiply(scratchQuat).multiply(scratchScale);

      mesh.setMatrixAt(written, scratchMat);
      arr[written] = worm.strength;
      written += 1;
    }

    mesh.count = written;
    if (written > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      strengthAttr.needsUpdate = true;
    }

    uniforms.uTime.value = timeSec;
    uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]);
    uniforms.uFogDensity.value = computeFogDensityFactor(density01, visibilityM);
    uniforms.uStormMix.value = density01;
    return written;
  };

  return {
    mesh,
    geometry,
    material,
    maxCount,
    update,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
