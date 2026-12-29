import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
} from 'three';
import {
  entityMaterialConfig,
  markerLegibilityConfig,
  resolveTrustRing,
  trustConfig,
  type TrustRingShape,
} from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from './coords';
import { createTrustGlyphGeometry } from './geometries';
import {
  clusterMarkersForLod,
  computeClampedMarkerScale,
  computeGroundedY,
  computeMarkerDistanceFade,
} from './grounding';
import { alignQuaternionToTerrain } from './terrainDrape';
import type { EntityView, HeightSampler } from './types';

export interface TrustRingsProps {
  entities: readonly EntityView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  detailAmp?: number;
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
  uniform float uFade;
  uniform float uFeather;
  varying vec2 vUv;
  varying float vInnerRatio;
  varying float vPhase;
  varying vec3 vInstanceColor;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    float outerEdge = 1.0;
    float innerEdge = clamp(vInnerRatio, 0.2, 0.96);

    float outerMask = 1.0 - smoothstep(outerEdge - uFeather, outerEdge, dist);
    float innerMask = smoothstep(innerEdge - uFeather * 0.85, innerEdge + uFeather * 0.35, dist);
    float ring = outerMask * innerMask;

    float subtleHalo = exp(-pow((dist - innerEdge) * 8.0, 2.0)) * 0.14;
    float pulse = mix(1.0 + 0.08 * sin(uTime * 2.4 + vPhase), 1.0, uReducedMotion);
    float alpha = clamp((ring * 0.9 + subtleHalo * outerMask) * pulse * uFade, 0.0, 1.0);

    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vInstanceColor, alpha);
  }
`;

const LOD_DOT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vInstanceColor;

  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING_COLOR
      vInstanceColor = instanceColor;
    #else
      vInstanceColor = vec3(1.0);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const LOD_DOT_FRAGMENT = /* glsl */ `
  uniform float uFade;
  varying vec2 vUv;
  varying vec3 vInstanceColor;

  void main() {
    vec2 c = (vUv - 0.5) * 2.0;
    float d = length(c);
    float core = 1.0 - smoothstep(0.62, 1.0, d);
    float alpha = core * 0.92 * uFade;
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
  detailAmp: number;
  groupRef: { current: InstancedMesh | null };
}

function TrustGlyphLayer({
  shape,
  items,
  colorHex,
  gridSize,
  sampleHeight,
  detailAmp,
  groupRef,
}: GlyphBucketProps) {
  const geometry = useMemo<BufferGeometry>(() => createTrustGlyphGeometry(shape), [shape]);
  const dummy = useMemo(() => new Object3D(), []);
  const quat = useMemo(() => new Quaternion(), []);
  const normalVec = useMemo(() => new Vector3(), []);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    const mesh = groupRef.current;
    if (!mesh) return;
    const size = trustConfig.ring.glyphSize;
    const offset = trustConfig.ring.glyphRadius;

    for (let i = 0; i < items.length; i += 1) {
      const entity = items[i];
      if (!entity) continue;
      const gx = entity.pos[0] + offset * 0.72;
      const gy = entity.pos[1] + offset * 0.72;
      const baseHeight = sampleHeight ? sampleHeight(gx, gy) : 0;
      const [wx, , wz] = cellToWorld(gx, gy, gridSize, 0);
      const wy = computeGroundedY(baseHeight, trustConfig.ring.glyphYOffset, detailAmp, 0);

      alignQuaternionToTerrain(gx, gy, sampleHeight, quat, normalVec, 0.9);
      dummy.position.set(wx, wy, wz);
      dummy.quaternion.copy(quat);
      dummy.scale.set(size, size, size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [detailAmp, dummy, gridSize, groupRef, items, normalVec, quat, sampleHeight]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={groupRef}
      args={[geometry, undefined, items.length]}
      renderOrder={4}
      name={`trust-glyph-${shape}`}
    >
      <meshStandardMaterial
        color={colorHex}
        emissive={colorHex}
        emissiveIntensity={0.28}
        roughness={0.45}
        metalness={0.22}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </instancedMesh>
  );
}

/**
 * Per-entity trust ring decals draped onto the terrain with:
 * - Thin crisp SDF rings aligned to local terrain normal (`polygonOffset`, zero z-fighting)
 * - Minimum pixel size clamp and smooth distance fade from `worldConfig.markers`
 * - Distance LOD collapsing many rings into fewer instanced dots beyond `trustCollapseDistance`
 */
export function TrustRings({
  entities,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  visible = true,
  reducedMotion = false,
}: TrustRingsProps) {
  const { camera, size } = useThree();
  const ringMeshRef = useRef<InstancedMesh | null>(null);
  const lodMeshRef = useRef<InstancedMesh | null>(null);
  const trustedGlyphRef = useRef<InstancedMesh | null>(null);
  const cautionGlyphRef = useRef<InstancedMesh | null>(null);
  const threatGlyphRef = useRef<InstancedMesh | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const quat = useMemo(() => new Quaternion(), []);
  const normalVec = useMemo(() => new Vector3(), []);
  const tempColor = useMemo(() => new Color(), []);
  const entityPosVec = useMemo(() => new Vector3(), []);
  const centerVec = useMemo(() => new Vector3(), []);

  const ringGeometry = useMemo(() => {
    const diameter = trustConfig.ring.outerRadius * 2;
    const geom = new PlaneGeometry(
      diameter,
      diameter,
      trustConfig.ring.decalSegments,
      trustConfig.ring.decalSegments,
    );
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  const lodDotGeometry = useMemo(() => {
    const d = markerLegibilityConfig.lod.dotBaseRadius * 2;
    const geom = new PlaneGeometry(d, d, 1, 1);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  const [ringMaterial] = useState(() => new ShaderMaterial({
    vertexShader: TRUST_RING_VERTEX,
    fragmentShader: TRUST_RING_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uReducedMotion: { value: reducedMotion ? 1 : 0 },
      uFade: { value: 1 },
      uFeather: { value: trustConfig.ring.edgeFeather },
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));

  const [lodDotMaterial] = useState(() => new ShaderMaterial({
    vertexShader: LOD_DOT_VERTEX,
    fragmentShader: LOD_DOT_FRAGMENT,
    uniforms: {
      uFade: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  }));

  const entitiesRef = useRef<readonly EntityView[]>(entities);
  const sampleHeightRef = useRef<HeightSampler | undefined>(sampleHeight);
  const detailAmpRef = useRef<number>(detailAmp);
  const isLodCollapsedRef = useRef<boolean>(false);

  // Mirror mutable Three.js objects into plain refs so frame loops can mutate
  // without touching the hook return values directly (react-hooks/immutability).
  const ringMatRef = useRef<ShaderMaterial | null>(null);
  const lodDotMatRef = useRef<ShaderMaterial | null>(null);
  useEffect(() => {
    ringMatRef.current = ringMaterial;
    lodDotMatRef.current = lodDotMaterial;
  }, [ringMaterial, lodDotMaterial]);

  useEffect(() => {
    entitiesRef.current = entities;
    sampleHeightRef.current = sampleHeight;
    detailAmpRef.current = detailAmp;
  }, [detailAmp, entities, sampleHeight]);

  useEffect(() => {
    const rMat = ringMatRef.current;
    if (rMat?.uniforms.uReducedMotion) {
      rMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
    }
  }, [reducedMotion]);

  useEffect(() => {
    return () => {
      ringGeometry.dispose();
      lodDotGeometry.dispose();
      ringMaterial.dispose();
      lodDotMaterial.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  const tierColors = useMemo(
    () => ({
      trusted: new Color(getSceneColor(trustConfig.tierStyle.trusted.colorToken)),
      caution: new Color(getSceneColor(trustConfig.tierStyle.caution.colorToken)),
      threat: new Color(getSceneColor(trustConfig.tierStyle.threat.colorToken)),
    }),
    [],
  );

  // Build ring instance attributes once when entity list changes.
  useEffect(() => {
    const mesh = ringMeshRef.current;
    if (!mesh || entities.length === 0) return;

    const innerRatios = new Float32Array(entities.length);
    const phases = new Float32Array(entities.length);

    for (let i = 0; i < entities.length; i += 1) {
      const entity = entities[i];
      if (!entity) continue;
      const spec = resolveTrustRing(entity.trust);
      const baseHeight = sampleHeight ? sampleHeight(entity.pos[0], entity.pos[1]) : 0;
      const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize, 0);
      const wy = computeGroundedY(baseHeight, trustConfig.ring.yOffset, detailAmp, 0);

      alignQuaternionToTerrain(entity.pos[0], entity.pos[1], sampleHeight, quat, normalVec, 0.95);
      dummy.position.set(wx, wy, wz);
      dummy.quaternion.copy(quat);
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
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [detailAmp, dummy, entities, gridSize, normalVec, quat, ringGeometry, sampleHeight, tempColor]);

  // Inside useFrame: apply min-pixel clamp, distance fade, and LOD collapse with zero React re-renders (F9).
  useFrame((state) => {
    const list = entitiesRef.current;
    if (list.length === 0) return;

    const rMat = ringMatRef.current;
    const ldMat = lodDotMatRef.current;

    if (rMat?.uniforms.uTime) {
      rMat.uniforms.uTime.value = state.clock.elapsedTime;
    }

    const fovDeg =
      camera instanceof PerspectiveCamera ? camera.fov : markerLegibilityConfig.defaultFovDeg;
    const viewportH = size.height > 0 ? size.height : markerLegibilityConfig.defaultViewportHeightPx;
    const camDist = camera.position.distanceTo(centerVec.set(0, 0, 0));
    const fade = Math.max(0.18, computeMarkerDistanceFade(camDist));
    if (rMat?.uniforms.uFade) rMat.uniforms.uFade.value = fade;
    if (ldMat?.uniforms.uFade) ldMat.uniforms.uFade.value = Math.max(0.28, fade);

    const collapseDist = markerLegibilityConfig.lod.trustCollapseDistance;
    const shouldCollapse = camDist >= collapseDist;
    const ringMesh = ringMeshRef.current;
    const lodMesh = lodMeshRef.current;
    const sampler = sampleHeightRef.current;
    const dAmp = detailAmpRef.current;

    if (shouldCollapse && lodMesh) {
      if (ringMesh) ringMesh.visible = false;
      if (trustedGlyphRef.current) trustedGlyphRef.current.visible = false;
      if (cautionGlyphRef.current) cautionGlyphRef.current.visible = false;
      if (threatGlyphRef.current) threatGlyphRef.current.visible = false;
      lodMesh.visible = true;

      const lodInput = list.map((e) => {
        const half = gridSize * 0.5;
        const spec = resolveTrustRing(e.trust);
        const tierCode = spec.tier === 'threat' ? 2 : spec.tier === 'caution' ? 1 : 0;
        return {
          x: e.pos[0] - half,
          z: e.pos[1] - half,
          priority: 1 - e.trust,
          tierCode,
        };
      });

      const lod = clusterMarkersForLod(
        lodInput,
        camDist,
        collapseDist,
        markerLegibilityConfig.lod.clusterCellSize,
      );
      const half = gridSize * 0.5;
      const dotNaturalDia = markerLegibilityConfig.lod.dotBaseRadius * 2;

      for (let i = 0; i < lod.items.length; i += 1) {
        const cluster = lod.items[i];
        if (!cluster) continue;
        const cx = cluster.x + half;
        const cy = cluster.z + half;
        const baseHeight = sampler ? sampler(cx, cy) : 0;
        const wy = computeGroundedY(baseHeight, markerLegibilityConfig.lod.dotYOffset, dAmp, 0);
        const dist = camera.position.distanceTo(entityPosVec.set(cluster.x, wy, cluster.z));
        const clampScale = computeClampedMarkerScale(dotNaturalDia, dist, fovDeg, viewportH);
        const countBoost = 1 + Math.min(0.8, (cluster.count - 1) * 0.2);

        dummy.position.set(cluster.x, wy, cluster.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(clampScale * countBoost, 1, clampScale * countBoost);
        dummy.updateMatrix();
        lodMesh.setMatrixAt(i, dummy.matrix);

        const col =
          cluster.dominantTierCode >= 2
            ? tierColors.threat
            : cluster.dominantTierCode === 1
              ? tierColors.caution
              : tierColors.trusted;
        lodMesh.setColorAt(i, col);
      }
      lodMesh.count = lod.items.length;
      lodMesh.instanceMatrix.needsUpdate = true;
      if (lodMesh.instanceColor) lodMesh.instanceColor.needsUpdate = true;
      isLodCollapsedRef.current = true;
    } else if (ringMesh) {
      ringMesh.visible = true;
      if (trustedGlyphRef.current) trustedGlyphRef.current.visible = true;
      if (cautionGlyphRef.current) cautionGlyphRef.current.visible = true;
      if (threatGlyphRef.current) threatGlyphRef.current.visible = true;
      if (lodMesh) lodMesh.visible = false;

      const naturalDia = trustConfig.ring.outerRadius * 2;
      for (let i = 0; i < list.length; i += 1) {
        const entity = list[i];
        if (!entity) continue;
        const baseHeight = sampler ? sampler(entity.pos[0], entity.pos[1]) : 0;
        const [wx, , wz] = cellToWorld(entity.pos[0], entity.pos[1], gridSize, 0);
        const wy = computeGroundedY(baseHeight, trustConfig.ring.yOffset, dAmp, 0);
        const dist = camera.position.distanceTo(entityPosVec.set(wx, wy, wz));
        const clampScale = computeClampedMarkerScale(naturalDia, dist, fovDeg, viewportH);

        alignQuaternionToTerrain(entity.pos[0], entity.pos[1], sampler, quat, normalVec, 0.95);
        dummy.position.set(wx, wy, wz);
        dummy.quaternion.copy(quat);
        dummy.scale.set(clampScale, 1, clampScale);
        dummy.updateMatrix();
        ringMesh.setMatrixAt(i, dummy.matrix);
      }
      ringMesh.instanceMatrix.needsUpdate = true;
      isLodCollapsedRef.current = false;
    }
  });

  if (!visible || entities.length === 0) return null;

  return (
    <group name="trust-rings-layer">
      <instancedMesh
        ref={ringMeshRef}
        args={[ringGeometry, ringMaterial, entities.length]}
        frustumCulled={false}
        renderOrder={2}
        name="trust-rings-decals"
      />
      <instancedMesh
        ref={lodMeshRef}
        args={[lodDotGeometry, lodDotMaterial, entities.length]}
        frustumCulled={false}
        renderOrder={3}
        visible={false}
        name="trust-rings-lod-dots"
      />
      <TrustGlyphLayer
        shape="check-shield"
        items={shapeBuckets.trusted}
        colorHex={getSceneColor(trustConfig.tierStyle.trusted.colorToken)}
        gridSize={gridSize}
        sampleHeight={sampleHeight}
        detailAmp={detailAmp}
        groupRef={trustedGlyphRef}
      />
      <TrustGlyphLayer
        shape="triangle"
        items={shapeBuckets.caution}
        colorHex={getSceneColor(trustConfig.tierStyle.caution.colorToken)}
        gridSize={gridSize}
        sampleHeight={sampleHeight}
        detailAmp={detailAmp}
        groupRef={cautionGlyphRef}
      />
      <TrustGlyphLayer
        shape="crossed-shield"
        items={shapeBuckets.threat}
        colorHex={getSceneColor(trustConfig.tierStyle.threat.colorToken)}
        gridSize={gridSize}
        sampleHeight={sampleHeight}
        detailAmp={detailAmp}
        groupRef={threatGlyphRef}
      />
    </group>
  );
}
