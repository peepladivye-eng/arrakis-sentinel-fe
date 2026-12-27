import {
  DIRECTOR_PATH_IDS,
  type DirectorPath,
  type DirectorPathId,
  type Vec3Tuple,
} from '../scene/camera/director/types';
import { terrainConfig, type TerrainConfig } from './terrain.config';

export interface CameraDirectorSettings {
  readonly defaultPathId: DirectorPathId;
  readonly defaultFov: number;
  readonly minFov: number;
  readonly maxFov: number;
  readonly defaultTension: number;
  readonly scrubberStep: number;
  readonly defaultPlaybackSpeed: number;
  readonly fovEpsilon: number;
  readonly pathPreviewSamples: number;
  readonly readoutThrottleMs: number;
  readonly labSeed: number;
}

/**
 * Tunable Camera Director settings (no literals in component code).
 */
export const cameraDirectorConfig: CameraDirectorSettings = {
  defaultPathId: 'overview',
  defaultFov: 38,
  minFov: 18,
  maxFov: 72,
  defaultTension: 0.5,
  scrubberStep: 0.002,
  defaultPlaybackSpeed: 1,
  fovEpsilon: 0.01,
  pathPreviewSamples: 96,
  readoutThrottleMs: 80,
  labSeed: 2027,
};

/**
 * Converts normalized terrain coordinates into world units from `terrainConfig`:
 * - `nx`, `nz` scale by half `terrain.grid.worldSize` (so [-1, 1] spans the terrain plane)
 * - `ny` scales by `terrain.grid.heightScale` (matching terrain elevation units)
 */
function terrainPoint(
  terrain: TerrainConfig,
  nx: number,
  ny: number,
  nz: number,
): Vec3Tuple {
  const halfWorld = terrain.grid.worldSize * 0.5;
  const heightScale = terrain.grid.heightScale;
  return [nx * halfWorld, ny * heightScale, nz * halfWorld];
}

/**
 * Pure builder producing all 6 named camera director paths scaled strictly from
 * the supplied `TerrainConfig` world units.
 */
export function buildDirectorPaths(
  terrain: TerrainConfig,
  tension: number = cameraDirectorConfig.defaultTension,
): Readonly<Record<DirectorPathId, DirectorPath>> {
  const p = (nx: number, ny: number, nz: number): Vec3Tuple =>
    terrainPoint(terrain, nx, ny, nz);

  return {
    overview: {
      id: 'overview',
      labelKey: 'cameraDirector.paths.overview.label',
      descriptionKey: 'cameraDirector.paths.overview.description',
      durationSec: 24,
      loop: true,
      tension,
      keyframes: [
        { t: 0.0, position: p(0.0, 4.4, 1.55), target: p(0.0, 0.35, 0.0), fov: 40, ease: 'easeInOutSine' },
        { t: 0.25, position: p(1.45, 3.9, 0.55), target: p(0.05, 0.35, 0.0), fov: 38, ease: 'easeInOutSine' },
        { t: 0.5, position: p(0.15, 3.7, -1.5), target: p(0.0, 0.35, -0.05), fov: 39, ease: 'easeInOutSine' },
        { t: 0.75, position: p(-1.45, 4.1, -0.4), target: p(-0.05, 0.35, 0.0), fov: 40, ease: 'easeInOutSine' },
        { t: 1.0, position: p(0.0, 4.4, 1.55), target: p(0.0, 0.35, 0.0), fov: 40, ease: 'linear' },
      ],
    },
    storm_front: {
      id: 'storm_front',
      labelKey: 'cameraDirector.paths.storm_front.label',
      descriptionKey: 'cameraDirector.paths.storm_front.description',
      durationSec: 10,
      loop: false,
      tension,
      keyframes: [
        { t: 0.0, position: p(-1.25, 3.2, -1.05), target: p(-0.35, 0.45, -0.25), fov: 46, ease: 'easeInOutCubic' },
        { t: 0.35, position: p(-0.75, 2.35, 0.25), target: p(-0.15, 0.4, -0.15), fov: 44, ease: 'easeOutCubic' },
        { t: 0.72, position: p(0.25, 2.0, 0.85), target: p(0.15, 0.35, -0.15), fov: 42, ease: 'easeInOutSine' },
        { t: 1.0, position: p(0.95, 2.8, 1.0), target: p(0.2, 0.35, 0.0), fov: 40, ease: 'linear' },
      ],
    },
    worm_surge: {
      id: 'worm_surge',
      labelKey: 'cameraDirector.paths.worm_surge.label',
      descriptionKey: 'cameraDirector.paths.worm_surge.description',
      durationSec: 9,
      loop: false,
      tension,
      keyframes: [
        { t: 0.0, position: p(-1.1, 3.4, 0.55), target: p(-0.4, 0.35, -0.35), fov: 42, ease: 'easeInCubic' },
        { t: 0.4, position: p(-0.62, 1.85, 0.12), target: p(-0.44, 0.3, -0.38), fov: 36, ease: 'easeOutCubic' },
        { t: 0.75, position: p(-0.18, 1.45, -0.02), target: p(-0.44, 0.28, -0.38), fov: 33, ease: 'easeInOutSine' },
        { t: 1.0, position: p(0.15, 2.55, 0.35), target: p(-0.38, 0.35, -0.32), fov: 39, ease: 'linear' },
      ],
    },
    sensor_spoof: {
      id: 'sensor_spoof',
      labelKey: 'cameraDirector.paths.sensor_spoof.label',
      descriptionKey: 'cameraDirector.paths.sensor_spoof.description',
      durationSec: 8.5,
      loop: false,
      tension,
      keyframes: [
        { t: 0.0, position: p(0.1, 3.3, 1.15), target: p(0.35, 0.32, 0.15), fov: 40, ease: 'easeInOut' },
        { t: 0.38, position: p(0.85, 2.1, 0.72), target: p(0.38, 0.32, 0.18), fov: 35, ease: 'easeOut' },
        { t: 0.72, position: p(1.05, 1.9, -0.25), target: p(0.32, 0.3, 0.1), fov: 34, ease: 'easeInOutCubic' },
        { t: 1.0, position: p(0.55, 3.05, -0.95), target: p(0.15, 0.35, 0.05), fov: 41, ease: 'linear' },
      ],
    },
    ledger_tamper: {
      id: 'ledger_tamper',
      labelKey: 'cameraDirector.paths.ledger_tamper.label',
      descriptionKey: 'cameraDirector.paths.ledger_tamper.description',
      durationSec: 7,
      loop: false,
      tension,
      keyframes: [
        { t: 0.0, position: p(0.22, 1.55, 0.34), target: p(0.0, 0.35, 0.0), fov: 32, ease: 'easeOutCubic' },
        { t: 0.42, position: p(0.52, 2.5, 0.78), target: p(0.0, 0.35, 0.0), fov: 39, ease: 'easeInOutCubic' },
        { t: 1.0, position: p(0.75, 4.9, 1.48), target: p(0.0, 0.3, 0.0), fov: 45, ease: 'linear' },
      ],
    },
    rescue_close: {
      id: 'rescue_close',
      labelKey: 'cameraDirector.paths.rescue_close.label',
      descriptionKey: 'cameraDirector.paths.rescue_close.description',
      durationSec: 8,
      loop: false,
      tension,
      keyframes: [
        { t: 0.0, position: p(0.95, 2.7, 1.1), target: p(0.36, 0.3, 0.38), fov: 42, ease: 'easeInOutCubic' },
        { t: 0.36, position: p(0.72, 1.62, 0.74), target: p(0.38, 0.28, 0.4), fov: 34, ease: 'easeOutCubic' },
        { t: 0.72, position: p(0.26, 1.25, 0.72), target: p(0.38, 0.28, 0.4), fov: 30, ease: 'easeInOutSine' },
        { t: 1.0, position: p(0.05, 1.5, 0.78), target: p(0.34, 0.3, 0.38), fov: 34, ease: 'linear' },
      ],
    },
  };
}

export const cameraDirectorPaths: Readonly<Record<DirectorPathId, DirectorPath>> =
  buildDirectorPaths(terrainConfig);

export const cameraDirectorPathList: readonly DirectorPath[] = DIRECTOR_PATH_IDS.map(
  (id) => cameraDirectorPaths[id],
);
