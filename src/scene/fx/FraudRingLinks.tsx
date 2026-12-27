import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedBufferAttribute, type InstancedMesh } from 'three';
import {
  clampFxUnit,
  computeFraudLinkPulsePhase,
  fxConfig,
} from '../../config/fx.config';
import {
  createFraudRingLinksResources,
  createLinkTransformScratch,
  writeFraudLinkMatrix,
} from './fxBuilders';
import type { FraudRingLink, FraudRingLinksProps } from './types';

/**
 * Instanced pulsing links between colluding vendor entities.
 * Always emits at most 2 draw calls regardless of link count (1 InstancedMesh
 * for beams + 1 InstancedMesh for traveling pulse beads).
 */
export function FraudRingLinks({ links, reducedMotion = false }: FraudRingLinksProps) {
  const lineMeshRef = useRef<InstancedMesh | null>(null);
  const beadMeshRef = useRef<InstancedMesh | null>(null);
  const linksRef = useRef<readonly FraudRingLink[]>(links);
  const reducedMotionRef = useRef(reducedMotion);
  const scratch = useMemo(() => createLinkTransformScratch(), []);
  const scratchRef = useRef(scratch);

  useEffect(() => {
    scratchRef.current = scratch;
  }, [scratch]);

  useEffect(() => {
    linksRef.current = links;
  }, [links]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const capacity = Math.max(1, links.length);
  const resources = useMemo(() => createFraudRingLinksResources(), []);
  const resourcesRef = useRef(resources);

  useEffect(() => {
    resourcesRef.current = resources;
    return () => {
      resources.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const lineMesh = lineMeshRef.current;
    const beadMesh = beadMeshRef.current;
    if (!lineMesh || !beadMesh) return;

    const s = scratchRef.current;
    const res = resourcesRef.current;
    const count = links.length;
    const phases = new Float32Array(Math.max(1, count));
    const strengths = new Float32Array(Math.max(1, count));

    for (let i = 0; i < count; i += 1) {
      const link = links[i];
      if (!link) continue;
      writeFraudLinkMatrix(link, s);
      lineMesh.setMatrixAt(i, s.dummy.matrix);
      phases[i] = (i * fxConfig.fraudRingLinks.pulsePhaseSpread) % 1;
      strengths[i] = clampFxUnit(link.strength);

      s.dummy.position.copy(s.mid);
      s.dummy.quaternion.identity();
      s.dummy.scale.setScalar(0.85 + 0.45 * clampFxUnit(link.strength));
      s.dummy.updateMatrix();
      beadMesh.setMatrixAt(i, s.dummy.matrix);
    }

    res.lineGeometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
    res.lineGeometry.setAttribute('aStrength', new InstancedBufferAttribute(strengths, 1));

    lineMesh.count = count;
    beadMesh.count = count;
    lineMesh.instanceMatrix.needsUpdate = true;
    beadMesh.instanceMatrix.needsUpdate = true;
    lineMesh.computeBoundingSphere();
    beadMesh.computeBoundingSphere();
  }, [links]);

  useFrame((state) => {
    const beadMesh = beadMeshRef.current;
    const currentLinks = linksRef.current;
    if (!beadMesh || currentLinks.length === 0) return;

    const rm = reducedMotionRef.current;
    const res = resourcesRef.current;
    const s = scratchRef.current;
    const elapsed = rm ? fxConfig.fraudRingLinks.reducedMotionPhase : state.clock.elapsedTime;
    const lineUniforms = res.lineMaterial.uniforms;
    if (lineUniforms.uTime) lineUniforms.uTime.value = elapsed;

    const yOff = fxConfig.fraudRingLinks.yOffset;
    const lift = fxConfig.fraudRingLinks.arcLift;

    for (let i = 0; i < currentLinks.length; i += 1) {
      const link = currentLinks[i];
      if (!link) continue;
      const phase = computeFraudLinkPulsePhase(elapsed, i, link.strength, rm);
      s.start.set(link.from[0], link.from[1] + yOff, link.from[2]);
      s.end.set(link.to[0], link.to[1] + yOff, link.to[2]);
      s.mid.lerpVectors(s.start, s.end, phase);
      s.mid.y += Math.sin(phase * Math.PI) * lift;

      const scale = (0.7 + 0.5 * clampFxUnit(link.strength)) * (0.75 + 0.45 * Math.sin(phase * Math.PI));
      s.dummy.position.copy(s.mid);
      s.dummy.quaternion.identity();
      s.dummy.scale.setScalar(scale);
      s.dummy.updateMatrix();
      beadMesh.setMatrixAt(i, s.dummy.matrix);
    }

    beadMesh.instanceMatrix.needsUpdate = true;
  });

  if (links.length === 0) return null;

  return (
    <group name="fx-fraud-ring-links">
      <instancedMesh
        ref={lineMeshRef}
        key={`lines-${capacity}`}
        args={[resources.lineGeometry, resources.lineMaterial, capacity]}
        name="fx-fraud-ring-lines-instanced"
      />
      <instancedMesh
        ref={beadMeshRef}
        key={`beads-${capacity}`}
        args={[resources.beadGeometry, resources.beadMaterial, capacity]}
        name="fx-fraud-ring-beads-instanced"
      />
    </group>
  );
}
