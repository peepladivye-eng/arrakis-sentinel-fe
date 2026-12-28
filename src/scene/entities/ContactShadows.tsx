import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type InstancedMesh,
} from 'three';
import {
  entityMaterialConfig,
  getEntitySpec,
  statusVisualConfig,
} from '../../config/entities.config';
import { theme } from '../../theme/theme';
import { cellToWorld, DEFAULT_GRID_SIZE } from './coords';
import { computeGroundedY } from './grounding';
import { alignQuaternionToTerrain } from './terrainDrape';
import type { EntityView, HeightSampler } from './types';

export interface ContactShadowsProps {
  entities: readonly EntityView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  detailAmp?: number;
  visible?: boolean;
}

const CONTACT_SHADOW_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const CONTACT_SHADOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    // Soft Gaussian-like falloff anchored under the entity footprint.
    float alpha = exp(-d * d * 2.8) * (1.0 - smoothstep(0.75, 1.0, d)) * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function getStatusScaleMult(status: string): number {
  switch (status) {
    case 'degraded':
      return statusVisualConfig.degraded.scaleMult;
    case 'quarantined':
      return statusVisualConfig.quarantined.scaleMult;
    case 'lost':
      return statusVisualConfig.lost.scaleMult;
    default:
      return statusVisualConfig.ok.scaleMult;
  }
}

/**
 * Single-draw-call instanced soft blob contact shadow decals seated on the terrain
 * underneath every entity to ground silhouettes cleanly even under grazing light.
 */
export function ContactShadows({
  entities,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  visible = true,
}: ContactShadowsProps) {
  const meshRef = useRef<InstancedMesh | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const quat = useMemo(() => new Quaternion(), []);
  const normalVec = useMemo(() => new Vector3(), []);

  const geometry = useMemo(() => {
    const geom = new PlaneGeometry(2, 2, 1, 1);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  const shadowHex = theme.scene.sand[entityMaterialConfig.contactShadow.colorToken];

  const material = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: CONTACT_SHADOW_VERTEX,
      fragmentShader: CONTACT_SHADOW_FRAGMENT,
      uniforms: {
        uColor: { value: new Color(shadowHex) },
        uOpacity: { value: entityMaterialConfig.contactShadow.opacity },
      },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  }, [shadowHex]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const { yOffset, radiusFactor, minRadius } = entityMaterialConfig.contactShadow;
    for (let i = 0; i < entities.length; i += 1) {
      const entity = entities[i];
      if (!entity) continue;
      const spec = getEntitySpec(entity.kind);
      const statusScale = getStatusScaleMult(entity.status);
      const baseHeight = sampleHeight ? sampleHeight(entity.pos[0], entity.pos[1]) : 0;
      const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize, 0);
      const wy = computeGroundedY(baseHeight, yOffset, detailAmp, 0);

      // Slightly soften & shrink contact shadows for airborne units.
      const airAtten = spec.yOffset > 0.25 ? 0.85 : 1.0;
      const rx = Math.max(minRadius, spec.scale[0] * radiusFactor * statusScale * airAtten);
      const rz = Math.max(minRadius, spec.scale[2] * radiusFactor * statusScale * airAtten);

      alignQuaternionToTerrain(entity.pos[0], entity.pos[1], sampleHeight, quat, normalVec, 0.85);
      dummy.position.set(wx, wy, wz);
      dummy.quaternion.copy(quat);
      dummy.rotateY(-entity.heading + Math.PI / 2);
      dummy.scale.set(rx, 1, rz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.count = entities.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [detailAmp, dummy, entities, gridSize, normalVec, quat, sampleHeight]);

  if (!visible || entities.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, Math.max(1, entities.length)]}
      renderOrder={1}
      frustumCulled={false}
      name="entity-contact-shadows"
    />
  );
}
