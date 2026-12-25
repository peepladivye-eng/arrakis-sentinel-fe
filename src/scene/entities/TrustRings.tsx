import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  type BufferGeometry,
  type InstancedMesh,
} from 'three';
import {
  resolveTrustRing,
  trustConfig,
  type TrustRingShape,
} from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from './coords';
import { createTrustGlyphGeometry } from './geometries';
import type { EntityView, HeightSampler } from './types';

export interface TrustRingsProps {
  entities: readonly EntityView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  visible?: boolean;
  reducedMotion?: boolean;
}

const TRUST_RING_VERTEX = /* glsl */ `
  attribute float aInnerRatio;
  attribute float aPhase;
  varying vec2 vUv;
  varying float vInnerRatio;
  varying float vPhase;
  varying vec3 vInstanceColor;

  void main() {
    vUv = uv;
    vInnerRatio = aInnerRatio;
    vPhase = aPhase;
    #ifdef USE_INSTANCING_COLOR
      vInstanceColor = instanceColor;
    #else
      vInstanceColor = vec3(1.0);
    #endif
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const TRUST_RING_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uReducedMotion;
  varying vec2 vUv;
  varying float vInnerRatio;
  varying float vPhase;
  varying vec3 vInstanceColor;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    float outerEdge = 1.0;
    float innerEdge = clamp(vInnerRatio, 0.2, 0.94);

    float outerMask = 1.0 - smoothstep(outerEdge - 0.045, outerEdge, dist);
    float innerMask = smoothstep(innerEdge - 0.03, innerEdge + 0.015, dist);
    float ring = outerMask * innerMask;

    float subtleHalo = exp(-pow((dist - innerEdge) * 5.0, 2.0)) * 0.22;
    float pulse = mix(1.0 + 0.12 * sin(uTime * 2.8 + vPhase), 1.0, uReducedMotion);
    float alpha = clamp((ring * 0.92 + subtleHalo * outerMask) * pulse, 0.0, 1.0);

    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vInstanceColor, alpha);
  }
`;

interface GlyphBucketProps {
  shape: TrustRingShape;
  items: EntityView[];
  colorHex: string;
  gridSize: number;
  sampleHeight?: HeightSampler;
}

function TrustGlyphLayer({ shape, items, colorHex, gridSize, sampleHeight }: GlyphBucketProps) {
  const meshRef = useRef<InstancedMesh | null>(null);
  const geometry = useMemo<BufferGeometry>(() => createTrustGlyphGeometry(shape), [shape]);
  const dummy = useMemo(() => new Object3D(), []);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const size = trustConfig.ring.glyphSize;
    const offset = trustConfig.ring.glyphRadius;

    for (let i = 0; i < items.length; i += 1) {
      const entity = items[i];
      if (!entity) continue;
      const [wx, wy, wz] = cellToWorld(
        entity.pos[0],
        entity.pos[1],
        gridSize,
        trustConfig.ring.glyphYOffset,
        sampleHeight,
      );
      dummy.position.set(wx + offset * 0.72, wy, wz + offset * 0.72);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(size, size, size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [dummy, gridSize, items, sampleHeight]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, items.length]}
      name={`trust-glyph-${shape}`}
    >
      <meshStandardMaterial
        color={colorHex}
        emissive={colorHex}
        emissiveIntensity={0.55}
        roughness={0.35}
        metalness={0.2}
      />
    </instancedMesh>
  );
}

/**
 * Per-entity trust ring decal with thickness scaled by trust and tier glyph shape:
 * - jade (>= 0.6): check-shield
 * - gold (0.35..0.6): triangle
 * - red (< 0.35): crossed-shield
 */
export function TrustRings({
  entities,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  visible = true,
  reducedMotion = false,
}: TrustRingsProps) {
  const ringMeshRef = useRef<InstancedMesh | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const tempColor = useMemo(() => new Color(), []);

  const ringGeometry = useMemo(() => {
    const diameter = trustConfig.ring.outerRadius * 2;
    const geom = new PlaneGeometry(diameter, diameter, 1, 1);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  const ringMatRef = useRef<ShaderMaterial | null>(null);

  const ringMaterial = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: TRUST_RING_VERTEX,
      fragmentShader: TRUST_RING_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    ringMatRef.current = ringMaterial;
  }, [ringMaterial]);

  useEffect(() => {
    const mat = ringMatRef.current;
    if (mat?.uniforms.uReducedMotion) {
      mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
    }
  }, [reducedMotion]);

  useEffect(() => {
    return () => {
      ringGeometry.dispose();
      ringMaterial.dispose();
    };
  }, [ringGeometry, ringMaterial]);

  const shapeBuckets = useMemo(() => {
    const trusted: EntityView[] = [];
    const caution: EntityView[] = [];
    const threat: EntityView[] = [];

    for (const entity of entities) {
      const spec = resolveTrustRing(entity.trust);
      if (spec.shape === 'check-shield') trusted.push(entity);
      else if (spec.shape === 'triangle') caution.push(entity);
      else threat.push(entity);
    }
    return { trusted, caution, threat };
  }, [entities]);

  useEffect(() => {
    const mesh = ringMeshRef.current;
    if (!mesh || entities.length === 0) return;

    const innerRatios = new Float32Array(entities.length);
    const phases = new Float32Array(entities.length);

    for (let i = 0; i < entities.length; i += 1) {
      const entity = entities[i];
      if (!entity) continue;
      const spec = resolveTrustRing(entity.trust);
      const [wx, wy, wz] = cellToWorld(
        entity.pos[0],
        entity.pos[1],
        gridSize,
        trustConfig.ring.yOffset,
        sampleHeight,
      );

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      tempColor.set(getSceneColor(spec.colorToken));
      mesh.setColorAt(i, tempColor);

      innerRatios[i] = spec.innerRadius / spec.outerRadius;
      phases[i] = i * 0.85;
    }

    ringGeometry.setAttribute('aInnerRatio', new InstancedBufferAttribute(innerRatios, 1));
    ringGeometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));

    mesh.count = entities.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [dummy, entities, gridSize, ringGeometry, sampleHeight, tempColor]);

  useFrame((state) => {
    const mat = ringMatRef.current;
    if (mat?.uniforms.uTime) {
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  if (!visible || entities.length === 0) return null;

  return (
    <group name="trust-rings-layer">
      <instancedMesh
        ref={ringMeshRef}
        args={[ringGeometry, ringMaterial, entities.length]}
        frustumCulled={false}
        name="trust-rings-decals"
      />
      <TrustGlyphLayer
        shape="check-shield"
        items={shapeBuckets.trusted}
        colorHex={getSceneColor(trustConfig.tierStyle.trusted.colorToken)}
        gridSize={gridSize}
        sampleHeight={sampleHeight}
      />
      <TrustGlyphLayer
        shape="triangle"
        items={shapeBuckets.caution}
        colorHex={getSceneColor(trustConfig.tierStyle.caution.colorToken)}
        gridSize={gridSize}
        sampleHeight={sampleHeight}
      />
      <TrustGlyphLayer
        shape="crossed-shield"
        items={shapeBuckets.threat}
        colorHex={getSceneColor(trustConfig.tierStyle.threat.colorToken)}
        gridSize={gridSize}
        sampleHeight={sampleHeight}
      />
    </group>
  );
}
