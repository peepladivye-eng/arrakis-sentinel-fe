import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { cameraDirectorConfig } from '../../config/camera.paths.config';
import {
  createDirectorDriverState,
  stepDirectorFrame,
  type DirectorCameraLike,
  type MutableFlyToRef,
} from '../../scene/camera/director';
import {
  advanceEventCameraState,
  resolveCameraDirective,
  type CameraDirectorState,
} from './cameraDirectorAdapter';

export interface ConnectedCameraDirectorProps {
  directorStateRef: { current: CameraDirectorState };
  flyToRef: MutableFlyToRef;
  reducedMotion?: boolean;
  onTickTour?: () => void;
}

const SAMPLE_OPTIONS = {
  minFov: cameraDirectorConfig.minFov,
  maxFov: cameraDirectorConfig.maxFov,
} as const;

/**
 * Ref-driven R3F camera director bridge.
 * Priority: active tour step > selected alert/timeline event > free camera.
 * Calls `stepDirectorFrame` directly inside `useFrame` with zero React re-renders (F9).
 */
export function ConnectedCameraDirector({
  directorStateRef,
  flyToRef,
  reducedMotion = false,
  onTickTour,
}: ConnectedCameraDirectorProps) {
  const { camera } = useThree();
  const driverStateRef = useRef(createDirectorDriverState());
  const onTickTourRef = useRef(onTickTour);
  const reducedMotionRef = useRef(reducedMotion);

  useEffect(() => {
    onTickTourRef.current = onTickTour;
  }, [onTickTour]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(Math.max(0, rawDelta), 0.1);
    onTickTourRef.current?.();

    const state = directorStateRef.current;
    if (!state.tourActive && state.eventActive) {
      advanceEventCameraState(state, reducedMotionRef.current ? state.eventDurationSec : delta);
    }

    const directive = resolveCameraDirective(state);
    const cameraLike: DirectorCameraLike = camera instanceof PerspectiveCamera ? camera : {};

    stepDirectorFrame({
      state: driverStateRef.current,
      path: directive.path,
      progress: directive.progress,
      enabled: directive.enabled,
      flyToRef,
      camera: cameraLike,
      fovEpsilon: cameraDirectorConfig.fovEpsilon,
      sampleOptions: SAMPLE_OPTIONS,
    });
  });

  return null;
}
