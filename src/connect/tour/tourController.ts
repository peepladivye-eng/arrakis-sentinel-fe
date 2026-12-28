import { tourCopy } from '../../config/copy/tour.en';
import { tourConfig } from '../../config/tour.config';
import { createTourEngine, defaultTourClock, resolveCopyKey } from '../../tour';
import type { TourClock, TourConfig, TourProgress, TourStep } from '../../tour/types';
import type { TourBarStepItem } from '../../ui/tour';
import type { PolicyName } from '../../api/types';

export interface TourControllerHost {
  getPolicy: () => PolicyName;
  setPolicy: (policy: PolicyName) => Promise<void>;
  seekTick: (tick: number) => void;
  setTourCamera: (cameraPath: string, progress: number) => void;
  clearTourCamera: () => void;
  setFocusedPanel: (panelId: string | null) => void;
  setImpactOpen: (open: boolean) => void;
}

export interface TourSnapshot {
  readonly open: boolean;
  readonly active: boolean;
  readonly completed: boolean;
  readonly index: number;
  readonly step: TourStep;
  readonly progress: TourProgress;
  readonly focusedPanel: string | null;
}

export interface TourController {
  readonly config: TourConfig;
  readonly steps: readonly TourBarStepItem[];
  getState: () => TourSnapshot;
  getStepProgressRef: () => { current: number };
  start: () => TourStep;
  stop: () => void;
  toggle: () => boolean;
  pause: () => TourProgress;
  resume: () => TourProgress;
  next: () => TourStep;
  prev: () => TourStep;
  jumpTo: (index: number) => TourStep;
  tick: () => TourProgress;
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
}

const UI_NOTIFY_INTERVAL_MS = 120;

const copyRecord = tourCopy as unknown as Readonly<Record<string, unknown>>;

function stepLabelKeyFromCaption(captionKey: string): string {
  const parts = captionKey.split('.');
  return parts[parts.length - 1] ?? captionKey;
}

export function buildTourBarSteps(config: TourConfig = tourConfig): readonly TourBarStepItem[] {
  return config.steps.map((step, index) => {
    const labelKey = stepLabelKeyFromCaption(step.caption);
    const label =
      (tourCopy.tour.labels as Readonly<Record<string, string>>)[labelKey] ??
      step.id ??
      `${index + 1}`;
    const caption = resolveCopyKey(copyRecord, step.caption) ?? step.caption;
    const policyLabel =
      (tourCopy.tour.policies as Readonly<Record<string, string>>)[step.policy] ?? step.policy;
    const chapterLabel = step.chapter
      ? ((tourCopy.tour.chapters as Readonly<Record<string, string>>)[step.chapter] ?? step.chapter)
      : undefined;

    return {
      id: step.id ?? `step-${index}`,
      label,
      caption,
      atTick: step.atTick,
      policyLabel,
      ...(chapterLabel ? { chapterLabel } : {}),
    };
  });
}

export interface CreateTourControllerOptions {
  config?: TourConfig;
  clock?: TourClock;
  uiNotifyIntervalMs?: number;
}

/**
 * Connects the pure `createTourEngine` state machine to the store, camera director,
 * and panel focus without leaking store/Snapshot imports into `src/tour/`.
 * `tick()` updates the camera progress ref in place and throttles React UI notifications.
 */
export function createTourController(
  host: TourControllerHost,
  options: CreateTourControllerOptions = {},
): TourController {
  const config = options.config ?? tourConfig;
  const clock = options.clock ?? defaultTourClock;
  const uiNotifyIntervalMs = options.uiNotifyIntervalMs ?? UI_NOTIFY_INTERVAL_MS;
  const steps = buildTourBarSteps(config);
  const listeners = new Set<() => void>();
  const stepProgressRef = { current: 0 };

  let open = false;
  let focusedPanel: string | null = null;
  let stepToken = 0;
  let lastUiNotifyMs = Number.NEGATIVE_INFINITY;
  let lastNotifiedIndex = -1;
  let lastNotifiedActive = false;
  let lastNotifiedOpen = false;
  let lastNotifiedCompleted = false;

  const notify = (force = false) => {
    const nowMs = clock.now();
    const prog = engine.progress();
    const stateChanged =
      prog.index !== lastNotifiedIndex ||
      prog.active !== lastNotifiedActive ||
      open !== lastNotifiedOpen ||
      prog.completed !== lastNotifiedCompleted;

    if (!force && !stateChanged && nowMs - lastUiNotifyMs < uiNotifyIntervalMs) {
      return;
    }

    lastUiNotifyMs = nowMs;
    lastNotifiedIndex = prog.index;
    lastNotifiedActive = prog.active;
    lastNotifiedOpen = open;
    lastNotifiedCompleted = prog.completed;

    snapshot = {
      open,
      active: prog.active,
      completed: prog.completed,
      index: prog.index,
      step: engine.currentStep(),
      progress: prog,
      focusedPanel,
    };

    for (const listener of listeners) {
      listener();
    }
  };

  const applyStep = (step: TourStep) => {
    const token = ++stepToken;
    stepProgressRef.current = 0;
    focusedPanel = step.focusPanel;

    host.seekTick(step.atTick);
    host.setTourCamera(step.cameraPath, 0);
    host.setFocusedPanel(step.focusPanel);
    host.setImpactOpen(step.focusPanel === 'impact');

    if (host.getPolicy() !== step.policy) {
      void host
        .setPolicy(step.policy)
        .then(() => {
          if (token === stepToken) {
            host.seekTick(step.atTick);
          }
        })
        .catch(() => {
          // Policy load error is surfaced by SourceErrorBanner via store clock.error.
        });
    }
  };

  const engine = createTourEngine(config, {
    clock,
    callbacks: {
      onStep: ({ step }) => {
        applyStep(step);
        notify(true);
      },
      onComplete: () => {
        host.clearTourCamera();
        notify(true);
      },
    },
  });

  let snapshot: TourSnapshot = {
    open,
    active: engine.isActive(),
    completed: engine.isCompleted(),
    index: engine.currentIndex(),
    step: engine.currentStep(),
    progress: engine.progress(),
    focusedPanel,
  };

  const start = (): TourStep => {
    open = true;
    const step = engine.start();
    notify(true);
    return step;
  };

  const stop = (): void => {
    stepToken += 1;
    open = false;
    focusedPanel = null;
    engine.pause();
    host.clearTourCamera();
    host.setFocusedPanel(null);
    notify(true);
  };

  const toggle = (): boolean => {
    if (open && engine.isActive()) {
      stop();
      return false;
    }
    start();
    return true;
  };

  const pause = (): TourProgress => {
    const prog = engine.pause();
    host.clearTourCamera();
    notify(true);
    return prog;
  };

  const resume = (): TourProgress => {
    open = true;
    const prog = engine.resume();
    host.setTourCamera(engine.currentStep().cameraPath, prog.stepProgress);
    notify(true);
    return prog;
  };

  const next = (): TourStep => {
    open = true;
    const step = engine.next();
    notify(true);
    return step;
  };

  const prev = (): TourStep => {
    open = true;
    const step = engine.prev();
    notify(true);
    return step;
  };

  const jumpTo = (index: number): TourStep => {
    open = true;
    const beforeIndex = engine.currentIndex();
    const step = engine.jumpTo(index);
    // Ensure jumping to the already-selected step still applies tick, policy, and camera.
    if (engine.currentIndex() === beforeIndex) {
      applyStep(step);
    }
    notify(true);
    return step;
  };

  const tick = (): TourProgress => {
    const prog = engine.tick();
    stepProgressRef.current = prog.stepProgress;
    if (prog.active) {
      host.setTourCamera(engine.currentStep().cameraPath, prog.stepProgress);
    }
    notify(false);
    return prog;
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const dispose = (): void => {
    stepToken += 1;
    listeners.clear();
  };

  return {
    config,
    steps,
    getState: () => snapshot,
    getStepProgressRef: () => stepProgressRef,
    start,
    stop,
    toggle,
    pause,
    resume,
    next,
    prev,
    jumpTo,
    tick,
    subscribe,
    dispose,
  };
}
