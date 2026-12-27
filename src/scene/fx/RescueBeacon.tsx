import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { computeRescueBeaconState, fxConfig } from '../../config/fx.config';
import { createRescueBeaconResources, createRescueRouteGeometry } from './fxBuilders';
import type { RescueBeaconProps } from './types';

/**
 * Elevated route trace arc and target beacon flare/ring to a harvester in distress.
 * Draw calls: 3 (0 when progress is outside (0, 1)).
 */
export function RescueBeacon({
  from,
  to,
  progress,
  reducedMotion = false,
}: RescueBeaconProps) {
  const groupRef = useRef<Group | null>(null);
  const beaconRef = useRef<Mesh | null>(null);
  const ringRef = useRef<Mesh | null>(null);
  const propsRef = useRef({ progress, reducedMotion });

  useEffect(() => {
    propsRef.current = { progress, reducedMotion };
  }, [progress, reducedMotion]);

  const resources = useMemo(() => createRescueBeaconResources(), []);
  const resourcesRef = useRef(resources);
  const routeGeometry = useMemo(
    () => createRescueRouteGeometry(from, to),
    // Rebuild tube only when endpoint coordinates actually change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [from[0], from[1], from[2], to[0], to[1], to[2]],
  );

  useEffect(() => {
    resourcesRef.current = resources;
    return () => {
      resources.dispose();
    };
  }, [resources]);

  useEffect(() => {
    return () => {
      routeGeometry.dispose();
    };
  }, [routeGeometry]);

  useFrame((state) => {
    const group = groupRef.current;
    const beacon = beaconRef.current;
    const ring = ringRef.current;
    if (!group || !beacon || !ring) return;

    const latest = propsRef.current;
    const res = resourcesRef.current;
    const frame = computeRescueBeaconState(latest.progress);
    group.visible = frame.visible;
    if (!frame.visible) return;

    const t = latest.reducedMotion ? 0 : state.clock.elapsedTime * fxConfig.rescueBeacon.pulseSpeedHz;

    const routeUniforms = res.routeMaterial.uniforms;
    if (routeUniforms.uTime) routeUniforms.uTime.value = t;
    if (routeUniforms.uProgress) routeUniforms.uProgress.value = frame.routeProgress;

    const beaconUniforms = res.beaconMaterial.uniforms;
    if (beaconUniforms.uTime) beaconUniforms.uTime.value = t;
    if (beaconUniforms.uOpacity) beaconUniforms.uOpacity.value = frame.beaconOpacity;
    beacon.scale.set(1, frame.beaconHeightScale, 1);

    const ringUniforms = res.ringMaterial.uniforms;
    if (ringUniforms.uOpacity) ringUniforms.uOpacity.value = frame.ringOpacity;
    ring.scale.set(frame.ringRadius, 1, frame.ringRadius);
  });

  const initial = computeRescueBeaconState(progress);

  return (
    <group ref={groupRef} visible={initial.visible} name="fx-rescue-beacon">
      <mesh
        geometry={routeGeometry}
        material={resources.routeMaterial}
        name="fx-rescue-route"
      />
      <mesh
        ref={beaconRef}
        geometry={resources.beaconGeometry}
        material={resources.beaconMaterial}
        position={[to[0], to[1], to[2]]}
        name="fx-rescue-beacon-flare"
      />
      <mesh
        ref={ringRef}
        geometry={resources.ringGeometry}
        material={resources.ringMaterial}
        position={[to[0], to[1] + fxConfig.rescueBeacon.ringYOffset, to[2]]}
        name="fx-rescue-beacon-ring"
      />
    </group>
  );
}
