import { describe, expect, it, vi } from 'vitest';
import {
  buildDirectorPaths,
  cameraDirectorConfig,
  cameraDirectorPathList,
  cameraDirectorPaths,
} from '../config/camera.paths.config';
import { cameraDirectorCopy } from '../config/copy/cameraDirector.en';
import { terrainConfig } from '../config/terrain.config';
import { cameraPathsConfig } from '../scene/camera/cameraPaths.config';
import {
  applyEase,
  catmullRomScalar,
  createDirectorDriverState,
  createMutablePose,
  DIRECTOR_PATH_IDS,
  EASE_NAMES,
  isEaseName,
  sampleDirectorPath,
  stepDirectorFrame,
  validateAllDirectorPaths,
  validateDirectorPath,
  type DirectorPath,
  type EaseName,
  type MutableFlyToRef,
} from '../scene/camera/director';

function makePath(overrides: Partial<DirectorPath> = {}): DirectorPath {
  return {
    id: 'overview',
    labelKey: 'cameraDirector.paths.overview.label',
    descriptionKey: 'cameraDirector.paths.overview.description',
    durationSec: 10,
    loop: false,
    keyframes: [
      { t: 0, position: [0, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
      { t: 1, position: [20, 30, 0], target: [10, 2, -4], fov: 60, ease: 'linear' },
    ],
    ...overrides,
  };
}

describe('easing functions', () => {
  it('recognizes all declared ease names and rejects unknown ones', () => {
    for (const ease of EASE_NAMES) {
      expect(isEaseName(ease)).toBe(true);
    }
    expect(isEaseName('bounceOut')).toBe(false);
    expect(isEaseName(42)).toBe(false);
  });

  it.each(EASE_NAMES)('%s satisfies boundary conditions, clamping, and monotonicity', (ease) => {
    expect(applyEase(ease, -0.5)).toBe(0);
    expect(applyEase(ease, 0)).toBe(0);
    expect(applyEase(ease, 1)).toBe(1);
    expect(applyEase(ease, 1.5)).toBe(1);

    let prev = -Infinity;
    for (let i = 0; i <= 100; i += 1) {
      const val = applyEase(ease, i / 100);
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(prev - 1e-12);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(1);
      prev = val;
    }
  });

  it('matches known analytic midpoints', () => {
    expect(applyEase('linear', 0.25)).toBeCloseTo(0.25, 10);
    expect(applyEase('easeIn', 0.5)).toBeCloseTo(0.25, 10);
    expect(applyEase('easeOut', 0.5)).toBeCloseTo(0.75, 10);
    expect(applyEase('easeInOut', 0.5)).toBeCloseTo(0.5, 10);
    expect(applyEase('easeInCubic', 0.5)).toBeCloseTo(0.125, 10);
    expect(applyEase('easeOutCubic', 0.5)).toBeCloseTo(0.875, 10);
    expect(applyEase('easeInOutCubic', 0.5)).toBeCloseTo(0.5, 10);
    expect(applyEase('easeInOutSine', 0.5)).toBeCloseTo(0.5, 10);
  });
});

describe('Catmull-Rom path engine', () => {
  it('returns exact endpoints for scalar Catmull-Rom evaluation', () => {
    expect(catmullRomScalar(-10, 2, 18, 42, 0)).toBe(2);
    expect(catmullRomScalar(-10, 2, 18, 42, 1)).toBe(18);
  });

  it('reduces to exact linear interpolation for a 2-keyframe linear path', () => {
    const path = makePath();
    for (const t of [0, 0.2, 0.5, 0.75, 1]) {
      const pose = sampleDirectorPath(path, t);
      expect(pose.position[0]).toBeCloseTo(20 * t, 10);
      expect(pose.position[1]).toBeCloseTo(10 + 20 * t, 10);
      expect(pose.position[2]).toBeCloseTo(20 - 20 * t, 10);
      expect(pose.target[0]).toBeCloseTo(10 * t, 10);
      expect(pose.target[1]).toBeCloseTo(2 * t, 10);
      expect(pose.target[2]).toBeCloseTo(-4 * t, 10);
      expect(pose.fov).toBeCloseTo(40 + 20 * t, 10);
    }
  });

  it('passes exactly through every interior keyframe and produces smooth curvature', () => {
    const path = makePath({
      keyframes: [
        { t: 0, position: [0, 10, 30], target: [0, 0, 0], fov: 35, ease: 'linear' },
        { t: 0.4, position: [25, 18, 10], target: [4, 2, -2], fov: 45, ease: 'linear' },
        { t: 0.7, position: [5, 24, -20], target: [-4, 1, -6], fov: 50, ease: 'linear' },
        { t: 1, position: [-25, 14, -10], target: [0, 0, 0], fov: 38, ease: 'linear' },
      ],
    });

    for (const kf of path.keyframes) {
      const pose = sampleDirectorPath(path, kf.t);
      expect(pose.position).toEqual([...kf.position]);
      expect(pose.target).toEqual([...kf.target]);
      expect(pose.fov).toBe(kf.fov);
    }

    // Midpoint between keyframe 1 and 2 must bend away from straight chord due to Catmull-Rom tangents.
    const mid = sampleDirectorPath(path, 0.55);
    const chordX = (25 + 5) * 0.5;
    expect(Math.abs(mid.position[0] - chordX)).toBeGreaterThan(0.5);
  });

  it('clamps progress outside [0, 1] and non-finite progress safely', () => {
    const path = makePath();
    expect(sampleDirectorPath(path, -2).position).toEqual([0, 10, 20]);
    expect(sampleDirectorPath(path, 3).position).toEqual([20, 30, 0]);
    expect(sampleDirectorPath(path, Number.NaN).position).toEqual([0, 10, 20]);
  });

  it('applies per-segment easing deterministically', () => {
    const slowIn = makePath({
      keyframes: [
        { t: 0, position: [0, 0, 0], target: [0, 0, 0], fov: 40, ease: 'easeInCubic' as EaseName },
        { t: 1, position: [100, 0, 0], target: [0, 0, 0], fov: 40, ease: 'linear' },
      ],
    });
    const fastOut = makePath({
      keyframes: [
        { t: 0, position: [0, 0, 0], target: [0, 0, 0], fov: 40, ease: 'easeOutCubic' as EaseName },
        { t: 1, position: [100, 0, 0], target: [0, 0, 0], fov: 40, ease: 'linear' },
      ],
    });

    const pIn = sampleDirectorPath(slowIn, 0.5);
    const pOut = sampleDirectorPath(fastOut, 0.5);
    expect(pIn.position[0]).toBeCloseTo(12.5, 10);
    expect(pOut.position[0]).toBeCloseTo(87.5, 10);
    expect(pIn.position[0]).toBeLessThan(pOut.position[0]);
  });

  it('clamps interpolated FOV overshoot to provided options', () => {
    const path = makePath({
      keyframes: [
        { t: 0, position: [0, 10, 20], target: [0, 0, 0], fov: 20, ease: 'linear' },
        { t: 0.3, position: [5, 10, 20], target: [0, 0, 0], fov: 72, ease: 'linear' },
        { t: 0.6, position: [10, 10, 20], target: [0, 0, 0], fov: 72, ease: 'linear' },
        { t: 1, position: [15, 10, 20], target: [0, 0, 0], fov: 20, ease: 'linear' },
      ],
    });

    const pose = sampleDirectorPath(path, 0.45, undefined, { minFov: 18, maxFov: 72 });
    expect(pose.fov).toBeLessThanOrEqual(72);
    expect(pose.fov).toBeGreaterThanOrEqual(18);
  });

  it('produces identical results across repeated calls and with reusable out pose', () => {
    const path = cameraDirectorPaths.storm_front;
    const out = createMutablePose();
    for (let i = 0; i <= 50; i += 1) {
      const t = i / 50;
      const a = sampleDirectorPath(path, t);
      const b = sampleDirectorPath(path, t, out);
      expect(b).toBe(out);
      expect(b.position).toEqual(a.position);
      expect(b.target).toEqual(a.target);
      expect(b.fov).toBe(a.fov);
    }
  });

  it('wraps tangents seamlessly on closed looping paths', () => {
    const loopPath = cameraDirectorPaths.overview;
    const eps = 1e-4;
    const beforeEnd = sampleDirectorPath(loopPath, 1 - eps);
    const afterStart = sampleDirectorPath(loopPath, eps);
    const atBoundary = sampleDirectorPath(loopPath, 0);

    // Incoming velocity at t=1 matches outgoing velocity at t=0.
    const vInX = (atBoundary.position[0] - beforeEnd.position[0]) / eps;
    const vOutX = (afterStart.position[0] - atBoundary.position[0]) / eps;
    const vInZ = (atBoundary.position[2] - beforeEnd.position[2]) / eps;
    const vOutZ = (afterStart.position[2] - atBoundary.position[2]) / eps;

    expect(vInX).toBeCloseTo(vOutX, 0);
    expect(vInZ).toBeCloseTo(vOutZ, 0);
  });
});

describe('keyframe ordering and path validation', () => {
  it('accepts a valid path', () => {
    expect(validateDirectorPath(makePath())).toEqual({ valid: true, errors: [] });
  });

  it('rejects paths with fewer than 2 keyframes', () => {
    const empty = makePath({ keyframes: [] });
    const single = makePath({
      keyframes: [{ t: 0, position: [0, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' }],
    });
    expect(validateDirectorPath(empty).valid).toBe(false);
    expect(validateDirectorPath(single).valid).toBe(false);
  });

  it('rejects duplicate or decreasing keyframe t values', () => {
    const duplicate = makePath({
      keyframes: [
        { t: 0, position: [0, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
        { t: 0.5, position: [5, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
        { t: 0.5, position: [10, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
        { t: 1, position: [15, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
      ],
    });
    const decreasing = makePath({
      keyframes: [
        { t: 0, position: [0, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
        { t: 0.7, position: [5, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
        { t: 0.3, position: [10, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
        { t: 1, position: [15, 10, 20], target: [0, 0, 0], fov: 40, ease: 'linear' },
      ],
    });

    expect(validateDirectorPath(duplicate).valid).toBe(false);
    expect(validateDirectorPath(decreasing).valid).toBe(false);
  });

  it('rejects out-of-range t, non-finite coordinates, bad duration, and invalid fov', () => {
    const bad = makePath({
      durationSec: 0,
      keyframes: [
        { t: -0.1, position: [Number.NaN, 10, 20], target: [0, 0, 0], fov: 200, ease: 'linear' },
        { t: 1.2, position: [20, 30, 0], target: [0, Number.POSITIVE_INFINITY, 0], fov: 0, ease: 'linear' },
      ],
    });
    const result = validateDirectorPath(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(5);
  });
});

describe('camera.paths.config.ts validation', () => {
  it('defines all six required named paths', () => {
    const required = [
      'overview',
      'storm_front',
      'worm_surge',
      'sensor_spoof',
      'ledger_tamper',
      'rescue_close',
    ] as const;

    expect(DIRECTOR_PATH_IDS).toEqual(required);
    expect(cameraDirectorPathList.map((entry) => entry.id)).toEqual(required);
    for (const id of required) {
      expect(cameraDirectorPaths[id]).toBeDefined();
      expect(cameraDirectorCopy.cameraDirector.paths[id].label.length).toBeGreaterThan(0);
      expect(cameraDirectorCopy.cameraDirector.paths[id].description.length).toBeGreaterThan(0);
    }
  });

  it('validates every configured path has >= 2 keyframes and strictly increasing t from 0 to 1', () => {
    const result = validateAllDirectorPaths(cameraDirectorPaths);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);

    for (const path of cameraDirectorPathList) {
      expect(path.keyframes.length).toBeGreaterThanOrEqual(2);
      expect(path.keyframes[0]?.t).toBe(0);
      expect(path.keyframes[path.keyframes.length - 1]?.t).toBe(1);

      for (let i = 1; i < path.keyframes.length; i += 1) {
        const prev = path.keyframes[i - 1];
        const curr = path.keyframes[i];
        expect(curr && prev && curr.t > prev.t).toBe(true);
      }
    }
  });

  it('keeps all keyframe poses inside CameraRig limits and configured FOV bounds', () => {
    const { limits } = cameraPathsConfig;

    for (const path of cameraDirectorPathList) {
      for (const kf of path.keyframes) {
        expect(Math.abs(kf.target[0])).toBeLessThanOrEqual(limits.panLimit);
        expect(Math.abs(kf.target[2])).toBeLessThanOrEqual(limits.panLimit);
        expect(kf.target[1]).toBeGreaterThanOrEqual(0);
        expect(kf.target[1]).toBeLessThanOrEqual(limits.panLimit * 0.5);

        const dx = kf.position[0] - kf.target[0];
        const dy = kf.position[1] - kf.target[1];
        const dz = kf.position[2] - kf.target[2];
        const dist = Math.hypot(dx, dy, dz);
        expect(dist).toBeGreaterThanOrEqual(limits.minDistance);
        expect(dist).toBeLessThanOrEqual(limits.maxDistance);

        const polar = Math.acos(Math.max(-1, Math.min(1, dy / dist)));
        expect(polar).toBeGreaterThanOrEqual(limits.minPolarAngleRad);
        expect(polar).toBeLessThanOrEqual(limits.maxPolarAngleRad);

        expect(kf.fov).toBeGreaterThanOrEqual(cameraDirectorConfig.minFov);
        expect(kf.fov).toBeLessThanOrEqual(cameraDirectorConfig.maxFov);
      }
    }
  });

  it('derives world coordinates strictly from terrainConfig dimensions', () => {
    const doubledTerrain = {
      ...terrainConfig,
      grid: {
        ...terrainConfig.grid,
        worldSize: terrainConfig.grid.worldSize * 2,
        heightScale: terrainConfig.grid.heightScale * 2,
      },
    };
    const basePaths = buildDirectorPaths(terrainConfig);
    const scaledPaths = buildDirectorPaths(doubledTerrain);

    for (const id of DIRECTOR_PATH_IDS) {
      const a = basePaths[id].keyframes;
      const b = scaledPaths[id].keyframes;
      expect(b.length).toBe(a.length);
      for (let i = 0; i < a.length; i += 1) {
        const ka = a[i];
        const kb = b[i];
        if (!ka || !kb) continue;
        expect(kb.position[0]).toBeCloseTo(ka.position[0] * 2, 10);
        expect(kb.position[1]).toBeCloseTo(ka.position[1] * 2, 10);
        expect(kb.position[2]).toBeCloseTo(ka.position[2] * 2, 10);
        expect(kb.target[0]).toBeCloseTo(ka.target[0] * 2, 10);
        expect(kb.target[1]).toBeCloseTo(ka.target[1] * 2, 10);
        expect(kb.target[2]).toBeCloseTo(ka.target[2] * 2, 10);
      }
    }
  });

  it('samples finite values across a dense sweep for every configured path', () => {
    for (const path of cameraDirectorPathList) {
      for (let i = 0; i <= 200; i += 1) {
        const pose = sampleDirectorPath(path, i / 200, undefined, {
          minFov: cameraDirectorConfig.minFov,
          maxFov: cameraDirectorConfig.maxFov,
        });
        for (const v of pose.position) expect(Number.isFinite(v)).toBe(true);
        for (const v of pose.target) expect(Number.isFinite(v)).toBe(true);
        expect(Number.isFinite(pose.fov)).toBe(true);
      }
    }
  });
});

describe('director frame driver (CameraRig flyToRef contract)', () => {
  it('pushes pose on initial frame, skips unchanged frames, and updates on progress change', () => {
    const state = createDirectorDriverState();
    const flyToRef: MutableFlyToRef = { current: null };
    const readFlyTo = (ref: MutableFlyToRef): MutableFlyToRef['current'] => ref.current;
    const updateProjectionMatrix = vi.fn();
    const camera = { fov: 38, updateProjectionMatrix };
    const path = cameraDirectorPaths.ledger_tamper;

    // First frame pushes start pose and updates FOV.
    expect(
      stepDirectorFrame({
        state,
        path,
        progress: 0,
        enabled: true,
        flyToRef,
        camera,
        fovEpsilon: cameraDirectorConfig.fovEpsilon,
      }),
    ).toBe(true);
    const first = path.keyframes[0];
    const initialRequest = readFlyTo(flyToRef);
    expect(first).toBeDefined();
    expect(initialRequest).not.toBeNull();
    if (first && initialRequest) {
      expect(initialRequest.position).toEqual([...first.position]);
      expect(initialRequest.target).toEqual([...first.target]);
      expect(camera.fov).toBe(first.fov);
    }
    expect(updateProjectionMatrix).toHaveBeenCalledTimes(1);

    // Simulate CameraRig consuming flyToRef; unchanged frame must not overwrite.
    flyToRef.current = null;
    expect(
      stepDirectorFrame({
        state,
        path,
        progress: 0,
        enabled: true,
        flyToRef,
        camera,
        fovEpsilon: cameraDirectorConfig.fovEpsilon,
      }),
    ).toBe(false);
    expect(readFlyTo(flyToRef)).toBeNull();

    // New progress pushes exact endpoint pose.
    expect(
      stepDirectorFrame({
        state,
        path,
        progress: 1,
        enabled: true,
        flyToRef,
        camera,
        fovEpsilon: cameraDirectorConfig.fovEpsilon,
      }),
    ).toBe(true);
    const last = path.keyframes[path.keyframes.length - 1];
    const updatedRequest = readFlyTo(flyToRef);
    expect(last).toBeDefined();
    expect(updatedRequest).not.toBeNull();
    if (last && updatedRequest) {
      expect(updatedRequest.position).toEqual([...last.position]);
      expect(camera.fov).toBe(last.fov);
    }

    // Disabled director leaves flyToRef and camera untouched.
    flyToRef.current = null;
    camera.fov = 55;
    expect(
      stepDirectorFrame({
        state,
        path,
        progress: 0.5,
        enabled: false,
        flyToRef,
        camera,
        fovEpsilon: cameraDirectorConfig.fovEpsilon,
      }),
    ).toBe(false);
    expect(readFlyTo(flyToRef)).toBeNull();
    expect(camera.fov).toBe(55);
  });
});
