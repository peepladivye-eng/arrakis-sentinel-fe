import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { computeTamperPulseState, fxConfig } from '../../config/fx.config';
import { createLedgerTamperPulseResources } from './fxBuilders';
import type { LedgerTamperPulseProps } from './types';

/**
 * Vertical tamper beam and expanding shockwave ring at a world position.
 * Draw calls: 2 (0 when progress is outside (0, 1)).
 */
export function LedgerTamperPulse({
  position,
  progress,
}: LedgerTamperPulseProps) {
  const groupRef = useRef<Group | null>(null);
  const beamRef = useRef<Mesh | null>(null);
  const ringRef = useRef<Mesh | null>(null);
  const progressRef = useRef(progress);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const resources = useMemo(() => createLedgerTamperPulseResources(), []);
  const resourcesRef = useRef(resources);

  useEffect(() => {
    resourcesRef.current = resources;
    return () => {
      resources.dispose();
    };
  }, [resources]);

  useFrame(() => {
    const group = groupRef.current;
    const beam = beamRef.current;
    const ring = ringRef.current;
    if (!group || !beam || !ring) return;

    const res = resourcesRef.current;
    const frame = computeTamperPulseState(progressRef.current);
    group.visible = frame.visible;
    if (!frame.visible) return;

    const beamUniforms = res.beamMaterial.uniforms;
    if (beamUniforms.uProgress) beamUniforms.uProgress.value = frame.progress;
    if (beamUniforms.uOpacity) beamUniforms.uOpacity.value = frame.beamOpacity;
    beam.scale.set(1, frame.beamScaleY, 1);

    const ringUniforms = res.ringMaterial.uniforms;
    if (ringUniforms.uOpacity) ringUniforms.uOpacity.value = frame.ringOpacity;
    ring.scale.set(frame.ringRadius, 1, frame.ringRadius);
  });

  const initialState = computeTamperPulseState(progress);

  return (
    <group
      ref={groupRef}
      position={[position[0], position[1], position[2]]}
      visible={initialState.visible}
      name="fx-ledger-tamper-pulse"
    >
      <mesh
        ref={beamRef}
        geometry={resources.beamGeometry}
        material={resources.beamMaterial}
        name="fx-ledger-tamper-beam"
      />
      <mesh
        ref={ringRef}
        geometry={resources.ringGeometry}
        material={resources.ringMaterial}
        position={[0, fxConfig.ledgerTamperPulse.ringYOffset, 0]}
        name="fx-ledger-tamper-ring"
      />
    </group>
  );
}
