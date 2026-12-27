import { createMutablePose, sampleDirectorPath } from './pathEngine';
import type {
  DirectorPath,
  DirectorPose,
  DirectorSampleOptions,
  MutableFlyToRef,
  MutableVec3Tuple,
  RigFlyToRequest,
} from './types';

export interface DirectorCameraLike {
  fov?: number;
  updateProjectionMatrix?: () => void;
}

export interface DirectorDriverState {
  lastPathId: string | null;
  lastProgress: number;
  wasEnabled: boolean;
  readonly poseScratch: DirectorPose;
  readonly positionTuple: MutableVec3Tuple;
  readonly targetTuple: MutableVec3Tuple;
  readonly flyRequest: RigFlyToRequest;
}

export function createDirectorDriverState(): DirectorDriverState {
  const positionTuple: MutableVec3Tuple = [0, 0, 0];
  const targetTuple: MutableVec3Tuple = [0, 0, 0];
  return {
    lastPathId: null,
    lastProgress: Number.NaN,
    wasEnabled: false,
    poseScratch: createMutablePose(),
    positionTuple,
    targetTuple,
    flyRequest: {
      position: positionTuple,
      target: targetTuple,
    },
  };
}

export interface StepDirectorFrameInput {
  readonly state: DirectorDriverState;
  readonly path: DirectorPath;
  readonly progress: number;
  readonly enabled: boolean;
  readonly flyToRef: MutableFlyToRef;
  readonly camera: DirectorCameraLike;
  readonly fovEpsilon: number;
  readonly sampleOptions?: DirectorSampleOptions;
  readonly sampledPoseRef?: { current: DirectorPose };
}

/**
 * Pure per-frame step driving a `CameraRig` via its `flyToRef` API and syncing
 * perspective camera FOV without allocating on the heap or triggering React renders.
 *
 * Returns `true` when a new pose was pushed to `flyToRef`.
 */
export function stepDirectorFrame({
  state,
  path,
  progress,
  enabled,
  flyToRef,
  camera,
  fovEpsilon,
  sampleOptions,
  sampledPoseRef,
}: StepDirectorFrameInput): boolean {
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;

  if (!enabled) {
    state.wasEnabled = false;
    return false;
  }

  const changed =
    !state.wasEnabled ||
    state.lastPathId !== path.id ||
    Math.abs(state.lastProgress - clamped) > 1e-6;

  if (!changed) {
    return false;
  }

  const pose = sampleDirectorPath(path, clamped, state.poseScratch, sampleOptions);

  state.positionTuple[0] = pose.position[0];
  state.positionTuple[1] = pose.position[1];
  state.positionTuple[2] = pose.position[2];

  state.targetTuple[0] = pose.target[0];
  state.targetTuple[1] = pose.target[1];
  state.targetTuple[2] = pose.target[2];

  flyToRef.current = state.flyRequest;

  if (sampledPoseRef) {
    const out = sampledPoseRef.current;
    out.position[0] = pose.position[0];
    out.position[1] = pose.position[1];
    out.position[2] = pose.position[2];
    out.target[0] = pose.target[0];
    out.target[1] = pose.target[1];
    out.target[2] = pose.target[2];
    out.fov = pose.fov;
  }

  if (
    typeof camera.fov === 'number' &&
    typeof camera.updateProjectionMatrix === 'function' &&
    Math.abs(camera.fov - pose.fov) > fovEpsilon
  ) {
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
  }

  state.lastPathId = path.id;
  state.lastProgress = clamped;
  state.wasEnabled = true;
  return true;
}
