import { cameraDirectorPaths } from '../../config/camera.paths.config';
import {
  DIRECTOR_PATH_IDS,
  type DirectorPath,
  type DirectorPathId,
} from '../../scene/camera/director/types';

export type CameraDirectorSource = 'tour' | 'event' | 'free';

export interface CameraDirectorState {
  tourActive: boolean;
  tourPathId: DirectorPathId | null;
  tourProgress: number;
  eventActive: boolean;
  eventPathId: DirectorPathId | null;
  eventElapsedSec: number;
  eventDurationSec: number;
}

export interface ResolvedCameraDirective {
  readonly source: CameraDirectorSource;
  readonly enabled: boolean;
  readonly path: DirectorPath;
  readonly progress: number;
}

const DIRECTOR_PATH_ID_SET: ReadonlySet<string> = new Set<string>(DIRECTOR_PATH_IDS);

/**
 * Maps legacy `cameraPathsConfig` IDs (used in `tour.config.ts`) and event/alert
 * type tokens onto named `DirectorPathId` entries in `camera.paths.config.ts`.
 */
const LEGACY_AND_EVENT_PATH_MAP: Readonly<Record<string, DirectorPathId>> = {
  // Legacy cameraPaths.config.ts IDs referenced by tour.config.ts
  establishingOrbit: 'overview',
  riskReveal: 'worm_surge',
  harvesterChase: 'sensor_spoof',
  ledgerShock: 'ledger_tamper',
  // Event / alert type keys
  storm: 'storm_front',
  storm_front: 'storm_front',
  worm: 'worm_surge',
  worm_surge: 'worm_surge',
  spoof: 'sensor_spoof',
  sensor_spoof: 'sensor_spoof',
  tamper: 'ledger_tamper',
  ledger_tamper: 'ledger_tamper',
  fraud: 'ledger_tamper',
  fraud_burst: 'ledger_tamper',
  rescue: 'rescue_close',
  rescue_close: 'rescue_close',
};

export function createCameraDirectorState(): CameraDirectorState {
  return {
    tourActive: false,
    tourPathId: null,
    tourProgress: 0,
    eventActive: false,
    eventPathId: null,
    eventElapsedSec: 0,
    eventDurationSec: cameraDirectorPaths.overview.durationSec,
  };
}

export function resolveDirectorPathId(
  rawIdOrEventType: string | null | undefined,
): DirectorPathId {
  if (!rawIdOrEventType) return 'overview';
  if (DIRECTOR_PATH_ID_SET.has(rawIdOrEventType)) {
    return rawIdOrEventType as DirectorPathId;
  }
  const exact = LEGACY_AND_EVENT_PATH_MAP[rawIdOrEventType];
  if (exact) return exact;

  const lower = rawIdOrEventType.toLowerCase();
  if (lower.includes('storm')) return 'storm_front';
  if (lower.includes('worm')) return 'worm_surge';
  if (lower.includes('spoof') || lower.includes('sensor')) return 'sensor_spoof';
  if (lower.includes('tamper') || lower.includes('ledger') || lower.includes('fraud')) {
    return 'ledger_tamper';
  }
  if (lower.includes('rescue')) return 'rescue_close';
  return 'overview';
}

export function getDirectorPath(rawIdOrEventType: string | null | undefined): DirectorPath {
  const id = resolveDirectorPathId(rawIdOrEventType);
  return cameraDirectorPaths[id];
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Pure priority resolver for the camera director:
 *   1. active tour step
 *   2. selected alert or timeline event
 *   3. free camera (director disabled)
 */
export function resolveCameraDirective(
  state: CameraDirectorState,
): ResolvedCameraDirective {
  if (state.tourActive && state.tourPathId !== null) {
    return {
      source: 'tour',
      enabled: true,
      path: cameraDirectorPaths[state.tourPathId],
      progress: clamp01(state.tourProgress),
    };
  }

  if (state.eventActive && state.eventPathId !== null) {
    const path = cameraDirectorPaths[state.eventPathId];
    const duration = Math.max(0.001, state.eventDurationSec || path.durationSec);
    const raw = state.eventElapsedSec / duration;
    if (path.loop || raw < 1) {
      return {
        source: 'event',
        enabled: true,
        path,
        progress: path.loop ? raw % 1 : clamp01(raw),
      };
    }
  }

  return {
    source: 'free',
    enabled: false,
    path: cameraDirectorPaths.overview,
    progress: 0,
  };
}

/**
 * Advances active event camera playback in place inside `useFrame` and releases
 * back to free camera smoothly when a non-looping path finishes.
 */
export function advanceEventCameraState(
  state: CameraDirectorState,
  deltaSec: number,
): boolean {
  if (!state.eventActive || state.eventPathId === null) return false;
  const path = cameraDirectorPaths[state.eventPathId];
  const duration = Math.max(0.001, state.eventDurationSec || path.durationSec);
  const next = state.eventElapsedSec + Math.max(0, deltaSec);
  if (!path.loop && next >= duration) {
    state.eventElapsedSec = duration;
    state.eventActive = false;
    state.eventPathId = null;
    return false;
  }
  state.eventElapsedSec = path.loop ? next % duration : next;
  return true;
}
