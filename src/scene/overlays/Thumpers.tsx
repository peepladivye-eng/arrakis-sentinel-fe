import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CylinderGeometry,
  DoubleSide,
  Object3D,
  Quaternion,
  RingGeometry,
  Vector3,
  type InstancedMesh,
  type MeshBasicMaterial,
} from 'three';
import { entityMaterialConfig, overlayConfig } from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from '../entities/coords';
import { computeGroundedY, computeMarkerDistanceFade } from '../entities/grounding';
import { alignQuaternionToTerrain } from '../entities/terrainDrape';
import type { HeightSampler, ThumperView } from '../entities/types';

export interface ThumpersProps {
  thumpers: readonly ThumperView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  detailAmp?: number;
  visible?: boolean;
  reducedMotion?: boolean;
}

/**
 * Grounded decoy thumper stakes with terrain-aligned thin pulsing acoustic rings.
 */
export function Thumpers({
  thumpers,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  visible = true,
  reducedMotion = false,
}: ThumpersProps) {
  const { camera } = useThree();
  const stakeRef = useRef<InstancedMesh | null>(null);
  const pulseRef = useRef<InstancedMesh | null>(null);
  const ringMatRef = useRef<MeshBasicMaterial | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const quat = useMemo(() => new Quaternion(), []);
  const normalVec = useMemo(() => new Vector3(), []);
  const centerVec = useMemo(() => new Vector3(0, 0, 0), []);
  const thumpersRef = useRef<readonly ThumperView[]>(thumpers);
  const sampleHeightRef = useRef<HeightSampler | undefined>(sampleHeight);
  const detailAmpRef = useRef<number>(detailAmp);

  useEffect(() => {
    thumpersRef.current = thumpers;
    sampleHeightRef.current = sampleHeight;
    detailAmpRef.current = detailAmp;
  }, [detailAmp, sampleHeight, thumpers]);

  const stakeGeometry = useMemo(() => {
    const geom = new CylinderGeometry(
      overlayConfig.thumper.stakeTopRadius,
      overlayConfig.thumper.stakeBottomRadius,
      overlayConfig.thumper.stakeHeight,
      6,
    );
    geom.translate(0, overlayConfig.thumper.stakeHeight * 0.5, 0);
    return geom;
  }, []);

  const ringGeometry = useMemo(() => {
    const geom = new RingGeometry(overlayConfig.thumper.ringInnerRatio, 1.0, 32);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  useEffect(() => {
    return () => {
      stakeGeometry.dispose();
      ringGeometry.dispose();
    };
  }, [ringGeometry, stakeGeometry]);

  useEffect(() => {
    const stake = stakeRef.current;
    const pulse = pulseRef.current;
    if (!stake || !pulse) return;

    for (let i = 0; i < thumpers.length; i += 1) {
      const t = thumpers[i];
      if (!t) continue;
      const baseHeight = sampleHeight ? sampleHeight(t.cell[0], t.cell[1]) : 0;
      const [wx, , wz] = cellToWorld(t.cell[0], t.cell[1], gridSize, 0);
      const wy = computeGroundedY(baseHeight, overlayConfig.thumper.yOffset, detailAmp, 0);

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stake.setMatrixAt(i, dummy.matrix);

      const radius = t.radius ?? overlayConfig.thumper.defaultRadius;
      alignQuaternionToTerrain(t.cell[0], t.cell[1], sampleHeight, quat, normalVec, 0.95);
      dummy.quaternion.copy(quat);
      dummy.scale.set(radius * 0.6, 1, radius * 0.6);
      dummy.updateMatrix();
      pulse.setMatrixAt(i, dummy.matrix);
    }

    stake.count = thumpers.length;
    pulse.count = thumpers.length;
    stake.instanceMatrix.needsUpdate = true;
    pulse.instanceMatrix.needsUpdate = true;
    stake.computeBoundingSphere();
    pulse.computeBoundingSphere();
  }, [detailAmp, dummy, gridSize, normalVec, quat, sampleHeight, thumpers]);

  useFrame((state) => {
    const pulse = pulseRef.current;
    const mat = ringMatRef.current;
    const dist = camera.position.distanceTo(centerVec);
    const fade = Math.max(0.2, computeMarkerDistanceFade(dist));
    if (mat) {
      mat.opacity = 0.45 * fade;
    }

    if (!pulse || reducedMotion) return;
    const items = thumpersRef.current;
    const sampler = sampleHeightRef.current;
    const dAmp = detailAmpRef.current;
    const t = state.clock.elapsedTime;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item) continue;
      const baseHeight = sampler ? sampler(item.cell[0], item.cell[1]) : 0;
      const [wx, , wz] = cellToWorld(item.cell[0], item.cell[1], gridSize, 0);
      const wy = computeGroundedY(baseHeight, overlayConfig.thumper.yOffset, dAmp, 0);
      const maxRadius = item.radius ?? overlayConfig.thumper.defaultRadius;
      const phase = (t * overlayConfig.thumper.pulseSpeedHz + i * 0.37) % 1;
      const r = 0.55 + phase * maxRadius;

      alignQuaternionToTerrain(item.cell[0], item.cell[1], sampler, quat, normalVec, 0.95);
      dummy.position.set(wx, wy, wz);
      dummy.quaternion.copy(quat);
      dummy.scale.set(r, 1, r);
      dummy.updateMatrix();
      pulse.setMatrixAt(i, dummy.matrix);
    }
    pulse.instanceMatrix.needsUpdate = true;
  });

  if (!visible || thumpers.length === 0) return null;

  const thumperColor = getSceneColor('warn');
  const ringColor = getSceneColor('spice');

  return (
    <group name="thumpers-layer">
      <instancedMesh
        ref={stakeRef}
        args={[stakeGeometry, undefined, thumpers.length]}
        castShadow
        name="thumper-stakes"
      >
        <meshStandardMaterial
          color={thumperColor}
          roughness={0.55}
          metalness={0.45}
          emissiveIntensity={0}
        />
      </instancedMesh>
      <instancedMesh
        ref={pulseRef}
        args={[ringGeometry, undefined, thumpers.length]}
        renderOrder={2}
        name="thumper-rings"
      >
        <meshBasicMaterial
          ref={ringMatRef}
          color={ringColor}
          transparent
          opacity={0.45}
          depthWrite={false}
          side={DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </instancedMesh>
    </group>
  );
}
