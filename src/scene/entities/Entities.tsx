import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Color, Matrix4, Object3D, type BufferGeometry, type InstancedMesh } from 'three';
import {
  getEntitySpec,
  isKnownEntityKind,
  statusVisualConfig,
  type EntityGeometrySpec,
} from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from './coords';
import { createEntityGeometry } from './geometries';
import type { EntityView, HeightSampler } from './types';

export interface EntitiesProps {
  entities: readonly EntityView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  onSelectEntity?: (entity: EntityView) => void;
  reducedMotion?: boolean;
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
  onSelectEntity?: (entity: EntityView) => void;
  reducedMotion: boolean;
}

function EntityKindInstancedMesh({
  bucket,
  gridSize,
  sampleHeight,
  onSelectEntity,
  reducedMotion,
}: EntityKindMeshProps) {
  const meshRef = useRef<InstancedMesh | null>(null);
  const geometry = useMemo<BufferGeometry>(
    () => createEntityGeometry(bucket.spec.geometry),
    [bucket.spec.geometry],
  );
  const dummy = useMemo(() => new Object3D(), []);
  const tempColor = useMemo(() => new Color(), []);
  const tempMatrix = useMemo(() => new Matrix4(), []);
  const itemsRef = useRef<readonly EntityView[]>(bucket.items);

  useEffect(() => {
    itemsRef.current = bucket.items;
  }, [bucket.items]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const baseColorHex = getSceneColor(bucket.spec.colorToken);

  // Sync static transforms & per-instance colors whenever data changes.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const baseColor = new Color(baseColorHex);
    const items = bucket.items;

    for (let i = 0; i < items.length; i += 1) {
      const entity = items[i];
      if (!entity) continue;
      const statusVis = getStatusVisual(entity.status);
      const [wx, wy, wz] = cellToWorld(
        entity.pos[0],
        entity.pos[1],
        gridSize,
        bucket.spec.yOffset + statusVis.ySink,
        sampleHeight,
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
        tempColor.copy(baseColor);
      }
      mesh.setColorAt(i, tempColor);
    }

    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [baseColorHex, bucket.items, bucket.spec, dummy, gridSize, sampleHeight, tempColor]);

  // Pulse degraded/quarantined instances inside useFrame with zero React re-renders (F9).
  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh || reducedMotion) return;
    const items = itemsRef.current;
    let mutated = false;
    const t = state.clock.elapsedTime;
    const threatColor = getSceneColor('threat');
    const warnColor = getSceneColor('warn');

    for (let i = 0; i < items.length; i += 1) {
      const entity = items[i];
      if (!entity) continue;
      const statusVis = getStatusVisual(entity.status);
      if (statusVis.pulseHz <= 0 || entity.status === 'lost') continue;

      const wave = 0.5 + 0.5 * Math.sin(t * statusVis.pulseHz * Math.PI * 2 + i * 0.7);
      const pulseScale = statusVis.scaleMult * (1 + wave * 0.08);
      const [wx, wy, wz] = cellToWorld(
        entity.pos[0],
        entity.pos[1],
        gridSize,
        bucket.spec.yOffset + statusVis.ySink,
        sampleHeight,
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
        tempColor.set(baseColorHex).lerp(new Color(threatColor), 0.35 + wave * 0.65);
      } else {
        tempColor.set(baseColorHex).lerp(new Color(warnColor), 0.25 + wave * 0.55);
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
      args={[geometry, undefined, Math.max(1, bucket.items.length)]}
      castShadow
      receiveShadow
      onClick={onSelectEntity ? handleClick : undefined}
      name={`entities-${bucket.groupKey}`}
    >
      <meshStandardMaterial
        roughness={bucket.spec.roughness}
        metalness={bucket.spec.metalness}
        emissive={baseColorHex}
        emissiveIntensity={bucket.spec.emissiveIntensity}
      />
    </instancedMesh>
  );
}

/**
 * Instanced 3D entity markers grouped by kind.
 * Unknown kinds fall back to the generic marker defined in src/config/entities.config.ts.
 */
export function Entities({
  entities,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  onSelectEntity,
  reducedMotion = false,
}: EntitiesProps) {
  const buckets = useMemo(() => bucketEntitiesByKind(entities), [entities]);

  return (
    <group name="entities-layer">
      {buckets.map((bucket) => (
        <EntityKindInstancedMesh
          key={bucket.groupKey}
          bucket={bucket}
          gridSize={gridSize}
          sampleHeight={sampleHeight}
          onSelectEntity={onSelectEntity}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
