import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { computeSpoofGlitchState, fxConfig } from '../../config/fx.config';
import { createSpoofGlitchResources } from './fxBuilders';
import type { SpoofGlitchProps } from './types';

/**
 * Flicker shell and segmented ring on a sensor site whose reading is flagged.
 * Draw calls: 2 (0 when not flagged). All animation runs via refs in useFrame.
 */
export function SpoofGlitch({
  position,
  intensity,
  flagged,
  reducedMotion = false,
}: SpoofGlitchProps) {
  const groupRef = useRef<Group | null>(null);
  const ringRef = useRef<Mesh | null>(null);
  const propsRef = useRef({ intensity, flagged, reducedMotion });

  useEffect(() => {
    propsRef.current = { intensity, flagged, reducedMotion };
  }, [intensity, flagged, reducedMotion]);

  const resources = useMemo(() => createSpoofGlitchResources(), []);
  const resourcesRef = useRef(resources);

  useEffect(() => {
    resourcesRef.current = resources;
    return () => {
      resources.dispose();
    };
  }, [resources]);

  useFrame((state) => {
    const group = groupRef.current;
    const ring = ringRef.current;
    if (!group || !ring) return;

    const latest = propsRef.current;
    const res = resourcesRef.current;
    const t = latest.reducedMotion ? fxConfig.spoofGlitch.reducedMotionPhase : state.clock.elapsedTime;
    const frame = computeSpoofGlitchState(t, latest.intensity, latest.flagged, latest.reducedMotion);

    group.visible = frame.visible;
    if (!frame.visible) return;

    const shellUniforms = res.shellMaterial.uniforms;
    if (shellUniforms.uTime) shellUniforms.uTime.value = t;
    if (shellUniforms.uOpacity) shellUniforms.uOpacity.value = frame.shellOpacity;
    if (shellUniforms.uIntensity) shellUniforms.uIntensity.value = frame.clampedIntensity;

    const ringUniforms = res.ringMaterial.uniforms;
    if (ringUniforms.uTime) ringUniforms.uTime.value = t;
    if (ringUniforms.uOpacity) ringUniforms.uOpacity.value = frame.ringOpacity;

    ring.scale.set(frame.ringScale, 1, frame.ringScale);
    ring.rotation.y = frame.ringRotationY;
  });

  return (
    <group
      ref={groupRef}
      position={[position[0], position[1], position[2]]}
      visible={flagged}
      name="fx-spoof-glitch"
    >
      <mesh
        geometry={resources.shellGeometry}
        material={resources.shellMaterial}
        name="fx-spoof-glitch-shell"
      />
      <mesh
        ref={ringRef}
        geometry={resources.ringGeometry}
        material={resources.ringMaterial}
        position={[0, fxConfig.spoofGlitch.ringYOffset, 0]}
        name="fx-spoof-glitch-ring"
      />
    </group>
  );
}
