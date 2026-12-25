import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  PointsMaterial,
  RingGeometry,
  type Mesh,
  type MeshBasicMaterial,
  type Points,
} from 'three';
import { overlayConfig } from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { cellToWorld, DEFAULT_GRID_SIZE } from '../entities/coords';
import { createSeededRng } from '../entities/rng';
import type { HeightSampler, WormRippleEvent } from '../entities/types';

export interface WormRippleProps {
  events: readonly WormRippleEvent[];
  gridSize?: number;
  sampleHeight?: HeightSampler;
  visible?: boolean;
  loop?: boolean;
  reducedMotion?: boolean;
}

interface SingleRippleProps {
  event: WormRippleEvent;
  index: number;
  gridSize: number;
  sampleHeight?: HeightSampler;
  loop: boolean;
  reducedMotion: boolean;
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function SingleWormRipple({
  event,
  index,
  gridSize,
  sampleHeight,
  loop,
  reducedMotion,
}: SingleRippleProps) {
  const ringRefs = useRef<Array<Mesh | null>>([]);
  const ringMatRefs = useRef<Array<MeshBasicMaterial | null>>([]);
  const dustRef = useRef<Points | null>(null);
  const dustMatRef = useRef<PointsMaterial | null>(null);

  const duration = event.durationSec ?? overlayConfig.wormRipple.defaultDurationSec;
  const maxRadius = event.maxRadius ?? overlayConfig.wormRipple.defaultMaxRadius;
  const ringCount = overlayConfig.wormRipple.ringCount;

  const ringGeometry = useMemo(() => {
    const geom = new RingGeometry(0.84, 1.0, 48);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, []);

  const dustData = useMemo(() => {
    const count = overlayConfig.wormRipple.burstParticles;
    const rng = createSeededRng(hashId(event.id) ^ 0x9e3779b9);
    const velocities = new Float32Array(count * 3);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = rng() * Math.PI * 2;
      const speed = 0.8 + rng() * 2.2;
      velocities[i * 3] = Math.cos(angle) * speed;
      velocities[i * 3 + 1] = 1.4 + rng() * 2.6;
      velocities[i * 3 + 2] = Math.sin(angle) * speed;
    }
    const geom = new BufferGeometry();
    geom.setAttribute('position', new BufferAttribute(positions, 3));
    return { geom, velocities, count };
  }, [event.id]);

  useEffect(() => {
    return () => {
      ringGeometry.dispose();
      dustData.geom.dispose();
    };
  }, [dustData.geom, ringGeometry]);

  const [wx, wy, wz] = cellToWorld(
    event.cell[0],
    event.cell[1],
    gridSize,
    overlayConfig.wormRipple.yOffset,
    sampleHeight,
  );

  useFrame((state) => {
    const start = event.startedAtSec ?? 0;
    const elapsed = Math.max(0, state.clock.elapsedTime - start + index * 0.45);
    const rawProgress = loop ? (elapsed % duration) / duration : Math.min(1, elapsed / duration);
    const progress = reducedMotion ? 0.45 : rawProgress;

    for (let r = 0; r < ringCount; r += 1) {
      const mesh = ringRefs.current[r];
      const mat = ringMatRefs.current[r];
      if (!mesh || !mat) continue;

      const localProgress = loop
        ? (progress + r / ringCount) % 1
        : Math.max(0, Math.min(1, progress - r * 0.14));
      const scale = 0.5 + localProgress * maxRadius;
      mesh.scale.set(scale, 1, scale);
      mat.opacity = reducedMotion ? 0.45 * (1 - r * 0.25) : Math.max(0, (1 - localProgress) * 0.85);
    }

    const dust = dustRef.current;
    const dustMat = dustMatRef.current;
    if (dust && dustMat && !reducedMotion) {
      const attr = dustData.geom.getAttribute('position') as BufferAttribute;
      const arr = attr.array as Float32Array;
      const v = dustData.velocities;
      for (let i = 0; i < dustData.count; i += 1) {
        const vx = v[i * 3] ?? 0;
        const vy = v[i * 3 + 1] ?? 0;
        const vz = v[i * 3 + 2] ?? 0;
        arr[i * 3] = vx * progress * 1.9;
        arr[i * 3 + 1] = Math.max(0, vy * progress - 2.4 * progress * progress);
        arr[i * 3 + 2] = vz * progress * 1.9;
      }
      attr.needsUpdate = true;
      dustMat.opacity = Math.max(0, (1 - progress) * 0.72);
    }
  });

  const ringColor = getSceneColor('threat');
  const dustColor = getSceneColor('spice');

  return (
    <group position={[wx, wy, wz]} name={`worm-ripple-${event.id}`}>
      {Array.from({ length: ringCount }, (_, r) => (
        <mesh
          key={r}
          geometry={ringGeometry}
          ref={(m) => {
            ringRefs.current[r] = m;
          }}
        >
          <meshBasicMaterial
            ref={(m) => {
              ringMatRefs.current[r] = m;
            }}
            color={ringColor}
            transparent
            opacity={0.7}
            depthWrite={false}
            side={DoubleSide}
          />
        </mesh>
      ))}
      {!reducedMotion && (
        <points geometry={dustData.geom} ref={dustRef}>
          <pointsMaterial
            ref={dustMatRef}
            color={dustColor}
            size={0.34}
            transparent
            opacity={0.65}
            depthWrite={false}
          />
        </points>
      )}
    </group>
  );
}

/**
 * Expanding shockwave rings + deterministic dust burst for worm breach events.
 */
export function WormRipple({
  events,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  visible = true,
  loop = true,
  reducedMotion = false,
}: WormRippleProps) {
  if (!visible || events.length === 0) return null;

  return (
    <group name="worm-ripples-layer">
      {events.map((event, index) => (
        <SingleWormRipple
          key={event.id}
          event={event}
          index={index}
          gridSize={gridSize}
          sampleHeight={sampleHeight}
          loop={loop}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
