import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  ShaderMaterial,
} from 'three';
import { getRouteColorToken, routeConfig } from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from './coords';
import type { HeightSampler, RouteView } from './types';

export interface RoutesProps {
  routes: readonly RouteView[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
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
  uniform float uReducedMotion;

  varying float vDist;
  varying float vSide;

  void main() {
    float period = max(0.01, uDashLength + uGapLength);
    float anim = mix(uTime * uSpeed, 0.0, uReducedMotion);
    float phase = mod(vDist - anim, period);
    float dash = 1.0 - smoothstep(uDashLength - 0.14, uDashLength, phase);
    float leadEdge = smoothstep(uDashLength - 0.35, uDashLength - 0.05, phase) * dash;

    // Soft feathered edges perpendicular to route centerline.
    float edgeFade = 1.0 - smoothstep(0.62, 1.0, abs(vSide));
    float baseTrack = 0.18 * edgeFade;
    float alpha = max(baseTrack, dash * edgeFade) * uOpacity;
    if (alpha < 0.02) discard;

    vec3 finalColor = mix(uColor, uColor * 1.45, leadEdge * 0.65);
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

function buildRouteRibbonGeometry(
  points: ReadonlyArray<[number, number]>,
  width: number,
  gridSize: number,
  sampleHeight?: HeightSampler,
): BufferGeometry | null {
  if (points.length < 2) return null;

  const worldPts: Array<[number, number, number]> = points.map((pt) =>
    cellToWorld(pt[0], pt[1], gridSize, routeConfig.yOffset, sampleHeight),
  );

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
      const dx = curr[0] - prev[0];
      const dz = curr[2] - prev[2];
      accumDist += Math.hypot(dx, dz);
    }

    let tx = next[0] - prev[0];
    let tz = next[2] - prev[2];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;

    // Perpendicular in XZ plane.
    const nx = -tz;
    const nz = tx;

    const leftIdx = i * 2;
    const rightIdx = i * 2 + 1;

    positions[leftIdx * 3] = curr[0] + nx * halfW;
    positions[leftIdx * 3 + 1] = curr[1];
    positions[leftIdx * 3 + 2] = curr[2] + nz * halfW;

    positions[rightIdx * 3] = curr[0] - nx * halfW;
    positions[rightIdx * 3 + 1] = curr[1];
    positions[rightIdx * 3 + 2] = curr[2] - nz * halfW;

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
  reducedMotion: boolean;
}

function RouteRibbon({ route, gridSize, width, sampleHeight, reducedMotion }: RouteRibbonProps) {
  const matRef = useRef<ShaderMaterial | null>(null);

  const geometry = useMemo(
    () => buildRouteRibbonGeometry(route.points, width, gridSize, sampleHeight),
    [gridSize, route.points, sampleHeight, width],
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
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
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
    if (!mat || !mat.uniforms.uTime) return;
    mat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  if (!geometry) return null;

  return <mesh geometry={geometry} material={material} name={`route-${route.id}`} ref={(m) => { matRef.current = m ? material : null; }} />;
}

/**
 * Thick ribbon routes with animated dash flow colored by owner
 * (spice for harvesters, water for carriers).
 */
export function Routes({
  routes,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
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
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
