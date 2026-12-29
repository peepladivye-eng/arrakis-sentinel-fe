import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color,
  ConeGeometry,
  DoubleSide,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Vector3,
  type InstancedMesh,
  type MeshBasicMaterial,
} from 'three';
import {
  clampUnit,
  entityMaterialConfig,
  markerLegibilityConfig,
  overlayConfig,
} from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from '../entities/coords';
import {
  clusterMarkersForLod,
  computeClampedMarkerScale,
  computeGroundedY,
  computeMarkerDistanceFade,
} from '../entities/grounding';
import { alignQuaternionToTerrain } from '../entities/terrainDrape';
import type { HeightSampler, HotspotView } from '../entities/types';

export interface HotspotMarkersProps {
  hotspots: readonly HotspotView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  detailAmp?: number;
  visible?: boolean;
  reducedMotion?: boolean;
}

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
    float core = 1.0 - smoothstep(0.6, 1.0, d);
    float alpha = core * 0.92 * uFade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vInstanceColor, alpha);
  }
`;

/**
 * Draped ring decals & restrained beacon pins for top predicted risk hotspots,
 * with min-pixel legibility clamping, distance fade, and LOD collapse into instanced dots.
 */
export function HotspotMarkers({
  hotspots,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  visible = true,
  reducedMotion = false,
}: HotspotMarkersProps) {
  const { camera, size } = useThree();
  const pinMeshRef = useRef<InstancedMesh | null>(null);
  const ringMeshRef = useRef<InstancedMesh | null>(null);
  const lodMeshRef = useRef<InstancedMesh | null>(null);
  const ringMatRef = useRef<MeshBasicMaterial | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const quat = useMemo(() => new Quaternion(), []);
  const normalVec = useMemo(() => new Vector3(), []);
  const tempColor = useMemo(() => new Color(), []);
  const posVec = useMemo(() => new Vector3(), []);
  const centerVec = useMemo(() => new Vector3(0, 0, 0), []);
  const hotspotsRef = useRef<readonly HotspotView[]>(hotspots);
  const sampleHeightRef = useRef<HeightSampler | undefined>(sampleHeight);
  const detailAmpRef = useRef<number>(detailAmp);

  useEffect(() => {
    hotspotsRef.current = hotspots;
    sampleHeightRef.current = sampleHeight;
    detailAmpRef.current = detailAmp;
  }, [detailAmp, hotspots, sampleHeight]);

  const pinGeometry = useMemo(() => {
    const geom = new ConeGeometry(overlayConfig.hotspot.pinRadius, 1.0, 6);
    geom.rotateX(Math.PI);
    geom.translate(0, 0.5, 0);
    return geom;
  }, []);

  const ringGeometry = useMemo(() => {
    const geom = new RingGeometry(overlayConfig.hotspot.ringInnerRatio, 1.0, 32);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  const lodDotGeometry = useMemo(() => {
    const d = markerLegibilityConfig.lod.dotBaseRadius * 2;
    const geom = new PlaneGeometry(d, d, 1, 1);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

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

  // Mirror mutable material into a plain ref for frame-loop mutation.
  const lodDotMatRef = useRef<ShaderMaterial | null>(null);
  useEffect(() => {
    lodDotMatRef.current = lodDotMaterial;
  }, [lodDotMaterial]);

  useEffect(() => {
    return () => {
      pinGeometry.dispose();
      ringGeometry.dispose();
      lodDotGeometry.dispose();
      lodDotMaterial.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tierColors = useMemo(
    () => ({
      threat: new Color(getSceneColor('threat')),
      warn: new Color(getSceneColor('warn')),
      spice: new Color(getSceneColor('spice')),
    }),
    [],
  );

  useEffect(() => {
    const pinMesh = pinMeshRef.current;
    const ringMesh = ringMeshRef.current;
    if (!pinMesh || !ringMesh) return;

    for (let i = 0; i < hotspots.length; i += 1) {
      const hs = hotspots[i];
      if (!hs) continue;
      const p = clampUnit(hs.p);
      const height = overlayConfig.hotspot.pinBaseHeight + p * overlayConfig.hotspot.maxHeight;
      const radius = overlayConfig.hotspot.baseRadius + p * overlayConfig.hotspot.radiusScale;
      const baseHeight = sampleHeight ? sampleHeight(hs.cell[0], hs.cell[1]) : 0;
      const [wx, , wz] = cellToWorld(hs.cell[0], hs.cell[1], gridSize, 0);
      const wy = computeGroundedY(baseHeight, overlayConfig.hotspot.yOffset, detailAmp, 0);

      dummy.position.set(wx, wy + height * 0.25, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.85 + p * 0.45, height, 0.85 + p * 0.45);
      dummy.updateMatrix();
      pinMesh.setMatrixAt(i, dummy.matrix);

      alignQuaternionToTerrain(hs.cell[0], hs.cell[1], sampleHeight, quat, normalVec, 0.95);
      dummy.position.set(wx, wy, wz);
      dummy.quaternion.copy(quat);
      dummy.scale.set(radius, 1, radius);
      dummy.updateMatrix();
      ringMesh.setMatrixAt(i, dummy.matrix);

      const col =
        p >= overlayConfig.hotspot.highThreshold
          ? tierColors.threat
          : p >= overlayConfig.hotspot.midThreshold
            ? tierColors.warn
            : tierColors.spice;
      tempColor.copy(col);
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
  }, [detailAmp, dummy, gridSize, hotspots, normalVec, quat, sampleHeight, tempColor, tierColors]);

  useFrame((state) => {
    const list = hotspotsRef.current;
    if (list.length === 0) return;

    const pinMesh = pinMeshRef.current;
    const ringMesh = ringMeshRef.current;
    const lodMesh = lodMeshRef.current;
    const mat = ringMatRef.current;
    const sampler = sampleHeightRef.current;
    const dAmp = detailAmpRef.current;

    const fovDeg =
      camera instanceof PerspectiveCamera ? camera.fov : markerLegibilityConfig.defaultFovDeg;
    const viewportH = size.height > 0 ? size.height : markerLegibilityConfig.defaultViewportHeightPx;
    const camDist = camera.position.distanceTo(centerVec);
    const fade = Math.max(0.22, computeMarkerDistanceFade(camDist));
    const collapseDist = markerLegibilityConfig.lod.hotspotCollapseDistance;

    if (lodDotMatRef.current?.uniforms.uFade) {
      lodDotMatRef.current.uniforms.uFade.value = Math.max(0.32, fade);
    }

    if (camDist >= collapseDist && lodMesh) {
      if (pinMesh) pinMesh.visible = false;
      if (ringMesh) ringMesh.visible = false;
      lodMesh.visible = true;

      const half = gridSize * 0.5;
      const lodInput = list.map((hs) => {
        const p = clampUnit(hs.p);
        const tierCode =
          p >= overlayConfig.hotspot.highThreshold
            ? 2
            : p >= overlayConfig.hotspot.midThreshold
              ? 1
              : 0;
        return {
          x: hs.cell[0] - half,
          z: hs.cell[1] - half,
          priority: p,
          tierCode,
        };
      });

      const lod = clusterMarkersForLod(
        lodInput,
        camDist,
        collapseDist,
        markerLegibilityConfig.lod.clusterCellSize,
      );
      const dotNaturalDia = markerLegibilityConfig.lod.dotBaseRadius * 2;
      for (let i = 0; i < lod.items.length; i += 1) {
        const c = lod.items[i];
        if (!c) continue;
        const baseHeight = sampler ? sampler(c.x + half, c.z + half) : 0;
        const wy = computeGroundedY(baseHeight, markerLegibilityConfig.lod.dotYOffset, dAmp, 0);
        const dist = camera.position.distanceTo(posVec.set(c.x, wy, c.z));
        const clampScale = computeClampedMarkerScale(dotNaturalDia, dist, fovDeg, viewportH);
        const countBoost = 1 + Math.min(0.85, (c.count - 1) * 0.25);

        dummy.position.set(c.x, wy, c.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(clampScale * countBoost, 1, clampScale * countBoost);
        dummy.updateMatrix();
        lodMesh.setMatrixAt(i, dummy.matrix);

        const col =
          c.dominantTierCode >= 2
            ? tierColors.threat
            : c.dominantTierCode === 1
              ? tierColors.warn
              : tierColors.spice;
        lodMesh.setColorAt(i, col);
      }
      lodMesh.count = lod.items.length;
      lodMesh.instanceMatrix.needsUpdate = true;
      if (lodMesh.instanceColor) lodMesh.instanceColor.needsUpdate = true;
      return;
    }

    if (pinMesh) pinMesh.visible = true;
    if (ringMesh) ringMesh.visible = true;
    if (lodMesh) lodMesh.visible = false;

    const t = state.clock.elapsedTime;
    if (ringMesh) {
      for (let i = 0; i < list.length; i += 1) {
        const hs = list[i];
        if (!hs) continue;
        const p = clampUnit(hs.p);
        const pulse = reducedMotion
          ? 1
          : 1 + 0.14 * Math.sin(t * overlayConfig.hotspot.pulseSpeedHz * Math.PI * 2 + i);
        const baseRadius = overlayConfig.hotspot.baseRadius + p * overlayConfig.hotspot.radiusScale;
        const baseHeight = sampler ? sampler(hs.cell[0], hs.cell[1]) : 0;
        const [wx, , wz] = cellToWorld(hs.cell[0], hs.cell[1], gridSize, 0);
        const wy = computeGroundedY(baseHeight, overlayConfig.hotspot.yOffset, dAmp, 0);
        const dist = camera.position.distanceTo(posVec.set(wx, wy, wz));
        const clampScale = computeClampedMarkerScale(baseRadius * 2, dist, fovDeg, viewportH);
        const radius = baseRadius * pulse * clampScale;

        alignQuaternionToTerrain(hs.cell[0], hs.cell[1], sampler, quat, normalVec, 0.95);
        dummy.position.set(wx, wy, wz);
        dummy.quaternion.copy(quat);
        dummy.scale.set(radius, 1, radius);
        dummy.updateMatrix();
        ringMesh.setMatrixAt(i, dummy.matrix);
      }
      ringMesh.instanceMatrix.needsUpdate = true;
    }

    if (mat) {
      const pulseAlpha = reducedMotion
        ? 0.78
        : 0.65 + 0.22 * Math.sin(t * overlayConfig.hotspot.pulseSpeedHz * Math.PI * 2);
      mat.opacity = pulseAlpha * fade;
    }
  });

  if (!visible || hotspots.length === 0) return null;

  return (
    <group name="hotspot-markers-layer">
      <instancedMesh
        ref={pinMeshRef}
        args={[pinGeometry, undefined, hotspots.length]}
        frustumCulled={false}
        name="hotspot-pins"
      >
        <meshStandardMaterial
          roughness={0.48}
          metalness={0.32}
          emissiveIntensity={overlayConfig.hotspot.emissiveIntensity}
        />
      </instancedMesh>
      <instancedMesh
        ref={ringMeshRef}
        args={[ringGeometry, undefined, hotspots.length]}
        frustumCulled={false}
        renderOrder={3}
        name="hotspot-rings"
      >
        <meshBasicMaterial
          ref={ringMatRef}
          transparent
          opacity={0.78}
          depthWrite={false}
          side={DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </instancedMesh>
      <instancedMesh
        ref={lodMeshRef}
        args={[lodDotGeometry, lodDotMaterial, hotspots.length]}
        frustumCulled={false}
        renderOrder={3}
        visible={false}
        name="hotspot-lod-dots"
      />
    </group>
  );
}
