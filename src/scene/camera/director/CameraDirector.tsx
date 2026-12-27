import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { cameraDirectorConfig } from '../../../config/camera.paths.config';
import { CameraRig } from '../CameraRig';
import {
  createDirectorDriverState,
  stepDirectorFrame,
  type DirectorCameraLike,
} from './driver';
import type { DirectorPath, DirectorPose, MutableFlyToRef } from './types';

export interface CameraDirectorProps {
  /** Data-driven camera path definition. */
  readonly path: DirectorPath;
  /** Normalized progress along `path` in [0, 1]. */
  readonly progress: number;
  /**
   * Optional high-frequency ref overriding `progress` inside `useFrame`
   * so continuous playback runs with zero React re-renders (AGENTS.md F9).
   */
  readonly progressRef?: { current: number };
  /**
   * Optional `flyToRef` connected to an externally mounted `<CameraRig>`.
   * When omitted, `<CameraDirector>` mounts and drives its own `<CameraRig>`.
   */
  readonly flyToRef?: MutableFlyToRef;
  /** Optional shake ref forwarded to the internal `<CameraRig>` when `flyToRef` is omitted. */
  readonly shakeRef?: { current: number };
  /** When `false`, stops driving the rig so manual orbit remains unconstrained. Defaults to `true`. */
  readonly enabled?: boolean;
  /** Passed to the internal `<CameraRig>` when `enabled` is `false`. */
  readonly reducedMotion?: boolean;
  /** Fired once when the user manually orbits/zooms/pans the internal `<CameraRig>`. */
  readonly onUserInteract?: () => void;
  /** Optional mutable pose ref updated in-place whenever a new pose is applied. */
  readonly sampledPoseRef?: { current: DirectorPose };
}

interface DirectorDriverProps {
  readonly path: DirectorPath;
  readonly progress: number;
  readonly progressRef?: { current: number };
  readonly flyToRef: MutableFlyToRef;
  readonly enabled: boolean;
  readonly sampledPoseRef?: { current: DirectorPose };
}

function DirectorDriver({
  path,
  progress,
  progressRef,
  flyToRef,
  enabled,
  sampledPoseRef,
}: DirectorDriverProps) {
  const pathRef = useRef<DirectorPath>(path);
  const progressValueRef = useRef<number>(progress);
  const enabledRef = useRef<boolean>(enabled);
  const driverStateRef = useRef(createDirectorDriverState());

  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  useEffect(() => {
    progressValueRef.current = progress;
  }, [progress]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const sampleOptions = useMemo(
    () => ({
      minFov: cameraDirectorConfig.minFov,
      maxFov: cameraDirectorConfig.maxFov,
    }),
    [],
  );

  useFrame((state) => {
    const activeProgress = progressRef ? progressRef.current : progressValueRef.current;
    const cameraLike: DirectorCameraLike =
      state.camera instanceof PerspectiveCamera ? state.camera : {};

    stepDirectorFrame({
      state: driverStateRef.current,
      path: pathRef.current,
      progress: activeProgress,
      enabled: enabledRef.current,
      flyToRef,
      camera: cameraLike,
      fovEpsilon: cameraDirectorConfig.fovEpsilon,
      sampleOptions,
      sampledPoseRef,
    });
  });

  return null;
}

/**
 * Presentational R3F camera director built on top of `<CameraRig>`'s `flyToRef` API
 * without modifying `CameraRig.tsx`.
 *
 * All per-frame sampling and rig updates run strictly inside `useFrame` via refs
 * (AGENTS.md F9), with zero store or `Snapshot` imports (AGENTS.md S2).
 *
 * Note: `<CameraRig>` snaps immediately to `flyToRef` when `reducedMotion` is `true`,
 * and runs a damped flight when `false`. While `enabled`, an internally mounted
 * `<CameraRig>` receives `reducedMotion={true}` so scrubbing hits exact keyframes.
 */
export function CameraDirector({
  path,
  progress,
  progressRef,
  flyToRef,
  shakeRef,
  enabled = true,
  reducedMotion = false,
  onUserInteract,
  sampledPoseRef,
}: CameraDirectorProps) {
  const internalFlyToRef = useRef<MutableFlyToRef['current']>(null);
  const activeFlyToRef = flyToRef ?? internalFlyToRef;

  if (flyToRef) {
    return (
      <DirectorDriver
        path={path}
        progress={progress}
        progressRef={progressRef}
        flyToRef={activeFlyToRef}
        enabled={enabled}
        sampledPoseRef={sampledPoseRef}
      />
    );
  }

  return (
    <>
      {/* Mount DirectorDriver before CameraRig so flyToRef is consumed on the same frame. */}
      <DirectorDriver
        path={path}
        progress={progress}
        progressRef={progressRef}
        flyToRef={activeFlyToRef}
        enabled={enabled}
        sampledPoseRef={sampledPoseRef}
      />
      <CameraRig
        demoMode={false}
        flyToRef={activeFlyToRef}
        shakeRef={shakeRef}
        reducedMotion={enabled ? true : reducedMotion}
        onUserInteract={onUserInteract}
      />
    </>
  );
}
