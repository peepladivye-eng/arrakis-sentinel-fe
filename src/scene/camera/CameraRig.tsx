import { useEffect, useRef, type ComponentRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import {
  cameraPathsConfig,
  type CameraKeyframe,
  type CameraPathId,
  type Vec3Tuple,
} from './cameraPaths.config';

export interface CameraRigProps {
  /** Active demo path id when `demoMode` is true. */
  activePathId?: CameraPathId;
  /** Runs the selected keyframe path smoothly inside `useFrame`. */
  demoMode?: boolean;
  /** Optional ref updated externally to trigger a brief camera shake (seconds remaining). */
  shakeRef?: { current: number };
  /** Optional ref updated externally to fly camera toward a world-space target. */
  flyToRef?: { current: { position: Vec3Tuple; target: Vec3Tuple } | null };
  /** Disables camera shake and animated flights when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
  /** Optional world-XZ terrain height lookup used to enforce `limits.minHeightAboveGround`. */
  sampleWorldHeight?: (worldX: number, worldZ: number) => number;
  /** Called once when the user manually orbits/zooms/pans. */
  onUserInteract?: () => void;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function sampleKeyframes(
  keyframes: readonly CameraKeyframe[],
  progress: number,
  outPos: Vector3,
  outTarget: Vector3,
): void {
  const first = keyframes[0];
  if (!first) return;
  const last = keyframes[keyframes.length - 1] ?? first;
  const clamped = Math.max(0, Math.min(1, progress));

  if (clamped <= first.t || keyframes.length === 1) {
    outPos.set(first.position[0], first.position[1], first.position[2]);
    outTarget.set(first.target[0], first.target[1], first.target[2]);
    return;
  }

  for (let i = 0; i < keyframes.length - 1; i += 1) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (!a || !b) continue;
    if (clamped >= a.t && clamped <= b.t) {
      const span = b.t - a.t || 1;
      const localT = easeInOutCubic((clamped - a.t) / span);
      outPos.set(
        a.position[0] + (b.position[0] - a.position[0]) * localT,
        a.position[1] + (b.position[1] - a.position[1]) * localT,
        a.position[2] + (b.position[2] - a.position[2]) * localT,
      );
      outTarget.set(
        a.target[0] + (b.target[0] - a.target[0]) * localT,
        a.target[1] + (b.target[1] - a.target[1]) * localT,
        a.target[2] + (b.target[2] - a.target[2]) * localT,
      );
      return;
    }
  }

  outPos.set(last.position[0], last.position[1], last.position[2]);
  outTarget.set(last.target[0], last.target[1], last.target[2]);
}

function clampPanTarget(target: Vector3, limit: number): void {
  target.x = Math.max(-limit, Math.min(limit, target.x));
  target.z = Math.max(-limit, Math.min(limit, target.z));
  target.y = Math.max(0, Math.min(limit * 0.5, target.y));
}

/**
 * Limited OrbitControls + data-driven demo camera paths.
 * All per-frame updates run through refs inside `useFrame` (AGENTS.md F9).
 */
export function CameraRig({
  activePathId = cameraPathsConfig.defaultPathId,
  demoMode = false,
  shakeRef,
  flyToRef,
  reducedMotion = false,
  sampleWorldHeight,
  onUserInteract,
}: CameraRigProps) {
  const { limits } = cameraPathsConfig;
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const projectionAppliedRef = useRef<boolean>(false);
  const pathTimeRef = useRef<number>(0);
  const desiredPosRef = useRef<Vector3>(new Vector3(...limits.defaultPosition));
  const desiredTargetRef = useRef<Vector3>(new Vector3(...limits.defaultTarget));
  const flightStartPosRef = useRef<Vector3>(new Vector3());
  const flightStartTargetRef = useRef<Vector3>(new Vector3());
  const flightGoalPosRef = useRef<Vector3>(new Vector3());
  const flightGoalTargetRef = useRef<Vector3>(new Vector3());
  const flightProgressRef = useRef<number>(1);
  const shakeClockRef = useRef<number>(0);

  useEffect(() => {
    pathTimeRef.current = 0;
  }, [activePathId, demoMode]);

  useEffect(() => {
    projectionAppliedRef.current = false;
  }, [limits.near, limits.far]);

  useFrame((state, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const camera = state.camera;
    const delta = Math.min(rawDelta, 0.1);

    if (!projectionAppliedRef.current && camera instanceof PerspectiveCamera) {
      camera.near = limits.near;
      camera.far = limits.far;
      camera.updateProjectionMatrix();
      projectionAppliedRef.current = true;
    }

    // One-shot flight command via ref
    const flyRequest = flyToRef?.current;
    if (flyRequest) {
      flyToRef.current = null;
      if (reducedMotion) {
        camera.position.set(...flyRequest.position);
        controls.target.set(...flyRequest.target);
        controls.update();
      } else {
        flightStartPosRef.current.copy(camera.position);
        flightStartTargetRef.current.copy(controls.target);
        flightGoalPosRef.current.set(...flyRequest.position);
        flightGoalTargetRef.current.set(...flyRequest.target);
        flightProgressRef.current = 0;
      }
    }

    if (flightProgressRef.current < 1) {
      flightProgressRef.current = Math.min(
        1,
        flightProgressRef.current + delta / limits.flightDurationSec,
      );
      const eased = easeInOutCubic(flightProgressRef.current);
      camera.position.lerpVectors(flightStartPosRef.current, flightGoalPosRef.current, eased);
      controls.target.lerpVectors(
        flightStartTargetRef.current,
        flightGoalTargetRef.current,
        eased,
      );
      controls.update();
    } else if (demoMode && !reducedMotion) {
      const path = cameraPathsConfig.paths[activePathId];
      pathTimeRef.current += delta;
      const rawProgress = path.durationSec > 0 ? pathTimeRef.current / path.durationSec : 1;
      const progress = path.loop ? rawProgress % 1 : Math.min(1, rawProgress);

      sampleKeyframes(path.keyframes, progress, desiredPosRef.current, desiredTargetRef.current);
      camera.position.copy(desiredPosRef.current);
      controls.target.copy(desiredTargetRef.current);
      controls.update();
    }

    // Clamp manual pan within the desert arena
    clampPanTarget(controls.target, limits.panLimit);

    // Keep camera above ground using world.config limit
    const groundY = sampleWorldHeight
      ? sampleWorldHeight(camera.position.x, camera.position.z)
      : 0;
    const minY = groundY + limits.minHeightAboveGround;
    if (camera.position.y < minY) {
      camera.position.y = minY;
    }

    // Optional deterministic brief camera shake (disabled under reduced motion)
    if (shakeRef && shakeRef.current > 0) {
      if (reducedMotion) {
        shakeRef.current = 0;
      } else {
        shakeRef.current = Math.max(0, shakeRef.current - delta);
        shakeClockRef.current += delta * 60;
        const decay = shakeRef.current / limits.shakeDurationSec;
        const amp = camera.position.length() * limits.shakeAmplitudeRatio * decay;
        camera.position.x += Math.sin(shakeClockRef.current * 1.9) * amp;
        camera.position.y += Math.cos(shakeClockRef.current * 2.7) * amp;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[...limits.defaultTarget]}
      minDistance={limits.minDistance}
      maxDistance={limits.maxDistance}
      minPolarAngle={limits.minPolarAngleRad}
      maxPolarAngle={limits.maxPolarAngleRad}
      enableDamping={limits.enableDamping}
      dampingFactor={limits.dampingFactor}
      onStart={onUserInteract}
    />
  );
}
