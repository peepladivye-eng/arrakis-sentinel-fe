import { worldConfig } from '../../config/world.config';

export type Vec3Tuple = readonly [number, number, number];

export interface CameraKeyframe {
  /** Normalized progress in [0, 1] along the path. */
  readonly t: number;
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
  readonly fov?: number;
}

export type CameraPathId =
  | 'establishingOrbit'
  | 'riskReveal'
  | 'harvesterChase'
  | 'ledgerShock';

export interface CameraPathDefinition {
  readonly id: CameraPathId;
  readonly label: string;
  readonly durationSec: number;
  readonly loop: boolean;
  readonly keyframes: readonly CameraKeyframe[];
}

export interface OrbitControlLimits {
  readonly defaultPosition: Vec3Tuple;
  readonly defaultTarget: Vec3Tuple;
  readonly minDistance: number;
  readonly maxDistance: number;
  readonly minHeightAboveGround: number;
  readonly minPolarAngleRad: number;
  readonly maxPolarAngleRad: number;
  readonly near: number;
  readonly far: number;
  readonly enableDamping: boolean;
  readonly dampingFactor: number;
  readonly panLimit: number;
  readonly flightDurationSec: number;
  readonly shakeDurationSec: number;
  readonly shakeAmplitudeRatio: number;
}

/**
 * Data-only camera rig limits and demo mode camera paths (PLAN.md section 7).
 * No logic lives in this module.
 */
export const cameraPathsConfig: {
  readonly limits: OrbitControlLimits;
  readonly defaultPathId: CameraPathId;
  readonly paths: Readonly<Record<CameraPathId, CameraPathDefinition>>;
} = {
  limits: {
    defaultPosition: [0, 55, 70],
    defaultTarget: [0, 0, 0],
    minDistance: worldConfig.camera.minDistance,
    maxDistance: worldConfig.camera.maxDistance,
    minHeightAboveGround: worldConfig.camera.minHeightAboveGround,
    minPolarAngleRad: worldConfig.camera.minPolarAngleRad,
    maxPolarAngleRad: worldConfig.camera.maxPolarAngleRad,
    near: worldConfig.camera.near,
    far: worldConfig.camera.far,
    enableDamping: true,
    dampingFactor: 0.06,
    panLimit: worldConfig.camera.panLimit,
    flightDurationSec: 1.5,
    shakeDurationSec: 0.2,
    shakeAmplitudeRatio: 0.003,
  },
  defaultPathId: 'establishingOrbit',
  paths: {
    establishingOrbit: {
      id: 'establishingOrbit',
      label: 'Establishing Orbit',
      durationSec: 20,
      loop: true,
      keyframes: [
        { t: 0.0, position: [0, 30, 52], target: [0, 2.2, 0] },
        { t: 0.25, position: [48, 26, 20], target: [0, 2.2, 0] },
        { t: 0.5, position: [4, 24, -50], target: [0, 2.2, 0] },
        { t: 0.75, position: [-48, 27, -14], target: [0, 2.2, 0] },
        { t: 1.0, position: [0, 30, 52], target: [0, 2.2, 0] },
      ],
    },
    riskReveal: {
      id: 'riskReveal',
      label: 'Risk Reveal',
      durationSec: 8,
      loop: false,
      keyframes: [
        { t: 0.0, position: [-28, 24, 34], target: [6, 1.5, -4] },
        { t: 0.55, position: [-8, 12, 18], target: [10, 2.0, -6] },
        { t: 1.0, position: [2, 9.5, 13], target: [12, 2.2, -8] },
      ],
    },
    harvesterChase: {
      id: 'harvesterChase',
      label: 'Harvester Chase',
      durationSec: 10,
      loop: true,
      keyframes: [
        { t: 0.0, position: [-18, 12, 22], target: [-6, 1.8, 8] },
        { t: 0.35, position: [-10, 9.5, 12], target: [2, 1.8, -2] },
        { t: 0.7, position: [4, 11, 2], target: [14, 1.8, -10] },
        { t: 1.0, position: [-18, 12, 22], target: [-6, 1.8, 8] },
      ],
    },
    ledgerShock: {
      id: 'ledgerShock',
      label: 'Ledger Shock Pullback',
      durationSec: 6,
      loop: false,
      keyframes: [
        { t: 0.0, position: [6, 8.5, 8], target: [0, 2.2, 0] },
        { t: 0.45, position: [14, 16, 22], target: [0, 2.2, 0] },
        { t: 1.0, position: [22, 34, 48], target: [0, 2.0, 0] },
      ],
    },
  },
};

export const cameraPathList: readonly CameraPathDefinition[] = Object.values(
  cameraPathsConfig.paths,
);
