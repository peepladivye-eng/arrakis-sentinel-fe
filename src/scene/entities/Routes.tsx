import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  ShaderMaterial,
  Vector3,
} from 'three';
import {
  entityMaterialConfig,
  getRouteColorToken,
  routeConfig,
} from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from './coords';
import { computeGroundedY, computeMarkerDistanceFade } from './grounding';
import { subdivideRoutePoints } from './terrainDrape';
import type { HeightSampler, RouteView } from './types';

export interface RoutesProps {
  routes: readonly RouteView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  detailAmp?: number;
  visible?: boolean;
  width?: number;
  reducedMotion?: boolean;
}

const ROUTE_VERTEX = /* glsl */ `
  attribute float aDist;
  attribute float aSide;
  varying float vDist;
  varying float vSide;

  void main() {
    vDist = aDist;
    vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ROUTE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uDashLength;
  uniform float uGapLength;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform float uFade;
  uniform float uReducedMotion;

  varying float vDist;
  varying float vSide;

  void main() {
    float period = max(0.01, uDashLength + uGapLength);
    float anim = mix(uTime * uSpeed, 0.0, uReducedMotion);
    float phase = mod(vDist - anim, period);
    float dash = 1.0 - smoothstep(uDashLength - 0.12, uDashLength, phase);
    float leadEdge = smoothstep(uDashLength - 0.32, uDashLength - 0.04, phase) * dash;

    // Thin crisp core with soft feathered edges perpendicular to route centerline.
    float edgeFade = 1.0 - smoothstep(0.45, 1.0, abs(vSide));
    float baseTrack = 0.14 * edgeFade;
    float alpha = max(baseTrack, dash * edgeFade) * uOpacity * uFade;
    if (alpha < 0.02) discard;

    vec3 finalColor = mix(uColor, uColor * 1.32, leadEdge * 0.55);
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

function buildRouteRibbonGeometry(
  points: ReadonlyArray<[number, number]>,
  width: number,
  gridSize: number,
  sampleHeight?: HeightSampler,
  detailAmp: number = entityMaterialConfig.grounding.detailAmp,
): BufferGeometry | null {
  if (points.length < 2) return null;

  const drapedPts = subdivideRoutePoints(points, routeConfig.maxSegmentStepCells);
  const worldPts: Array<[number, number, number]> = drapedPts.map((pt) => {
    const baseHeight = sampleHeight ? sampleHeight(pt[0], pt[1]) : 0;
    const [wx, , wz] = cellToWorld(pt[0], pt[1], gridSize, 0);
    const wy = computeGroundedY(baseHeight, routeConfig.yOffset, detailAmp, 0);
    return [wx, wy, wz];
  });

  const halfW = width * 0.5;
  const vertexCount = worldPts.length * 2;
  const positions = new Float32Array(vertexCount * 3);
  const dists = new Float32Array(vertexCount);
  const sides = new Float32Array(vertexCount);
  const indices: number[] = [];

  let accumDist = 0;
  for (let i = 0; i < worldPts.length; i += 1) {
    const curr = worldPts[i];
    if (!curr) continue;
    const prev = worldPts[Math.max(0, i - 1)] ?? curr;
    const next = worldPts[Math.min(worldPts.length - 1, i + 1)] ?? curr;

    if (i > 0) {
      accumDist += Math.hypot(curr[0] - prev[0], curr[2] - prev[2]);
    }

    let tx = next[0] - prev[0];
    let tz = next[2] - prev[2];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;

    // Perpendicular in XZ plane, sampling terrain height at both edges to eliminate dune clipping.
    const nx = -tz;
    const nz = tx;
    const leftX = curr[0] + nx * halfW;
    const leftZ = curr[2] + nz * halfW;
    const rightX = curr[0] - nx * halfW;
    const rightZ = curr[2] - nz * halfW;
    const halfGrid = gridSize * 0.5;

    const leftY = sampleHeight
      ? computeGroundedY(
          sampleHeight(leftX + halfGrid, leftZ + halfGrid),
          routeConfig.yOffset,
          detailAmp,
          0,
        )
      : curr[1];
    const rightY = sampleHeight
      ? computeGroundedY(
          sampleHeight(rightX + halfGrid, rightZ + halfGrid),
          routeConfig.yOffset,
          detailAmp,
          0,
        )
      : curr[1];

    const leftIdx = i * 2;
    const rightIdx = i * 2 + 1;

    positions[leftIdx * 3] = leftX;
    positions[leftIdx * 3 + 1] = leftY;
    positions[leftIdx * 3 + 2] = leftZ;

    positions[rightIdx * 3] = rightX;
    positions[rightIdx * 3 + 1] = rightY;
    positions[rightIdx * 3 + 2] = rightZ;

    dists[leftIdx] = accumDist;
    dists[rightIdx] = accumDist;
    sides[leftIdx] = -1;
    sides[rightIdx] = 1;

    if (i < worldPts.length - 1) {
      const a = leftIdx;
      const b = rightIdx;
      const c = leftIdx + 2;
      const d = rightIdx + 2;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aDist', new BufferAttribute(dists, 1));
  geometry.setAttribute('aSide', new BufferAttribute(sides, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

interface RouteRibbonProps {
  route: RouteView;
  gridSize: number;
  width: number;
  sampleHeight?: HeightSampler;
  detailAmp: number;
  reducedMotion: boolean;
}

function RouteRibbon({
  route,
  gridSize,
  width,
  sampleHeight,
  detailAmp,
  reducedMotion,
}: RouteRibbonProps) {
  const { camera } = useThree();
  const matRef = useRef<ShaderMaterial | null>(null);
  const centerVec = useMemo(() => new Vector3(0, 0, 0), []);

  const geometry = useMemo(
    () => buildRouteRibbonGeometry(route.points, width, gridSize, sampleHeight, detailAmp),
    [detailAmp, gridSize, route.points, sampleHeight, width],
  );

  const colorHex = getSceneColor(getRouteColorToken(route.owner));

  const material = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: ROUTE_VERTEX,
      fragmentShader: ROUTE_FRAGMENT,
      uniforms: {
        uColor: { value: new Color(colorHex) },
        uTime: { value: 0 },
        uDashLength: { value: routeConfig.dashLength },
        uGapLength: { value: routeConfig.gapLength },
        uSpeed: { value: route.dimmed ? routeConfig.dimmedSpeed : routeConfig.speed },
        uOpacity: { value: route.dimmed ? routeConfig.dimmedOpacity : routeConfig.opacity },
        uFade: { value: 1 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    matRef.current = material;
    return () => {
      matRef.current = null;
    };
  }, [material]);

  useEffect(() => {
    const mat = matRef.current;
    if (!mat) return;
    const u = mat.uniforms;
    if (u.uColor) u.uColor.value = new Color(colorHex);
    if (u.uSpeed) u.uSpeed.value = route.dimmed ? routeConfig.dimmedSpeed : routeConfig.speed;
    if (u.uOpacity) {
      u.uOpacity.value = route.dimmed ? routeConfig.dimmedOpacity : routeConfig.opacity;
    }
    if (u.uReducedMotion) u.uReducedMotion.value = reducedMotion ? 1 : 0;
  }, [colorHex, reducedMotion, route.dimmed]);

  useEffect(() => {
    return () => {
      geometry?.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state) => {
    const mat = matRef.current;
    if (!mat) return;
    if (mat.uniforms.uTime) {
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
    if (mat.uniforms.uFade) {
      const dist = camera.position.distanceTo(centerVec);
      mat.uniforms.uFade.value = Math.max(0.18, computeMarkerDistanceFade(dist));
    }
  });

  if (!geometry) return null;

  return (
    <mesh
      geometry={geometry}
      material={material}
      renderOrder={2}
      name={`route-${route.id}`}
      ref={(m) => {
        matRef.current = m ? material : null;
      }}
    />
  );
}

/**
 * Thin, terrain-draped ribbon routes with animated dash flow colored by owner.
 */
export function Routes({
  routes,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  visible = true,
  width = routeConfig.width,
  reducedMotion = false,
}: RoutesProps) {
  if (!visible || routes.length === 0) return null;

  return (
    <group name="routes-layer">
      {routes.map((route) => (
        <RouteRibbon
          key={route.id}
          route={route}
          gridSize={gridSize}
          width={width}
          sampleHeight={sampleHeight}
          detailAmp={detailAmp}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
