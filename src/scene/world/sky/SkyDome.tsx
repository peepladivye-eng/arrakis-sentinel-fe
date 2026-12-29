import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  type Scene,
  type Texture,
} from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { createDefaultWorldEnv } from '../types';
import type { WorldEnvRef } from '../types';
import { getSkyTokenColor } from './colorSpace';
import {
  createEnvironmentMap,
  shouldRegenerateEnvironmentMap,
  snapshotEnvForBake,
  type EnvMapBakeSnapshot,
  type EnvironmentMapHandle,
} from './createEnvironmentMap';
import { createSkyMaterial, syncSkyUniforms, type SkyUniforms } from './skyShader';
import { setActiveSunProxy } from './sunProxyStore';

export interface SkyDomeProps {
  /** Shared per-frame environment ref (sun direction/intensity, weather density, time). */
  envRef: WorldEnvRef;
  /** Active quality tier from `quality.config.ts`. */
  qualityTier: QualityTierName;
  /** Optional dome radius in world units (defaults to `worldConfig.camera.far * sky.radiusFraction`). */
  radius?: number;
  /** Disables animated sky/dust scatter drift when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
}

/**
 * Procedural analytic desert sky dome (Rayleigh/Mie-style gradient, HDR sun disc + glow,
 * horizon haze matching `applyWorldFog`). Also owns the PMREM environment map baked from
 * the sky shader, regenerated strictly when sun or weather change past config thresholds.
 *
 * Draw calls: 1 (sky dome mesh; sun proxy is invisible to depth/color write except for GodRays).
 */
export function SkyDome({
  envRef,
  qualityTier,
  radius,
  reducedMotion = false,
}: SkyDomeProps) {
  const { gl, scene, camera } = useThree();

  // Hold Three.js imperative objects in refs so they can be mutated in useFrame/useEffect
  // without triggering react-hooks/immutability (the values come from hooks).
  const glRef = useRef(gl);
  const sceneRef = useRef<Scene>(scene);
  const cameraRef = useRef(camera);

  useEffect(() => {
    glRef.current = gl;
  }, [gl]);
  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);
  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  const domeRef = useRef<Mesh | null>(null);
  const sunProxyRef = useRef<Mesh | null>(null);
  const envHandleRef = useRef<EnvironmentMapHandle | null>(null);
  const lastBakeRef = useRef<EnvMapBakeSnapshot | null>(null);
  const prevSceneEnvRef = useRef<Texture | null | undefined>(undefined);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  // Mutable uniforms ref — initialized with defaults; synced every frame via useFrame.
  // We use a lazy initializer function so the ref value is never set during the render call.
  const uniformsRef = useRef<SkyUniforms | null>(null);

  const domeRadius = radius ?? worldConfig.camera.far * worldConfig.sky.radiusFraction;
  const segments = worldConfig.tiers[qualityTier].skySegments;
  const sunProxyDistance = worldConfig.camera.far * worldConfig.sky.sunProxyDistanceFraction;

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const { geometry, material } = useMemo(() => {
    const geom = new SphereGeometry(domeRadius, segments, Math.max(12, Math.floor(segments * 0.6)));
    // createSkyMaterial is called with default env here (render-safe: no ref access).
    // useFrame syncs uniforms every tick so the initial defaults are overwritten immediately.
    const skyMat = createSkyMaterial(createDefaultWorldEnv());
    return {
      geometry: geom,
      material: skyMat.material,
      initialUniforms: skyMat.uniforms,
    };
  }, [domeRadius, segments]);

  // Sync the uniformsRef after useMemo runs (outside render via useEffect).
  useEffect(() => {
    // Re-create material uniforms pointing at the same material created in useMemo.
    // This keeps uniformsRef non-null before the first useFrame tick.
    const skyMat = createSkyMaterial(envRef.current);
    // Transfer uniform values without replacing the material's shader program.
    Object.assign(material.uniforms, skyMat.uniforms);
    uniformsRef.current = material.uniforms as SkyUniforms;
    // We only want to run this once per material identity change, not on envRef change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material]);

  const sunProxyAssets = useMemo(() => {
    const geom = new SphereGeometry(worldConfig.sky.sunProxyRadius, 16, 12);
    const mat = new MeshBasicMaterial({
      color: getSkyTokenColor(worldConfig.sun.colorToken),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    mat.userData.skipWorldFog = true;
    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useEffect(() => {
    return () => {
      sunProxyAssets.geometry.dispose();
      sunProxyAssets.material.dispose();
    };
  }, [sunProxyAssets]);

  useEffect(() => {
    setActiveSunProxy(sunProxyRef.current);
    return () => {
      setActiveSunProxy(null);
    };
  }, []);

  // Capture & restore scene.environment cleanly on mount/unmount.
  useEffect(() => {
    const sc = sceneRef.current;
    prevSceneEnvRef.current = sc.environment;
    return () => {
      envHandleRef.current?.dispose();
      envHandleRef.current = null;
      lastBakeRef.current = null;
      if (prevSceneEnvRef.current !== undefined) {
        sceneRef.current.environment = prevSceneEnvRef.current;
      }
    };
    // sceneRef is a stable ref — capturing and restoring env on mount/unmount only.
  }, []);

  // Initial / tier-change PMREM bake (subsequent bakes gated by threshold in useFrame).
  useEffect(() => {
    const env = envRef.current;
    if (!shouldRegenerateEnvironmentMap(lastBakeRef.current, env, qualityTier)) {
      return;
    }
    const nextHandle = createEnvironmentMap({ renderer: glRef.current, env, qualityTier });
    envHandleRef.current?.dispose();
    envHandleRef.current = nextHandle;
    lastBakeRef.current = snapshotEnvForBake(env, qualityTier);
    if (nextHandle.texture) {
      sceneRef.current.environment = nextHandle.texture;
    }
    // glRef and sceneRef are stable refs; envRef is a stable ref-object.
    // Only qualityTier change re-triggers this effect intentionally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qualityTier]);

  // Zero-allocation per-frame sync: keep dome centered on camera, sync uniforms,
  // and rebake PMREM ONLY when sun/weather drift past configured thresholds.
  useFrame(() => {
    const env = envRef.current;
    const cam = cameraRef.current;
    if (domeRef.current) {
      domeRef.current.position.copy(cam.position);
    }
    if (sunProxyRef.current) {
      const len = Math.hypot(env.sun.dir[0], env.sun.dir[1], env.sun.dir[2]) || 1;
      sunProxyRef.current.position.set(
        cam.position.x + (env.sun.dir[0] / len) * sunProxyDistance,
        cam.position.y + (env.sun.dir[1] / len) * sunProxyDistance,
        cam.position.z + (env.sun.dir[2] / len) * sunProxyDistance,
      );
      sunProxyRef.current.visible = env.sun.dir[1] > -0.05;
    }

    const uniforms = uniformsRef.current;
    if (uniforms) {
      syncSkyUniforms(uniforms, env);
      if (reducedMotionRef.current) {
        uniforms.uTime.value = 0;
      }
    }

    if (shouldRegenerateEnvironmentMap(lastBakeRef.current, env, qualityTier)) {
      const nextHandle = createEnvironmentMap({
        renderer: glRef.current,
        env,
        qualityTier,
      });
      envHandleRef.current?.dispose();
      envHandleRef.current = nextHandle;
      lastBakeRef.current = snapshotEnvForBake(env, qualityTier);
      if (nextHandle.texture) {
        sceneRef.current.environment = nextHandle.texture;
      }
    }
  });

  return (
    <group name="arrakis-sky-system">
      <mesh
        ref={domeRef}
        name="arrakis-sky-dome"
        geometry={geometry}
        material={material}
        frustumCulled={false}
        renderOrder={-100}
        userData={{ skipWorldFog: true }}
      />
      <mesh
        ref={sunProxyRef}
        name="arrakis-sun-proxy"
        geometry={sunProxyAssets.geometry}
        material={sunProxyAssets.material}
        frustumCulled={false}
        renderOrder={-99}
        userData={{ skipWorldFog: true }}
      />
    </group>
  );
}
