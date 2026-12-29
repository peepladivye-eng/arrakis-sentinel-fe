import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Mesh, type BufferGeometry, type DirectionalLight, type Group } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { theme } from '../../../theme/theme';
import type { HeightSampler } from '../../entities/types';
import { applyWorldFog, type WorldFogHandle } from '../atmosphere/applyWorldFog';
import { applyRimFresnel, type RimFresnelHandle } from '../material/applyRimFresnel';
import { bakeSandMaps } from '../material/bakeSandMaps';
import {
  createSandMaterial,
  createTapeDataTexture,
  desaturateThemeColor,
  type SandMaterialHandle,
} from '../material/createSandMaterial';
import { applySandDisturbance, type SandDisturbanceHandle } from '../sand/applySandDisturbance';
import type { DisturbanceRef, WorldEnvRef } from '../types';
import { buildClipmapRingGeometry, computeAllClipmapRingLayouts } from './clipmap';
import {
  computePlayRegionMatchStats,
  createCellHeightSampler,
} from './heightfield';

/**
 * Flipped to `false` now that the endless clipmap terrain and sand material are live.
 * Set `worldConfig.useLegacyTerrain = true` to switch back to legacy terrain.
 */
export const WORLD_TERRAIN_IS_STUB = false;

export interface WorldTerrainGrids {
  heights: Float32Array;
  dune: Float32Array;
  rock: Float32Array;
  spice: Float32Array;
}

export interface WorldTerrainProps {
  /** Static 64x64 world data grids for the central playable region. */
  grids: WorldTerrainGrids;
  /** Shared per-frame environment ref (sun, wind, weather, time). */
  envRef: WorldEnvRef;
  /** Shared fixed-capacity disturbance ref (worm, thumper, vehicle, storm). */
  disturbanceRef: DisturbanceRef;
  /** Active quality tier controlling clipmap ring count and segments. */
  qualityTier: QualityTierName;
  /** Deterministic world seed for endless out-of-region dune extension. */
  seed?: number;
  receiveShadow?: boolean;
  castShadow?: boolean;
  reducedMotion?: boolean;
  /** Optional callback providing the matching cell-space height sampler once ready. */
  onHeightSamplerReady?: (sampler: HeightSampler) => void;
}

interface ActiveRing {
  readonly mesh: Mesh;
  readonly geometry: BufferGeometry;
  readonly sandHandle: SandMaterialHandle;
  readonly rimHandle: RimFresnelHandle;
  readonly fogHandle: WorldFogHandle;
  readonly disturbanceHandle: SandDisturbanceHandle;
}

/**
 * Endless desert clipmap terrain (Lane W1):
 * - N concentric power-of-two rings snapped to their own world grid with geomorphing & skirts.
 * - One draw call per ring (entity shadows received via Three.js standard shadow chunks).
 * - Startup-baked tileable ripple normal, roughness, cavity AO, and glitter maps.
 * - Heightfield soft self-shadow raymarch, approximate SSS, sheen, wind streaking, and Fresnel rim.
 * - Calls W2 `applyWorldFog` and W3 `applySandDisturbance` hooks without implementing them.
 */
export function WorldTerrain({
  grids,
  envRef,
  disturbanceRef,
  qualityTier,
  seed = worldConfig.terrain.defaultSeed,
  receiveShadow = true,
  castShadow = false,
  reducedMotion = false,
  onHeightSamplerReady,
}: WorldTerrainProps) {
  const { gl, scene, camera } = useThree();
  const groupRef = useRef<Group>(null);
  const sunLightRef = useRef<DirectionalLight>(null);
  const ringsRef = useRef<ActiveRing[]>([]);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const clipmapCfg = worldConfig.tiers[qualityTier].clipmap;

  // Match procedural dune mean & amplitude to the tape play region and notify entity sampler.
  const matchStats = useMemo(
    () => computePlayRegionMatchStats(grids, worldConfig, seed),
    [grids, seed],
  );

  useEffect(() => {
    if (!onHeightSamplerReady) return;
    onHeightSamplerReady(createCellHeightSampler(grids, worldConfig, seed));
  }, [grids, seed, onHeightSamplerReady]);

  // Precompute token-derived light colors once (zero color literals, F1).
  const lightPalette = useMemo(() => {
    const sunHex = theme.scene.sky[worldConfig.sun.colorToken];
    return {
      sunColor: desaturateThemeColor(sunHex, 0.12).getStyle(),
      hemiSky: desaturateThemeColor(theme.scene.sky.ambient, 0.2).getStyle(),
      hemiGround: desaturateThemeColor(theme.scene.sky.ground, 0.25).getStyle(),
      ambientColor: desaturateThemeColor(theme.scene.sky.ambient, 0.35).getStyle(),
    };
  }, []);

  // Build tape texture, bake tileable sand maps once, create clipmap rings & material hooks.
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return undefined;

    const tapeTexture = createTapeDataTexture(grids, worldConfig.region.size);
    const baked = bakeSandMaps(gl, seed, worldConfig.terrain.bakeResolution);
    const initialLayouts = computeAllClipmapRingLayouts(
      clipmapCfg,
      camera.position.x,
      camera.position.z,
    );

    const activeRings: ActiveRing[] = [];
    for (let i = 0; i < clipmapCfg.ringCount; i += 1) {
      const layout = initialLayouts[i];
      if (!layout) continue;
      const isOutermost = i === clipmapCfg.ringCount - 1;
      const geometry = buildClipmapRingGeometry(clipmapCfg, i, isOutermost);

      const sandHandle = createSandMaterial({
        tapeTexture,
        normalMap: baked.normalMap,
        surfaceMap: baked.surfaceMap,
        matchStats,
        qualityTier,
        seed,
        ringSpacing: layout.spacing,
        hasParent: layout.hasParent,
        parentSpacing: layout.parentSpacing,
        config: worldConfig,
      });

      // Chain shared rim Fresnel (W1) and invoke fog (W2) + sand disturbance (W3) stubs/hooks.
      const rimHandle = applyRimFresnel({
        material: sandHandle.material,
        envRef,
        intensity: worldConfig.terrain.rimIntensity,
        power: worldConfig.terrain.rimPower,
        qualityTier,
      });
      const fogHandle = applyWorldFog({
        scene,
        envRef,
        qualityTier,
        material: sandHandle.material,
      });
      const disturbanceHandle = applySandDisturbance({
        material: sandHandle.material,
        disturbanceRef,
        envRef,
        qualityTier,
      });

      const mesh = new Mesh(geometry, sandHandle.material);
      mesh.name = `world-clipmap-ring-${i}`;
      mesh.position.set(layout.centerX, 0, layout.centerZ);
      mesh.receiveShadow = receiveShadow;
      mesh.castShadow = castShadow;
      mesh.frustumCulled = false;

      sandHandle.uniforms.uParentCenter.value.set(layout.parentCenterX, layout.parentCenterZ);

      group.add(mesh);
      activeRings.push({
        mesh,
        geometry,
        sandHandle,
        rimHandle,
        fogHandle,
        disturbanceHandle,
      });
    }

    ringsRef.current = activeRings;

    return () => {
      for (const ring of activeRings) {
        group.remove(ring.mesh);
        ring.disturbanceHandle.dispose();
        ring.fogHandle.dispose();
        ring.rimHandle.dispose();
        ring.sandHandle.dispose();
        ring.geometry.dispose();
      }
      ringsRef.current = [];
      baked.dispose();
      tapeTexture.dispose();
    };
  }, [
    gl,
    scene,
    camera,
    grids,
    matchStats,
    clipmapCfg,
    envRef,
    disturbanceRef,
    qualityTier,
    seed,
    receiveShadow,
    castShadow,
  ]);

  // Snap clipmap rings to camera XZ and update uniforms strictly through refs (F9).
  useFrame((state) => {
    const rings = ringsRef.current;
    if (rings.length === 0) return;

    const env = envRef.current;
    const dist = disturbanceRef.current;
    const timeSec = reducedMotionRef.current ? 0 : state.clock.elapsedTime;
    const layouts = computeAllClipmapRingLayouts(clipmapCfg, camera.position.x, camera.position.z);

    const sunLight = sunLightRef.current;
    if (sunLight) {
      const sDist = worldConfig.sun.distance;
      sunLight.position.set(env.sun.dir[0] * sDist, env.sun.dir[1] * sDist, env.sun.dir[2] * sDist);
      sunLight.intensity = env.sun.intensity;
    }

    for (let i = 0; i < rings.length; i += 1) {
      const ring = rings[i];
      const layout = layouts[i];
      if (!ring || !layout) continue;

      ring.mesh.position.set(layout.centerX, 0, layout.centerZ);
      const u = ring.sandHandle.uniforms;
      u.uParentCenter.value.set(layout.parentCenterX, layout.parentCenterZ);
      u.uTime.value = timeSec;
      u.uSunDir.value.set(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2]).normalize();
      u.uWindDir.value.set(env.wind.dir[0], env.wind.dir[1]).normalize();
      u.uWindSpeed.value = env.wind.speed;

      ring.rimHandle.update(env);
      ring.fogHandle.update(env);
      ring.disturbanceHandle.update(dist, timeSec);
    }
  });

  const shadowMapSize = worldConfig.terrain.shadowMapSize[qualityTier];
  const shadowExtent = worldConfig.terrain.shadowCameraExtent;
  const sunDist = worldConfig.sun.distance;

  return (
    <>
      <ambientLight color={lightPalette.ambientColor} intensity={worldConfig.terrain.ambientIntensity} />
      <hemisphereLight
        args={[
          lightPalette.hemiSky,
          lightPalette.hemiGround,
          worldConfig.terrain.hemiIntensity,
        ]}
      />
      <directionalLight
        ref={sunLightRef}
        color={lightPalette.sunColor}
        intensity={worldConfig.sun.intensity}
        position={[
          worldConfig.sun.dir[0] * sunDist,
          worldConfig.sun.dir[1] * sunDist,
          worldConfig.sun.dir[2] * sunDist,
        ]}
        castShadow
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={worldConfig.terrain.shadowCameraNear}
        shadow-camera-far={worldConfig.terrain.shadowCameraFar}
        shadow-bias={worldConfig.terrain.directionalShadowBias}
        shadow-normalBias={worldConfig.terrain.directionalShadowNormalBias}
      />
      <group ref={groupRef} name="arrakis-world-terrain" />
    </>
  );
}
