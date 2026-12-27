import {
  EASE_NAMES,
  type DirectorKeyframe,
  type DirectorPath,
  type DirectorPose,
  type DirectorSampleOptions,
  type EaseName,
  type PathValidationResult,
  type Vec3Tuple,
} from './types';

const DEFAULT_TENSION = 0.5;
const DEFAULT_MIN_FOV = 12;
const DEFAULT_MAX_FOV = 95;
const ENDPOINT_MATCH_EPS = 1e-4;

const EASE_SET: ReadonlySet<string> = new Set<string>(EASE_NAMES);

export function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function isEaseName(value: unknown): value is EaseName {
  return typeof value === 'string' && EASE_SET.has(value);
}

/**
 * Pure, deterministic easing curves defined on [0, 1].
 * Inputs outside [0, 1] are clamped. Every curve satisfies ease(0) === 0 and ease(1) === 1.
 */
export function applyEase(ease: EaseName, rawU: number): number {
  const u = clamp01(rawU);
  switch (ease) {
    case 'linear':
      return u;
    case 'easeIn':
      return u * u;
    case 'easeOut': {
      const inv = 1 - u;
      return 1 - inv * inv;
    }
    case 'easeInOut':
      return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) * 0.5;
    case 'easeInCubic':
      return u * u * u;
    case 'easeOutCubic': {
      const inv = 1 - u;
      return 1 - inv * inv * inv;
    }
    case 'easeInOutCubic':
      return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) * 0.5;
    case 'easeInOutSine':
      return 0.5 * (1 - Math.cos(Math.PI * u));
  }
}

/**
 * Uniform/tensioned Catmull-Rom spline evaluation in Hermite form.
 * Guarantees exact endpoints: returns `p1` at `s = 0` and `p2` at `s = 1`.
 */
export function catmullRomScalar(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  s: number,
  tension: number = DEFAULT_TENSION,
): number {
  if (s <= 0) return p1;
  if (s >= 1) return p2;

  const s2 = s * s;
  const s3 = s2 * s;
  const m1 = tension * (p2 - p0);
  const m2 = tension * (p3 - p1);

  return (
    (2 * s3 - 3 * s2 + 1) * p1 +
    (s3 - 2 * s2 + s) * m1 +
    (-2 * s3 + 3 * s2) * p2 +
    (s3 - s2) * m2
  );
}

function approxVec3Equal(a: Vec3Tuple, b: Vec3Tuple): boolean {
  return (
    Math.abs(a[0] - b[0]) <= ENDPOINT_MATCH_EPS &&
    Math.abs(a[1] - b[1]) <= ENDPOINT_MATCH_EPS &&
    Math.abs(a[2] - b[2]) <= ENDPOINT_MATCH_EPS
  );
}

function clampFov(fov: number, minFov: number, maxFov: number): number {
  if (!Number.isFinite(fov)) return minFov;
  if (fov < minFov) return minFov;
  if (fov > maxFov) return maxFov;
  return fov;
}

/** Allocate a zero-initialized mutable pose for zero-allocation `useFrame` sampling. */
export function createMutablePose(): DirectorPose {
  return {
    position: [0, 0, 0],
    target: [0, 0, 0],
    fov: 38,
  };
}

function writeExactKeyframe(kf: DirectorKeyframe, out: DirectorPose): DirectorPose {
  out.position[0] = kf.position[0];
  out.position[1] = kf.position[1];
  out.position[2] = kf.position[2];
  out.target[0] = kf.target[0];
  out.target[1] = kf.target[1];
  out.target[2] = kf.target[2];
  out.fov = kf.fov;
  return out;
}

function isFiniteVec3(vec: unknown): vec is Vec3Tuple {
  return (
    Array.isArray(vec) &&
    vec.length === 3 &&
    Number.isFinite(vec[0]) &&
    Number.isFinite(vec[1]) &&
    Number.isFinite(vec[2])
  );
}

/**
 * Pure validator for a single camera director path.
 * Enforces:
 * - at least 2 keyframes
 * - finite, strictly increasing `t` within [0, 1]
 * - finite position/target tuples
 * - finite FOV in (0, 180)
 * - positive finite durationSec
 * - recognized easing names
 */
export function validateDirectorPath(path: DirectorPath): PathValidationResult {
  const errors: string[] = [];

  if (!Number.isFinite(path.durationSec) || path.durationSec <= 0) {
    errors.push(`Path "${path.id}": durationSec must be a finite number > 0.`);
  }

  if (path.tension !== undefined && (!Number.isFinite(path.tension) || path.tension < 0)) {
    errors.push(`Path "${path.id}": tension must be a finite number >= 0.`);
  }

  const keyframes = path.keyframes;
  if (keyframes.length < 2) {
    errors.push(
      `Path "${path.id}": must define at least 2 keyframes (found ${keyframes.length}).`,
    );
    return { valid: false, errors };
  }

  let prevT = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < keyframes.length; i += 1) {
    const kf = keyframes[i];
    if (!kf) {
      errors.push(`Path "${path.id}": keyframe[${i}] is missing.`);
      continue;
    }

    if (!Number.isFinite(kf.t) || kf.t < 0 || kf.t > 1) {
      errors.push(`Path "${path.id}": keyframe[${i}].t (${kf.t}) must be finite and in [0, 1].`);
    } else if (i > 0 && kf.t <= prevT) {
      errors.push(
        `Path "${path.id}": keyframe[${i}].t (${kf.t}) must be strictly greater than keyframe[${i - 1}].t (${prevT}).`,
      );
    }
    prevT = kf.t;

    if (!isFiniteVec3(kf.position)) {
      errors.push(`Path "${path.id}": keyframe[${i}].position must be 3 finite numbers.`);
    }
    if (!isFiniteVec3(kf.target)) {
      errors.push(`Path "${path.id}": keyframe[${i}].target must be 3 finite numbers.`);
    }
    if (!Number.isFinite(kf.fov) || kf.fov <= 0 || kf.fov >= 180) {
      errors.push(`Path "${path.id}": keyframe[${i}].fov (${kf.fov}) must be in (0, 180).`);
    }
    if (!isEaseName(kf.ease)) {
      errors.push(`Path "${path.id}": keyframe[${i}].ease (${String(kf.ease)}) is unknown.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/** Validate a map of camera director paths and collect all errors. */
export function validateAllDirectorPaths(
  paths: Readonly<Record<string, DirectorPath>>,
): PathValidationResult {
  const errors: string[] = [];
  for (const path of Object.values(paths)) {
    const result = validateDirectorPath(path);
    if (!result.valid) {
      errors.push(...result.errors);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Find the active keyframe index `i` such that `keyframes[i].t <= progress <= keyframes[i+1].t`.
 * Returns `-1` when `keyframes.length < 2`.
 */
export function findSegmentIndex(
  keyframes: readonly DirectorKeyframe[],
  progress: number,
): number {
  const n = keyframes.length;
  if (n < 2) return -1;

  for (let i = 0; i < n - 1; i += 1) {
    const b = keyframes[i + 1];
    if (b && progress <= b.t) {
      return i;
    }
  }
  return n - 2;
}

/**
 * Sample a camera director path at normalized `progress` using Catmull-Rom spline
 * interpolation with per-segment easing.
 *
 * Pure and deterministic (no globals, no internal mutation). Pass `out` to avoid
 * allocating a new pose object inside `useFrame`.
 */
export function sampleDirectorPath(
  path: DirectorPath,
  progress: number,
  out: DirectorPose = createMutablePose(),
  options?: DirectorSampleOptions,
): DirectorPose {
  const keyframes = path.keyframes;
  const n = keyframes.length;
  if (n === 0) {
    throw new Error(`Cannot sample empty camera path "${path.id}".`);
  }

  const first = keyframes[0];
  const last = keyframes[n - 1];
  if (!first || !last) {
    throw new Error(`Camera path "${path.id}" has missing endpoint keyframes.`);
  }

  if (n === 1) {
    return writeExactKeyframe(first, out);
  }

  const p = Number.isFinite(progress) ? progress : 0;
  if (p <= first.t) {
    return writeExactKeyframe(first, out);
  }
  if (p >= last.t) {
    return writeExactKeyframe(last, out);
  }

  const segIndex = findSegmentIndex(keyframes, p);
  const k1 = keyframes[segIndex];
  const k2 = keyframes[segIndex + 1];
  if (!k1 || !k2) {
    return writeExactKeyframe(last, out);
  }

  const span = k2.t - k1.t;
  if (span <= 0) {
    return writeExactKeyframe(k1, out);
  }

  const rawU = (p - k1.t) / span;
  if (rawU <= 0) {
    return writeExactKeyframe(k1, out);
  }
  if (rawU >= 1) {
    return writeExactKeyframe(k2, out);
  }

  const easedS = applyEase(k1.ease, rawU);
  const tension = options?.tension ?? path.tension ?? DEFAULT_TENSION;
  const minFov = options?.minFov ?? DEFAULT_MIN_FOV;
  const maxFov = options?.maxFov ?? DEFAULT_MAX_FOV;

  // Seamless periodic neighbor wrapping when looping and endpoints match.
  const canWrap =
    path.loop &&
    n >= 3 &&
    approxVec3Equal(first.position, last.position) &&
    approxVec3Equal(first.target, last.target);

  const prevKf =
    segIndex > 0 ? keyframes[segIndex - 1] : canWrap ? keyframes[n - 2] : undefined;
  const nextKf =
    segIndex + 2 < n ? keyframes[segIndex + 2] : canWrap ? keyframes[1] : undefined;

  const p0x = prevKf ? prevKf.position[0] : 2 * k1.position[0] - k2.position[0];
  const p0y = prevKf ? prevKf.position[1] : 2 * k1.position[1] - k2.position[1];
  const p0z = prevKf ? prevKf.position[2] : 2 * k1.position[2] - k2.position[2];
  const p3x = nextKf ? nextKf.position[0] : 2 * k2.position[0] - k1.position[0];
  const p3y = nextKf ? nextKf.position[1] : 2 * k2.position[1] - k1.position[1];
  const p3z = nextKf ? nextKf.position[2] : 2 * k2.position[2] - k1.position[2];

  const t0x = prevKf ? prevKf.target[0] : 2 * k1.target[0] - k2.target[0];
  const t0y = prevKf ? prevKf.target[1] : 2 * k1.target[1] - k2.target[1];
  const t0z = prevKf ? prevKf.target[2] : 2 * k1.target[2] - k2.target[2];
  const t3x = nextKf ? nextKf.target[0] : 2 * k2.target[0] - k1.target[0];
  const t3y = nextKf ? nextKf.target[1] : 2 * k2.target[1] - k1.target[1];
  const t3z = nextKf ? nextKf.target[2] : 2 * k2.target[2] - k1.target[2];

  const f0 = prevKf ? prevKf.fov : 2 * k1.fov - k2.fov;
  const f3 = nextKf ? nextKf.fov : 2 * k2.fov - k1.fov;

  out.position[0] = catmullRomScalar(p0x, k1.position[0], k2.position[0], p3x, easedS, tension);
  out.position[1] = catmullRomScalar(p0y, k1.position[1], k2.position[1], p3y, easedS, tension);
  out.position[2] = catmullRomScalar(p0z, k1.position[2], k2.position[2], p3z, easedS, tension);

  out.target[0] = catmullRomScalar(t0x, k1.target[0], k2.target[0], t3x, easedS, tension);
  out.target[1] = catmullRomScalar(t0y, k1.target[1], k2.target[1], t3y, easedS, tension);
  out.target[2] = catmullRomScalar(t0z, k1.target[2], k2.target[2], t3z, easedS, tension);

  out.fov = clampFov(catmullRomScalar(f0, k1.fov, k2.fov, f3, easedS, tension), minFov, maxFov);
  return out;
}
