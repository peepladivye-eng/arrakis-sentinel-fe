export type Vec3Tuple = readonly [number, number, number];
export type MutableVec3Tuple = [number, number, number];

export const DIRECTOR_PATH_IDS = [
  'overview',
  'storm_front',
  'worm_surge',
  'sensor_spoof',
  'ledger_tamper',
  'rescue_close',
] as const;

export type DirectorPathId = (typeof DIRECTOR_PATH_IDS)[number];

export const EASE_NAMES = [
  'linear',
  'easeIn',
  'easeOut',
  'easeInOut',
  'easeInCubic',
  'easeOutCubic',
  'easeInOutCubic',
  'easeInOutSine',
] as const;

export type EaseName = (typeof EASE_NAMES)[number];

/**
 * Single camera director keyframe.
 * `ease` controls the interpolation curve on the segment leaving this keyframe
 * toward the next keyframe (`[k[i].t, k[i+1].t]`).
 */
export interface DirectorKeyframe {
  /** Normalized progress along the path in [0, 1]. Strictly increasing across keyframes. */
  readonly t: number;
  /** World-space camera position derived from terrain dimensions. */
  readonly position: Vec3Tuple;
  /** World-space look-at target derived from terrain dimensions. */
  readonly target: Vec3Tuple;
  /** Vertical field of view in degrees, strictly in (0, 180). */
  readonly fov: number;
  /** Easing curve applied to the segment starting at this keyframe. */
  readonly ease: EaseName;
}

export interface DirectorPath {
  readonly id: DirectorPathId;
  /** Copy key for the display label (resolved from src/config/copy). */
  readonly labelKey: string;
  /** Copy key for the short path description (resolved from src/config/copy). */
  readonly descriptionKey: string;
  /** Nominal playback duration in seconds. */
  readonly durationSec: number;
  /** Whether playback wraps seamlessly from progress 1 back to 0. */
  readonly loop: boolean;
  /** Optional Catmull-Rom tension scalar (defaults to 0.5 for uniform Catmull-Rom). */
  readonly tension?: number;
  /** Strictly time-ordered keyframes covering [0, 1]. Must have length >= 2. */
  readonly keyframes: readonly DirectorKeyframe[];
}

export interface DirectorPose {
  position: MutableVec3Tuple;
  target: MutableVec3Tuple;
  fov: number;
}

export interface DirectorSampleOptions {
  /** Catmull-Rom tension scalar. Defaults to `path.tension ?? 0.5`. */
  readonly tension?: number;
  /** Minimum allowed FOV in degrees after spline interpolation. */
  readonly minFov?: number;
  /** Maximum allowed FOV in degrees after spline interpolation. */
  readonly maxFov?: number;
}

export interface PathValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

/** Matches `CameraRigProps['flyToRef']` from `src/scene/camera/CameraRig.tsx`. */
export interface RigFlyToRequest {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface MutableFlyToRef {
  current: RigFlyToRequest | null;
}
