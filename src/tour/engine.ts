import type {
  TourClock,
  TourConfig,
  TourEngine,
  TourEngineOptions,
  TourProgress,
  TourStep,
  TourStepReason,
} from './types.ts';

function defaultClockNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export const defaultTourClock: TourClock = {
  now: defaultClockNow,
};

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function getStepAt(steps: readonly TourStep[], index: number): TourStep {
  const step = steps[index];
  if (!step) {
    throw new RangeError(`Tour step index out of bounds: ${index}`);
  }
  return step;
}

/**
 * Creates a pure, deterministic tour engine driven by an injectable clock.
 * Emits typed callbacks (`onStep`, `onProgress`, `onComplete`) without importing
 * any store, Snapshot type, or UI code.
 */
export function createTourEngine(config: TourConfig, options: TourEngineOptions = {}): TourEngine {
  if (config.steps.length === 0) {
    throw new Error(`Tour "${config.id}" must contain at least one step.`);
  }

  const steps: readonly TourStep[] = config.steps.map((step) => ({ ...step }));
  const stepDurationsMs: readonly number[] = steps.map((step) => {
    if (!Number.isFinite(step.durationSec) || step.durationSec <= 0) {
      throw new Error(`Tour step durationSec must be positive (got ${String(step.durationSec)}).`);
    }
    return step.durationSec * 1000;
  });

  const cumulativeStartMs: number[] = [];
  let totalDurationMs = 0;
  for (const durationMs of stepDurationsMs) {
    cumulativeStartMs.push(totalDurationMs);
    totalDurationMs += durationMs;
  }

  const clock: TourClock = options.clock ?? defaultTourClock;
  const callbacks = options.callbacks ?? {};

  const maxIndex = steps.length - 1;
  let index = clamp(Math.trunc(options.initialIndex ?? 0), 0, maxIndex);
  let active = false;
  let completed = false;
  let stepStartedAtMs = clock.now();
  let accumulatedElapsedMs = 0;

  function currentStepDurationMs(): number {
    return stepDurationsMs[index] ?? 0;
  }

  function currentElapsedMs(): number {
    const stepDurationMs = currentStepDurationMs();
    if (!active) {
      return clamp(accumulatedElapsedMs, 0, stepDurationMs);
    }
    const delta = Math.max(0, clock.now() - stepStartedAtMs);
    return clamp(accumulatedElapsedMs + delta, 0, stepDurationMs);
  }

  function rawElapsedMs(): number {
    if (!active) {
      return Math.max(0, accumulatedElapsedMs);
    }
    const delta = Math.max(0, clock.now() - stepStartedAtMs);
    return Math.max(0, accumulatedElapsedMs + delta);
  }

  function buildProgress(): TourProgress {
    const stepDurationMs = currentStepDurationMs();
    const elapsedMs = currentElapsedMs();
    const stepProgress = stepDurationMs > 0 ? clamp(elapsedMs / stepDurationMs, 0, 1) : 1;
    const stepOffsetMs = cumulativeStartMs[index] ?? 0;
    const totalElapsedMs = clamp(stepOffsetMs + elapsedMs, 0, totalDurationMs);
    const totalProgress = totalDurationMs > 0 ? clamp(totalElapsedMs / totalDurationMs, 0, 1) : 1;

    return {
      index,
      totalSteps: steps.length,
      elapsedMs,
      stepDurationMs,
      stepProgress,
      totalElapsedMs,
      totalDurationMs,
      totalProgress,
      active,
      completed,
    };
  }

  function emitStep(previousIndex: number | null, reason: TourStepReason): void {
    callbacks.onStep?.({
      index,
      previousIndex,
      step: getStepAt(steps, index),
      reason,
    });
  }

  function moveTo(targetIndex: number, reason: TourStepReason, emitIfSame = false): TourStep {
    const clamped = clamp(Math.trunc(targetIndex), 0, maxIndex);
    const previousIndex = index;
    const changed = clamped !== previousIndex;

    index = clamped;
    accumulatedElapsedMs = 0;
    stepStartedAtMs = clock.now();
    completed = false;

    if (changed || emitIfSame) {
      emitStep(emitIfSame ? null : previousIndex, reason);
    }

    return getStepAt(steps, index);
  }

  function start(): TourStep {
    index = clamp(index, 0, maxIndex);
    active = true;
    completed = false;
    accumulatedElapsedMs = 0;
    stepStartedAtMs = clock.now();
    emitStep(null, 'start');
    return getStepAt(steps, index);
  }

  function pause(): TourProgress {
    if (active) {
      accumulatedElapsedMs = rawElapsedMs();
      active = false;
    }
    const state = buildProgress();
    callbacks.onProgress?.(state);
    return state;
  }

  function resume(): TourProgress {
    if (!active && !completed) {
      active = true;
      stepStartedAtMs = clock.now();
    }
    const state = buildProgress();
    callbacks.onProgress?.(state);
    return state;
  }

  function reset(): TourStep {
    active = false;
    completed = false;
    index = 0;
    accumulatedElapsedMs = 0;
    stepStartedAtMs = clock.now();
    emitStep(null, 'jump');
    return getStepAt(steps, index);
  }

  function next(): TourStep {
    if (index >= maxIndex) {
      return getStepAt(steps, index);
    }
    return moveTo(index + 1, 'next');
  }

  function prev(): TourStep {
    if (index <= 0) {
      return getStepAt(steps, index);
    }
    return moveTo(index - 1, 'prev');
  }

  function jumpTo(targetIndex: number): TourStep {
    if (!Number.isFinite(targetIndex)) {
      throw new RangeError(`jumpTo index must be a finite number (got ${String(targetIndex)}).`);
    }
    return moveTo(targetIndex, 'jump');
  }

  function tick(): TourProgress {
    if (!active || completed) {
      const idle = buildProgress();
      callbacks.onProgress?.(idle);
      return idle;
    }

    const now = clock.now();
    let elapsed = Math.max(0, accumulatedElapsedMs + Math.max(0, now - stepStartedAtMs));

    while (elapsed >= currentStepDurationMs()) {
      const stepDurationMs = currentStepDurationMs();
      if (index < maxIndex) {
        const previousIndex = index;
        elapsed -= stepDurationMs;
        index += 1;
        accumulatedElapsedMs = elapsed;
        stepStartedAtMs = now;
        emitStep(previousIndex, 'advance');
      } else {
        accumulatedElapsedMs = stepDurationMs;
        stepStartedAtMs = now;
        active = false;
        completed = true;
        callbacks.onComplete?.(index, getStepAt(steps, index));
        break;
      }
    }

    const state = buildProgress();
    callbacks.onProgress?.(state);
    return state;
  }

  function progress(): TourProgress {
    return buildProgress();
  }

  return {
    steps,
    totalDurationMs,
    currentIndex: () => index,
    currentStep: () => getStepAt(steps, index),
    isActive: () => active,
    isCompleted: () => completed,
    start,
    pause,
    resume,
    reset,
    next,
    prev,
    jumpTo,
    tick,
    progress,
  };
}
