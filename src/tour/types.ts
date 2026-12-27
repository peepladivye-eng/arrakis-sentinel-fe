/**
 * Pure guided demo tour types (Lane J).
 * Intentionally imports nothing from the store, Snapshot, or UI layers.
 */

export type TourPolicy = 'baseline' | 'sentinel_no_trust' | 'sentinel_full';

export const TOUR_POLICIES: readonly TourPolicy[] = [
  'baseline',
  'sentinel_no_trust',
  'sentinel_full',
] as const;

export interface TourStep {
  /** Optional stable identifier for diagnostics and UI keys. */
  readonly id?: string;
  /** Optional chapter grouping; ticks must strictly increase within each chapter. */
  readonly chapter?: string;
  /** Simulation tick targeted when this step begins. */
  readonly atTick: number;
  /** Step playback duration in seconds. */
  readonly durationSec: number;
  /** Camera path identifier defined in camera path config. */
  readonly cameraPath: string;
  /** Panel identifier to focus, or null for unobstructed viewport. */
  readonly focusPanel: string | null;
  /** Dotted copy key resolved from src/config/copy/*.en.ts. */
  readonly caption: string;
  /** Policy active during this step. */
  readonly policy: TourPolicy;
}

export interface TourConfig {
  readonly id: string;
  readonly version: string;
  readonly targetDurationSec: number;
  readonly steps: readonly TourStep[];
}

/** Injectable monotonic clock returning timestamps in milliseconds. */
export interface TourClock {
  now(): number;
}

export type TourStepReason = 'start' | 'next' | 'prev' | 'jump' | 'advance';

export interface TourStepEvent {
  readonly index: number;
  readonly previousIndex: number | null;
  readonly step: TourStep;
  readonly reason: TourStepReason;
}

export interface TourProgress {
  readonly index: number;
  readonly totalSteps: number;
  readonly elapsedMs: number;
  readonly stepDurationMs: number;
  readonly stepProgress: number;
  readonly totalElapsedMs: number;
  readonly totalDurationMs: number;
  readonly totalProgress: number;
  readonly active: boolean;
  readonly completed: boolean;
}

export interface TourCallbacks {
  onStep?: (event: TourStepEvent) => void;
  onProgress?: (state: TourProgress) => void;
  onComplete?: (finalIndex: number, step: TourStep) => void;
}

export interface TourEngineOptions {
  clock?: TourClock;
  callbacks?: TourCallbacks;
  initialIndex?: number;
}

export interface TourEngine {
  readonly steps: readonly TourStep[];
  readonly totalDurationMs: number;
  currentIndex(): number;
  currentStep(): TourStep;
  isActive(): boolean;
  isCompleted(): boolean;
  start(): TourStep;
  pause(): TourProgress;
  resume(): TourProgress;
  reset(): TourStep;
  next(): TourStep;
  prev(): TourStep;
  jumpTo(index: number): TourStep;
  tick(): TourProgress;
  progress(): TourProgress;
}

export interface TourValidationIssue {
  readonly path: string;
  readonly message: string;
}

export interface TourValidationResult {
  readonly valid: boolean;
  readonly totalDurationSec: number;
  readonly issues: readonly TourValidationIssue[];
}

export interface TourValidationOptions {
  /** Optional copy tree used to verify every step caption key resolves to a string. */
  copy?: Readonly<Record<string, unknown>>;
  /** Optional allowlist of valid camera path IDs. */
  cameraPaths?: readonly string[];
  /** Optional allowlist of valid panel IDs. */
  focusPanels?: readonly string[];
  /**
   * When true, enforces strictly increasing atTick across the entire tour even when
   * steps change chapter. Defaults to false (strictly increasing within each chapter).
   */
  requireGlobalIncreasingTicks?: boolean;
}
