import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  Color,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  type BufferGeometry,
  type InstancedMesh,
} from 'three';
import {
  entityMaterialConfig,
  getEntitySpec,
  isKnownEntityKind,
  statusVisualConfig,
  type EntityGeometrySpec,
} from '../../config/entities.config';
import type { QualityTierName } from '../../config/quality.config';
import { getSceneColor } from '../scene.config';
import { applyWorldFog, type WorldFogHandle } from '../world/atmosphere/applyWorldFog';
import { applyRimFresnel, type RimFresnelHandle } from '../world/material/applyRimFresnel';
import {
  createDefaultWorldEnv,
  type DisturbanceRef,
  type WorldEnvRef,
} from '../world/types';
import { ContactShadows } from './ContactShadows';
import { cellToWorld, DEFAULT_GRID_SIZE } from './coords';
import { EntityDustTrails } from './EntityDustTrails';
import { createEntityGeometry } from './geometries';
import { computeGroundedY } from './grounding';
import type { EntityView, HeightSampler } from './types';

export interface EntitiesProps {
  entities: readonly EntityView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  onSelectEntity?: (entity: EntityView) => void;
  reducedMotion?: boolean;
  /** Optional shared per-frame world env ref passed into `applyRimFresnel` and `applyWorldFog`. */
  envRef?: WorldEnvRef;
  /** Optional disturbance buffer ref driving subtle vehicle dust trails (`kind === 'vehicle'`). */
  disturbanceRef?: DisturbanceRef;
  /** Active quality tier forwarded to shared material helpers. */
  qualityTier?: QualityTierName;
  /** Bounded terrain detail amplitude added during CPU grounding (defaults to `worldConfig.detailAmp`). */
  detailAmp?: number;
  /** Toggle soft blob contact shadow decals (default true). */
  showContactShadows?: boolean;
  /** Toggle tiny emissive status beacon lights (default true). */
  showStatusLights?: boolean;
}

interface EntityGroupBucket {
  groupKey: string;
  spec: EntityGeometrySpec;
  items: EntityView[];
}

function getStatusVisual(status: string) {
  switch (status) {
    case 'degraded':
      return statusVisualConfig.degraded;
    case 'quarantined':
      return statusVisualConfig.quarantined;
    case 'lost':
      return statusVisualConfig.lost;
    default:
      return statusVisualConfig.ok;
  }
}

function getStatusLightColorToken(status: string) {
  switch (status) {
    case 'degraded':
      return 'warn' as const;
    case 'quarantined':
      return 'threat' as const;
    case 'lost':
      return 'text-dim' as const;
    default:
      return 'trust' as const;
  }
}

function bucketEntitiesByKind(entities: readonly EntityView[]): EntityGroupBucket[] {
  const buckets = new Map<string, EntityGroupBucket>();
  for (const entity of entities) {
    const groupKey = isKnownEntityKind(entity.kind) ? entity.kind : 'generic';
    const existing = buckets.get(groupKey);
    if (existing) {
      existing.items.push(entity);
    } else {
      buckets.set(groupKey, {
        groupKey,
        spec: getEntitySpec(entity.kind),
        items: [entity],
      });
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.groupKey.localeCompare(b.groupKey));
}

interface EntityKindMeshProps {
  bucket: EntityGroupBucket;
  gridSize: number;
  sampleHeight?: HeightSampler;
  detailAmp: number;
  onSelectEntity?: (entity: EntityView) => void;
  reducedMotion: boolean;
  envRef: WorldEnvRef;
  qualityTier: QualityTierName;
}

function EntityKindInstancedMesh({
  bucket,
  gridSize,
  sampleHeight,
  detailAmp,
  onSelectEntity,
  reducedMotion,
  envRef,
  qualityTier,
}: EntityKindMeshProps) {
  const { scene } = useThree();
  const meshRef = useRef<InstancedMesh | null>(null);
  const geometry = useMemo<BufferGeometry>(
    () => createEntityGeometry(bucket.spec.geometry),
    [bucket.spec.geometry],
  );
  const baseColorHex = getSceneColor(bucket.spec.colorToken);

  // Realistic PBR body material: zero emissive on hulls so desert sunlight reads naturally.
  const material = useMemo(() => {
    return new MeshStandardMaterial({
      color: new Color(baseColorHex),
      roughness: bucket.spec.roughness,
      metalness: bucket.spec.metalness,
      emissiveIntensity: 0,
    });
  }, [baseColorHex, bucket.spec.metalness, bucket.spec.roughness]);

  const rimHandleRef = useRef<RimFresnelHandle | null>(null);
  const fogHandleRef = useRef<WorldFogHandle | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const tempColor = useMemo(() => new Color(), []);
  const baseColorObj = useMemo(() => new Color(baseColorHex), [baseColorHex]);
  const warnColorObj = useMemo(() => new Color(getSceneColor('warn')), []);
  const threatColorObj = useMemo(() => new Color(getSceneColor('threat')), []);
  const tempMatrix = useMemo(() => new Matrix4(), []);
  const itemsRef = useRef<readonly EntityView[]>(bucket.items);

  useEffect(() => {
    itemsRef.current = bucket.items;
  }, [bucket.items]);

  // Attach shared W1 rim Fresnel and W2 world fog helpers to every entity material.
  useEffect(() => {
    const rimHandle = applyRimFresnel({
      material,
      envRef,
      intensity: entityMaterialConfig.rimIntensity,
      power: entityMaterialConfig.rimPower,
      qualityTier,
    });
    const fogHandle = applyWorldFog({
      scene,
      envRef,
      qualityTier,
      material,
    });
    rimHandleRef.current = rimHandle;
    fogHandleRef.current = fogHandle;
    return () => {
      rimHandleRef.current = null;
      fogHandleRef.current = null;
      rimHandle.dispose();
      fogHandle.dispose();
    };
  }, [envRef, material, qualityTier, scene]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Sync static transforms & per-instance colors whenever data changes.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const items = bucket.items;
    const seatBias = entityMaterialConfig.grounding.seatBias;

    for (let i = 0; i < items.length; i += 1) {
      const entity = items[i];
      if (!entity) continue;
      const statusVis = getStatusVisual(entity.status);
      const baseHeight = sampleHeight ? sampleHeight(entity.pos[0], entity.pos[1]) : 0;
      const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize, 0);
      const wy = computeGroundedY(
        baseHeight,
        bucket.spec.yOffset + seatBias,
        detailAmp,
        statusVis.ySink,
      );

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, -entity.heading + Math.PI / 2, 0);
      dummy.scale.set(
        bucket.spec.scale[0] * statusVis.scaleMult,
        bucket.spec.scale[1] * statusVis.scaleMult,
        bucket.spec.scale[2] * statusVis.scaleMult,
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (statusVis.tintToken) {
        tempColor.set(getSceneColor(statusVis.tintToken));
      } else {
        tempColor.copy(baseColorObj);
      }
      mesh.setColorAt(i, tempColor);
    }

    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [baseColorObj, bucket.items, bucket.spec, detailAmp, dummy, gridSize, sampleHeight, tempColor]);

  // Update rim/fog uniforms and pulse degraded/quarantined tint inside useFrame (F9).
  useFrame((state) => {
    const env = envRef.current;
    rimHandleRef.current?.update(env);
    fogHandleRef.current?.update(env);

    const mesh = meshRef.current;
    if (!mesh || reducedMotion) return;
    const items = itemsRef.current;
    let mutated = false;
    const t = state.clock.elapsedTime;
    const seatBias = entityMaterialConfig.grounding.seatBias;

    for (let i = 0; i < items.length; i += 1) {
      const entity = items[i];
      if (!entity) continue;
      const statusVis = getStatusVisual(entity.status);
      if (statusVis.pulseHz <= 0 || entity.status === 'lost') continue;

      const wave = 0.5 + 0.5 * Math.sin(t * statusVis.pulseHz * Math.PI * 2 + i * 0.7);
      const pulseScale = statusVis.scaleMult * (1 + wave * 0.04);
      const baseHeight = sampleHeight ? sampleHeight(entity.pos[0], entity.pos[1]) : 0;
      const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize, 0);
      const wy = computeGroundedY(
        baseHeight,
        bucket.spec.yOffset + seatBias,
        detailAmp,
        statusVis.ySink,
      );

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, -entity.heading + Math.PI / 2, 0);
      dummy.scale.set(
        bucket.spec.scale[0] * pulseScale,
        bucket.spec.scale[1] * pulseScale,
        bucket.spec.scale[2] * pulseScale,
      );
      dummy.updateMatrix();
      tempMatrix.copy(dummy.matrix);
      mesh.setMatrixAt(i, tempMatrix);

      if (entity.status === 'quarantined') {
        tempColor.copy(baseColorObj).lerp(threatColorObj, 0.28 + wave * 0.5);
      } else {
        tempColor.copy(baseColorObj).lerp(warnColorObj, 0.2 + wave * 0.42);
      }
      mesh.setColorAt(i, tempColor);
      mutated = true;
    }

    if (mutated) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!onSelectEntity || event.instanceId === undefined) return;
    const entity = itemsRef.current[event.instanceId];
    if (entity) {
      event.stopPropagation();
      onSelectEntity(entity);
    }
  };

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, Math.max(1, bucket.items.length)]}
      castShadow
      receiveShadow
      onClick={onSelectEntity ? handleClick : undefined}
      name={`entities-${bucket.groupKey}`}
    />
  );
}

interface StatusLightsProps {
  entities: readonly EntityView[];
  gridSize: number;
  sampleHeight?: HeightSampler;
  detailAmp: number;
  reducedMotion: boolean;
}

/**
 * Single-draw-call instanced emissive pinpoint status beacons mounted at each entity's
 * beacon socket. Emissive shading is confined strictly here (never on hulls/domes).
 */
function EntityStatusLights({
  entities,
  gridSize,
  sampleHeight,
  detailAmp,
  reducedMotion,
}: StatusLightsProps) {
  const meshRef = useRef<InstancedMesh | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const tempColor = useMemo(() => new Color(), []);
  const itemsRef = useRef<readonly EntityView[]>(entities);

  useEffect(() => {
    itemsRef.current = entities;
  }, [entities]);

  const geometry = useMemo(
    () => new SphereGeometry(entityMaterialConfig.statusLight.radius, 8, 6),
    [],
  );

  const whiteHex = getSceneColor('text');
  const material = useMemo(() => {
    return new MeshStandardMaterial({
      color: new Color(whiteHex),
      emissive: new Color(whiteHex),
      emissiveIntensity: entityMaterialConfig.statusLight.emissiveIntensity,
      roughness: entityMaterialConfig.statusLight.roughness,
      metalness: entityMaterialConfig.statusLight.metalness,
      toneMapped: false,
    });
  }, [whiteHex]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const seatBias = entityMaterialConfig.grounding.seatBias;
    const pad = entityMaterialConfig.statusLight.yPadding;

    for (let i = 0; i < entities.length; i += 1) {
      const entity = entities[i];
      if (!entity) continue;
      const spec = getEntitySpec(entity.kind);
      const statusVis = getStatusVisual(entity.status);
      const baseHeight = sampleHeight ? sampleHeight(entity.pos[0], entity.pos[1]) : 0;
      const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize, 0);
      const wy =
        computeGroundedY(baseHeight, spec.yOffset + seatBias, detailAmp, statusVis.ySink) +
        spec.beaconLocalY * spec.scale[1] * statusVis.scaleMult +
        pad;

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
      const lightScale = entity.status === 'lost' ? 0.5 : 1.0;
      dummy.scale.set(lightScale, lightScale, lightScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      tempColor.set(getSceneColor(getStatusLightColorToken(entity.status)));
      mesh.setColorAt(i, tempColor);
    }

    mesh.count = entities.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [detailAmp, dummy, entities, gridSize, sampleHeight, tempColor]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh || reducedMotion) return;
    const t = state.clock.elapsedTime;
    const list = itemsRef.current;
    const seatBias = entityMaterialConfig.grounding.seatBias;
    const pad = entityMaterialConfig.statusLight.yPadding;
    let dirty = false;

    for (let i = 0; i < list.length; i += 1) {
      const entity = list[i];
      if (!entity) continue;
      const statusVis = getStatusVisual(entity.status);
      if (statusVis.pulseHz <= 0) continue;
      const spec = getEntitySpec(entity.kind);
      const baseHeight = sampleHeight ? sampleHeight(entity.pos[0], entity.pos[1]) : 0;
      const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize, 0);
      const wy =
        computeGroundedY(baseHeight, spec.yOffset + seatBias, detailAmp, statusVis.ySink) +
        spec.beaconLocalY * spec.scale[1] * statusVis.scaleMult +
        pad;
      const blink = 0.55 + 0.75 * (0.5 + 0.5 * Math.sin(t * statusVis.pulseHz * Math.PI * 2 + i));
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(blink, blink, blink);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      dirty = true;
    }

    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  });

  if (entities.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, Math.max(1, entities.length)]}
      frustumCulled={false}
      name="entity-status-lights"
    />
  );
}

/**
 * Instanced realistic 3D entities grouped by kind with:
 * - Metric-proportioned scale derived from `worldConfig.region.unitMeters`
 * - PBR `MeshStandardMaterial` (no glowing hulls; emissive confined to status lights)
 * - Shared `applyRimFresnel` and `applyWorldFog` helper calls
 * - CPU grounding (`sampleHeight + bounded detailAmp`)
 * - Single-draw-call soft blob contact shadows & vehicle dust trails
 */
export function Entities({
  entities,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  onSelectEntity,
  reducedMotion = false,
  envRef,
  disturbanceRef,
  qualityTier = 'high',
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  showContactShadows = true,
  showStatusLights = true,
}: EntitiesProps) {
  const fallbackEnvRef = useRef(createDefaultWorldEnv());
  const activeEnvRef = envRef ?? fallbackEnvRef;
  const buckets = useMemo(() => bucketEntitiesByKind(entities), [entities]);

  return (
    <group name="entities-layer">
      {showContactShadows && (
        <ContactShadows
          entities={entities}
          gridSize={gridSize}
          sampleHeight={sampleHeight}
          detailAmp={detailAmp}
        />
      )}
      {buckets.map((bucket) => (
        <EntityKindInstancedMesh
          key={bucket.groupKey}
          bucket={bucket}
          gridSize={gridSize}
          sampleHeight={sampleHeight}
          detailAmp={detailAmp}
          onSelectEntity={onSelectEntity}
          reducedMotion={reducedMotion}
          envRef={activeEnvRef}
          qualityTier={qualityTier}
        />
      ))}
      {showStatusLights && (
        <EntityStatusLights
          entities={entities}
          gridSize={gridSize}
          sampleHeight={sampleHeight}
          detailAmp={detailAmp}
          reducedMotion={reducedMotion}
        />
      )}
      {disturbanceRef && (
        <EntityDustTrails
          disturbanceRef={disturbanceRef}
          envRef={activeEnvRef}
          gridSize={gridSize}
          sampleHeight={sampleHeight}
          detailAmp={detailAmp}
          reducedMotion={reducedMotion}
        />
      )}
    </group>
  );
}
