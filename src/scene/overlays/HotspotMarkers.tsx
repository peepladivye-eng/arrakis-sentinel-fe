import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  ConeGeometry,
  DoubleSide,
  Object3D,
  RingGeometry,
  type InstancedMesh,
  type MeshBasicMaterial,
} from 'three';
import { clampUnit, overlayConfig } from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from '../entities/coords';
import type { HeightSampler, HotspotView } from '../entities/types';

export interface HotspotMarkersProps {
  hotspots: readonly HotspotView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  visible?: boolean;
  reducedMotion?: boolean;
}

/**
 * Simple beacon & ring markers for top predicted risk hotspots.
 */
export function HotspotMarkers({
  hotspots,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  visible = true,
  reducedMotion = false,
}: HotspotMarkersProps) {
  const pinMeshRef = useRef<InstancedMesh | null>(null);
  const ringMeshRef = useRef<InstancedMesh | null>(null);
  const ringMatRef = useRef<MeshBasicMaterial | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const tempColor = useMemo(() => new Color(), []);
  const hotspotsRef = useRef<readonly HotspotView[]>(hotspots);

  useEffect(() => {
    hotspotsRef.current = hotspots;
  }, [hotspots]);

  const pinGeometry = useMemo(() => {
    const geom = new ConeGeometry(0.42, 1.0, 6);
    geom.rotateX(Math.PI);
    geom.translate(0, 0.5, 0);
    return geom;
  }, []);

  const ringGeometry = useMemo(() => {
    const geom = new RingGeometry(0.72, 0.96, 24);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  useEffect(() => {
    return () => {
      pinGeometry.dispose();
      ringGeometry.dispose();
    };
  }, [pinGeometry, ringGeometry]);

  useEffect(() => {
    const pinMesh = pinMeshRef.current;
    const ringMesh = ringMeshRef.current;
    if (!pinMesh || !ringMesh) return;

    const threatHex = getSceneColor('threat');
    const warnHex = getSceneColor('warn');
    const spiceHex = getSceneColor('spice');

    for (let i = 0; i < hotspots.length; i += 1) {
      const hs = hotspots[i];
      if (!hs) continue;
      const p = clampUnit(hs.p);
      const height = 0.8 + p * overlayConfig.hotspot.maxHeight;
      const radius = overlayConfig.hotspot.baseRadius + p * 1.1;
      const [wx, wy, wz] = cellToWorld(
        hs.cell[0],
        hs.cell[1],
        gridSize,
        overlayConfig.hotspot.yOffset,
        sampleHeight,
      );

      dummy.position.set(wx, wy + height * 0.45, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.7 + p * 0.6, height, 0.7 + p * 0.6);
      dummy.updateMatrix();
      pinMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx, wy, wz);
      dummy.scale.set(radius, 1, radius);
      dummy.updateMatrix();
      ringMesh.setMatrixAt(i, dummy.matrix);

      const colorHex =
        p >= overlayConfig.hotspot.highThreshold
          ? threatHex
          : p >= overlayConfig.hotspot.midThreshold
            ? warnHex
            : spiceHex;
      tempColor.set(colorHex);
      pinMesh.setColorAt(i, tempColor);
      ringMesh.setColorAt(i, tempColor);
    }

    pinMesh.count = hotspots.length;
    ringMesh.count = hotspots.length;
    pinMesh.instanceMatrix.needsUpdate = true;
    ringMesh.instanceMatrix.needsUpdate = true;
    if (pinMesh.instanceColor) pinMesh.instanceColor.needsUpdate = true;
    if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    pinMesh.computeBoundingSphere();
    ringMesh.computeBoundingSphere();
  }, [dummy, gridSize, hotspots, sampleHeight, tempColor]);

  useFrame((state) => {
    const ringMesh = ringMeshRef.current;
    const mat = ringMatRef.current;
    if (!ringMesh || reducedMotion) return;

    const list = hotspotsRef.current;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < list.length; i += 1) {
      const hs = list[i];
      if (!hs) continue;
      const p = clampUnit(hs.p);
      const pulse = 1 + 0.18 * Math.sin(t * overlayConfig.hotspot.pulseSpeedHz * Math.PI * 2 + i);
      const radius = (overlayConfig.hotspot.baseRadius + p * 1.1) * pulse;
      const [wx, wy, wz] = cellToWorld(
        hs.cell[0],
        hs.cell[1],
        gridSize,
        overlayConfig.hotspot.yOffset,
        sampleHeight,
      );
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(radius, 1, radius);
      dummy.updateMatrix();
      ringMesh.setMatrixAt(i, dummy.matrix);
    }
    ringMesh.instanceMatrix.needsUpdate = true;
    if (mat) {
      mat.opacity = 0.65 + 0.25 * Math.sin(t * overlayConfig.hotspot.pulseSpeedHz * Math.PI * 2);
    }
  });

  if (!visible || hotspots.length === 0) return null;

  return (
    <group name="hotspot-markers-layer">
      <instancedMesh
        ref={pinMeshRef}
        args={[pinGeometry, undefined, hotspots.length]}
        name="hotspot-pins"
      >
        <meshStandardMaterial roughness={0.35} metalness={0.25} emissiveIntensity={0.4} />
      </instancedMesh>
      <instancedMesh
        ref={ringMeshRef}
        args={[ringGeometry, undefined, hotspots.length]}
        name="hotspot-rings"
      >
        <meshBasicMaterial
          ref={ringMatRef}
          transparent
          opacity={0.78}
          depthWrite={false}
          side={DoubleSide}
        />
      </instancedMesh>
    </group>
  );
}
