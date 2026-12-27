import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { computeQuarantineDomeState, fxConfig } from '../../config/fx.config';
import { createQuarantineDomeResources } from './fxBuilders';
import type { QuarantineDomeProps } from './types';

/**
 * Translucent containment dome and dashed perimeter lock ring on a quarantined entity.
 * Draw calls: 2 (0 when progress is outside (0, 1)).
 */
export function QuarantineDome({
  position,
  radius,
  progress,
  reducedMotion = false,
}: QuarantineDomeProps) {
  const groupRef = useRef<Group | null>(null);
  const domeRef = useRef<Mesh | null>(null);
  const ringRef = useRef<Mesh | null>(null);
  const propsRef = useRef({ radius, progress, reducedMotion });

  useEffect(() => {
    propsRef.current = { radius, progress, reducedMotion };
  }, [radius, progress, reducedMotion]);

  const resources = useMemo(() => createQuarantineDomeResources(), []);
  const resourcesRef = useRef(resources);

  useEffect(() => {
    resourcesRef.current = resources;
    return () => {
      resources.dispose();
    };
  }, [resources]);

  useFrame((state) => {
    const group = groupRef.current;
    const dome = domeRef.current;
    const ring = ringRef.current;
    if (!group || !dome || !ring) return;

    const latest = propsRef.current;
    const res = resourcesRef.current;
    const frame = computeQuarantineDomeState(latest.radius, latest.progress);
    group.visible = frame.visible;
    if (!frame.visible) return;

    const t = latest.reducedMotion ? 0 : state.clock.elapsedTime * fxConfig.quarantineDome.scanSpeedHz;
    const scaledRadius = frame.radius * frame.scale;

    const domeUniforms = res.domeMaterial.uniforms;
    if (domeUniforms.uTime) domeUniforms.uTime.value = t;
    if (domeUniforms.uOpacity) domeUniforms.uOpacity.value = frame.domeOpacity;
    dome.scale.setScalar(scaledRadius);

    const ringUniforms = res.ringMaterial.uniforms;
    if (ringUniforms.uTime) ringUniforms.uTime.value = t;
    if (ringUniforms.uOpacity) ringUniforms.uOpacity.value = frame.ringOpacity;
    ring.scale.set(scaledRadius, 1, scaledRadius);
  });

  const initial = computeQuarantineDomeState(radius, progress);

  return (
    <group
      ref={groupRef}
      position={[position[0], position[1], position[2]]}
      visible={initial.visible}
      name="fx-quarantine-dome"
    >
      <mesh
        ref={domeRef}
        geometry={resources.domeGeometry}
        material={resources.domeMaterial}
        name="fx-quarantine-dome-shell"
      />
      <mesh
        ref={ringRef}
        geometry={resources.ringGeometry}
        material={resources.ringMaterial}
        position={[0, fxConfig.quarantineDome.ringYOffset, 0]}
        name="fx-quarantine-dome-ring"
      />
    </group>
  );
}
