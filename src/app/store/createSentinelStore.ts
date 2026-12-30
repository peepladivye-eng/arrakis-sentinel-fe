import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { PolicyName, Snapshot } from '../../api/types';
import { runtimeConfig } from '../../config/runtime.config';
import { createBackendTapeSource } from '../source/backendTapes';
import type { SnapshotSource, SourceError, SourceStatus } from '../source/types';
import { toSourceError } from '../source/validateTape';
import type {
  ClockSlice,
  CreateSentinelStoreOptions,
  FlagName,
  FrameRefListener,
  FrameTimestamps,
  LayerName,
  LayersSlice,
  SentinelStoreState,
} from './types';

export const POLICY_ORDER: readonly PolicyName[] = [
  'baseline',
  'sentinel_no_trust',
  'sentinel_full',
];

const DEFAULT_LAYERS: LayersSlice = {
  risk: true,
  riskHi: false,
  storm: true,
  trust: true,
  water: true,
  routes: true,
  thumpers: true,
  imputed: false,
};

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_HOUR = 60;

/**
 * Formats integer sim minutes into the existing 'D<d> HH:MM' clock string.
 * One tick equals runtimeConfig.tickMinutes (15) sim minutes (docs/CONTRACT.md section 1).
 */
export function formatSimMinutes(
  minutes: number,
  tickMinutes: number = runtimeConfig.tickMinutes,
): string {
  void tickMinutes;
  const total = Math.max(0, Math.trunc(minutes));
  const day = Math.floor(total / MINUTES_PER_DAY) + 1;
  const remainder = total % MINUTES_PER_DAY;
  const hh = String(Math.floor(remainder / MINUTES_PER_HOUR)).padStart(2, '0');
  const mm = String(remainder % MINUTES_PER_HOUR).padStart(2, '0');
  return `D${day} ${hh}:${mm}`;
}

function defaultSourceFactory(policy: PolicyName, targetTick: number): SnapshotSource {
  return createBackendTapeSource({ policy, initialTick: targetTick });
}

export interface SentinelStoreBundle {
  useStore: UseBoundStore<StoreApi<SentinelStoreState>>;
  getFrame: () => Snapshot | null;
  getPrevFrame: () => Snapshot | null;
  getFrameTimestamps: () => FrameTimestamps;
  subscribeFrame: (listener: FrameRefListener) => () => void;
  ingestFrame: (frame: Snapshot, options?: { immediate?: boolean }) => void;
  dispose: () => void;
}

/**
 * Creates a zustand store with six slices (clock, selection, layers, policy, role, flags).
 * Full Snapshot frames live outside reactive state behind ref-style getters so scene
 * consumers read inside useFrame with zero React re-renders per frame.
 * React clock slice updates are throttled to at most maxUpdateHz (default 8 Hz).
 */
export function createSentinelStore(
  options: CreateSentinelStoreOptions = {},
): SentinelStoreBundle {
  const initialPolicy = options.initialPolicy ?? 'sentinel_full';
  const initialRole = options.initialRole ?? 'planner';
  const maxUpdateHz = Math.max(1, options.maxUpdateHz ?? runtimeConfig.snapshotRateHz);
  const minUiIntervalMs = 1000 / maxUpdateHz;
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
  const sourceFactory = options.sourceFactory ?? defaultSourceFactory;

  // Ref-style frame storage: updated synchronously on every frame, never held in React state.
  let currentFrame: Snapshot | null = null;
  let prevFrame: Snapshot | null = null;
  let currentAtMs = 0;
  let prevAtMs = 0;
  const frameListeners = new Set<FrameRefListener>();

  // Throttle state for React clock slice updates.
  let lastUiFlushMs: number | null = null;
  let pendingFlushTimer: ReturnType<typeof setTimeout> | null = null;

  // Active source management.
  let activeSource: SnapshotSource | null = null;
  let sourceUnsubscribers: Array<() => void> = [];
  let loadToken = 0;

  const cancelPendingFlush = () => {
    if (pendingFlushTimer !== null) {
      clearTimer(pendingFlushTimer);
      pendingFlushTimer = null;
    }
  };

  const cleanupSourceBindings = () => {
    for (const unsub of sourceUnsubscribers) {
      unsub();
    }
    sourceUnsubscribers = [];
  };

  const updateClockSlice = (patch: Partial<ClockSlice>) => {
    useStore.setState((state) => {
      let changed = false;
      for (const [key, value] of Object.entries(patch) as Array<
        [keyof ClockSlice, ClockSlice[keyof ClockSlice]]
      >) {
        if (!Object.is(state.clock[key], value)) {
          changed = true;
          break;
        }
      }
      if (!changed) return state;
      return {
        clock: {
          ...state.clock,
          ...patch,
        },
      };
    });
  };

  const flushClockFromCurrentFrame = () => {
    cancelPendingFlush();
    lastUiFlushMs = now();
    const frame = currentFrame;
    if (!frame) return;
    const bounds = activeSource?.getBounds?.() ?? null;
    const patch: Partial<ClockSlice> = {
      tick: frame.tick,
      simTime: formatSimMinutes(frame.sim_time),
    };
    if (bounds) {
      patch.totalTicks = bounds.totalTicks;
      patch.minTick = bounds.minTick;
      patch.maxTick = bounds.maxTick;
    }
    updateClockSlice(patch);
  };

  const scheduleClockFlush = (immediate: boolean) => {
    if (immediate || lastUiFlushMs === null) {
      flushClockFromCurrentFrame();
      return;
    }

    const elapsed = now() - lastUiFlushMs;
    if (elapsed >= minUiIntervalMs) {
      flushClockFromCurrentFrame();
      return;
    }

    if (pendingFlushTimer === null) {
      const remaining = Math.max(0, minUiIntervalMs - elapsed);
      pendingFlushTimer = setTimer(() => {
        pendingFlushTimer = null;
        flushClockFromCurrentFrame();
      }, remaining);
    }
  };

  const ingestFrame = (frame: Snapshot, ingestOptions?: { immediate?: boolean }) => {
    const timestamp = now();
    prevFrame = currentFrame;
    prevAtMs = currentAtMs;
    currentFrame = frame;
    currentAtMs = timestamp;

    for (const listener of frameListeners) {
      listener(frame, prevFrame);
    }

    scheduleClockFlush(ingestOptions?.immediate ?? false);
  };

  const bindSource = (source: SnapshotSource, isCurrentToken: () => boolean) => {
    cleanupSourceBindings();

    const unsubFrame = source.onFrame((frame) => {
      if (!isCurrentToken()) return;
      ingestFrame(frame);
    });
    sourceUnsubscribers.push(unsubFrame);

    if (source.onStatus) {
      const unsubStatus = source.onStatus((status: SourceStatus, error: SourceError | null) => {
        if (!isCurrentToken()) return;
        const bounds = source.getBounds?.() ?? null;
        updateClockSlice({
          status,
          error,
          ...(status === 'error' ? { playing: false } : {}),
          ...(bounds
            ? {
                totalTicks: bounds.totalTicks,
                minTick: bounds.minTick,
                maxTick: bounds.maxTick,
              }
            : {}),
        });
      });
      sourceUnsubscribers.push(unsubStatus);
    }

    if (source.onError) {
      const unsubError = source.onError((error: SourceError) => {
        if (!isCurrentToken()) return;
        updateClockSlice({ status: 'error', error, playing: false });
      });
      sourceUnsubscribers.push(unsubError);
    }
  };

  const connectSourceInternal = async (
    source: SnapshotSource,
    optionsForConnect: {
      policy?: PolicyName;
      targetTick?: number;
      preserveSpeed?: number;
      resumePlaying?: boolean;
    },
  ): Promise<void> => {
    const token = ++loadToken;
    const isCurrentToken = () => token === loadToken;

    cleanupSourceBindings();
    const previousSource = activeSource;
    activeSource = source;
    previousSource?.close();

    bindSource(source, isCurrentToken);
    updateClockSlice({ status: 'loading', error: null });

    try {
      await source.connect();
    } catch (err) {
      if (!isCurrentToken()) {
        source.close();
        return;
      }
      const sourceError = source.getError?.() ?? toSourceError(err, 'FETCH_FAILED');
      updateClockSlice({ status: 'error', error: sourceError, playing: false });
      if (optionsForConnect.policy !== undefined) {
        useStore.setState((state) => ({
          policy: {
            ...state.policy,
            loading: false,
          },
        }));
      }
      throw err;
    }

    if (!isCurrentToken()) {
      source.close();
      return;
    }

    if (optionsForConnect.preserveSpeed !== undefined) {
      source.control({ action: 'speed', value: optionsForConnect.preserveSpeed });
    }

    if (
      optionsForConnect.targetTick !== undefined &&
      currentFrame?.tick !== optionsForConnect.targetTick
    ) {
      source.control({ action: 'seek', value: optionsForConnect.targetTick });
    }

    if (optionsForConnect.policy !== undefined) {
      const nextPolicy = optionsForConnect.policy;
      useStore.setState((state) => ({
        policy: {
          ...state.policy,
          active: nextPolicy,
          loading: false,
        },
      }));
    }

    const bounds = source.getBounds?.() ?? null;
    updateClockSlice({
      status: source.getStatus?.() ?? 'ready',
      error: null,
      playing: optionsForConnect.resumePlaying ?? false,
      ...(bounds
        ? {
            totalTicks: bounds.totalTicks,
            minTick: bounds.minTick,
            maxTick: bounds.maxTick,
          }
        : {}),
    });

    if (currentFrame) {
      flushClockFromCurrentFrame();
    }

    if (optionsForConnect.resumePlaying) {
      source.control({ action: 'play' });
    }
  };

  const useStore = create<SentinelStoreState>()((set, get) => ({
    clock: {
      tick: 0,
      simTime: 'D1 00:00',
      playing: false,
      speed: 1,
      totalTicks: 0,
      minTick: 0,
      maxTick: 0,
      status: 'idle',
      error: null,
    },
    selection: {
      entityId: null,
      cell: null,
      selectedTxId: null,
    },
    layers: { ...DEFAULT_LAYERS },
    policy: {
      active: initialPolicy,
      loading: false,
      available: POLICY_ORDER,
    },
    role: {
      active: initialRole,
    },
    flags: {
      demoMode: false,
      presentationMode: false,
      soundMuted: true,
      shortcutsOpen: false,
      impactOpen: false,
      judgeMode: false,
      qualityTier: 'high',
    },

    play: () => {
      updateClockSlice({ playing: true });
      activeSource?.control({ action: 'play' });
    },
    pause: () => {
      updateClockSlice({ playing: false });
      activeSource?.control({ action: 'pause' });
    },
    togglePlay: () => {
      if (get().clock.playing) {
        get().pause();
      } else {
        get().play();
      }
    },
    step: (delta = 1) => {
      updateClockSlice({ playing: false });
      activeSource?.control({ action: 'step', value: delta });
    },
    stepBack: () => {
      updateClockSlice({ playing: false });
      activeSource?.control({ action: 'step_back', value: 1 });
    },
    setSpeed: (speed: number) => {
      if (!Number.isFinite(speed) || speed <= 0) return;
      updateClockSlice({ speed });
      activeSource?.control({ action: 'speed', value: speed });
    },
    seek: (tick: number) => {
      if (!Number.isFinite(tick)) return;
      activeSource?.control({ action: 'seek', value: tick });
    },
    scrub: (tick: number) => {
      if (!Number.isFinite(tick)) return;
      activeSource?.control({ action: 'scrub', value: tick });
    },
    reset: () => {
      updateClockSlice({ playing: false });
      activeSource?.control({ action: 'reset' });
    },

    selectEntity: (entityId) =>
      set((state) =>
        state.selection.entityId === entityId
          ? state
          : { selection: { ...state.selection, entityId } },
      ),
    selectCell: (cell) => set((state) => ({ selection: { ...state.selection, cell } })),
    selectTx: (selectedTxId) =>
      set((state) =>
        state.selection.selectedTxId === selectedTxId
          ? state
          : { selection: { ...state.selection, selectedTxId } },
      ),
    clearSelection: () =>
      set(() => ({
        selection: { entityId: null, cell: null, selectedTxId: null },
      })),

    toggleLayer: (layer: LayerName) =>
      set((state) => ({
        layers: { ...state.layers, [layer]: !state.layers[layer] },
      })),
    setLayer: (layer: LayerName, visible: boolean) =>
      set((state) =>
        state.layers[layer] === visible
          ? state
          : { layers: { ...state.layers, [layer]: visible } },
      ),
    setLayers: (partial) =>
      set((state) => ({
        layers: { ...state.layers, ...partial },
      })),

    setPolicy: async (name: PolicyName) => {
      const targetTick = currentFrame?.tick ?? get().clock.tick;
      const wasPlaying = get().clock.playing;
      const currentSpeed = get().clock.speed;

      set((state) => ({
        policy: { ...state.policy, loading: true },
      }));

      const nextSource = sourceFactory(name, targetTick);
      await connectSourceInternal(nextSource, {
        policy: name,
        targetTick,
        preserveSpeed: currentSpeed,
        resumePlaying: wasPlaying,
      });
    },

    cyclePolicy: async () => {
      const { active, available } = get().policy;
      const index = available.indexOf(active);
      const next = available[(index + 1) % available.length] ?? 'sentinel_full';
      await get().setPolicy(next);
    },

    setRole: (role) =>
      set((state) => (state.role.active === role ? state : { role: { active: role } })),

    setFlag: (flag: FlagName, value: boolean) =>
      set((state) =>
        state.flags[flag] === value ? state : { flags: { ...state.flags, [flag]: value } },
      ),
    toggleFlag: (flag: FlagName) =>
      set((state) => ({
        flags: { ...state.flags, [flag]: !state.flags[flag] },
      })),
    setQualityTier: (qualityTier) =>
      set((state) =>
        state.flags.qualityTier === qualityTier
          ? state
          : { flags: { ...state.flags, qualityTier } },
      ),

    attachSource: async (source: SnapshotSource) => {
      await connectSourceInternal(source, {
        preserveSpeed: get().clock.speed,
        resumePlaying: false,
      });
    },

    clearError: () => {
      updateClockSlice({
        error: null,
        status: activeSource?.getStatus?.() === 'ready' ? 'ready' : 'idle',
      });
    },
  }));

  const dispose = () => {
    loadToken += 1;
    cancelPendingFlush();
    cleanupSourceBindings();
    activeSource?.close();
    activeSource = null;
    frameListeners.clear();
  };

  return {
    useStore,
    getFrame: () => currentFrame,
    getPrevFrame: () => prevFrame,
    getFrameTimestamps: () => ({ prevAtMs, currentAtMs }),
    subscribeFrame: (listener: FrameRefListener) => {
      frameListeners.add(listener);
      return () => {
        frameListeners.delete(listener);
      };
    },
    ingestFrame,
    dispose,
  };
}
