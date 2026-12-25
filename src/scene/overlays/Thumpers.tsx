import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CylinderGeometry,
  DoubleSide,
  Object3D,
  RingGeometry,
  type InstancedMesh,
} from 'three';
import { overlayConfig } from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from '../entities/coords';
import type { HeightSampler, ThumperView } from '../entities/types';

export interface ThumpersProps {
  thumpers: readonly ThumperView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  visible?: boolean;
  reducedMotion?: boolean;
}

/**
 * Simple decoy thumper markers with pulsing acoustic attraction rings.
 */
export function Thumpers({
  thumpers,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  visible = true,
  reducedMotion = false,
}: ThumpersProps) {
  const stakeRef = useRef<InstancedMesh | null>(null);
  const pulseRef = useRef<InstancedMesh | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const thumpersRef = useRef<readonly ThumperView[]>(thumpers);

  useEffect(() => {
    thumpersRef.current = thumpers;
  }, [thumpers]);

  const stakeGeometry = useMemo(() => {
    const geom = new CylinderGeometry(0.16, 0.34, overlayConfig.thumper.stakeHeight, 6);
    geom.translate(0, overlayConfig.thumper.stakeHeight * 0.5, 0);
    return geom;
  }, []);

  const ringGeometry = useMemo(() => {
    const geom = new RingGeometry(0.86, 1.0, 32);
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
      const [wx, wy, wz] = cellToWorld(
        t.cell[0],
        t.cell[1],
        gridSize,
        overlayConfig.thumper.yOffset,
        sampleHeight,
      );
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stake.setMatrixAt(i, dummy.matrix);

      const radius = t.radius ?? overlayConfig.thumper.defaultRadius;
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
  }, [dummy, gridSize, sampleHeight, thumpers]);

  useFrame((state) => {
    const pulse = pulseRef.current;
    if (!pulse || reducedMotion) return;
    const items = thumpersRef.current;
    const t = state.clock.elapsedTime;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item) continue;
      const [wx, wy, wz] = cellToWorld(
        item.cell[0],
        item.cell[1],
        gridSize,
        overlayConfig.thumper.yOffset,
        sampleHeight,
      );
      const maxRadius = item.radius ?? overlayConfig.thumper.defaultRadius;
      const phase = (t * overlayConfig.thumper.pulseSpeedHz + i * 0.37) % 1;
      const r = 0.6 + phase * maxRadius;
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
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
          emissive={thumperColor}
          emissiveIntensity={0.45}
          roughness={0.35}
          metalness={0.4}
        />
      </instancedMesh>
      <instancedMesh
        ref={pulseRef}
        args={[ringGeometry, undefined, thumpers.length]}
        name="thumper-rings"
      >
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={0.45}
          depthWrite={false}
          side={DoubleSide}
        />
      </instancedMesh>
    </group>
  );
}
