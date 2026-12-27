import type { PolicyName, Snapshot, TapeMeta } from '../api/types';
import { runtimeConfig } from '../config/runtime.config';
import { createSentinelStore, type SentinelStoreBundle } from '../app/store';
import { TapeSource, type SnapshotSource } from '../app/source';
import type { Vec3Tuple } from '../scene/camera/cameraPaths.config';
import type { HeightSampler } from '../scene/entities/types';
import { cellToWorld } from '../scene/entities/coords';
import { terrainConfig } from '../config/terrain.config';

export interface CameraFlyRequest {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface ConnectRuntime {
  store: SentinelStoreBundle;
  getTapeUrl: (policy: PolicyName) => string;
  getActiveSource: () => SnapshotSource | null;
  getWorld: () => Record<string, unknown> | null;
  getMeta: () => TapeMeta | null;
  getFrames: () => readonly Snapshot[];
  isActiveTapeMock: () => boolean;
  loadPolicyTape: (policy: PolicyName) => Promise<void>;
  loadTapeUrl: (url: string, policy?: PolicyName) => Promise<void>;
  subscribeWorld: (listener: () => void) => () => void;
  cameraFocusRef: { current: CameraFlyRequest | null };
  shakeRef: { current: number };
  terrainSamplerRef: { current: HeightSampler };
  triggerShake: (durationSec: number) => void;
  setTerrainSampler: (sampler: HeightSampler) => void;
  focusCell: (cell: [number, number], distance?: number, height?: number) => void;
  focusEntity: (entityId: string) => boolean;
  setActiveSourceForTest: (source: SnapshotSource | null) => void;
  dispose: () => void;
}

export function buildMockTapeUrl(policy: PolicyName): string {
  return `${runtimeConfig.tapesPath}/mock-${policy}.json.gz`;
}

export function isSameOriginTapeUrl(rawUrl: string): boolean {
  if (!rawUrl || !rawUrl.startsWith('/')) return false;
  if (rawUrl.startsWith('//')) return false;
  return !rawUrl.includes('..');
}

export interface CreateConnectRuntimeOptions {
  fetchImpl?: typeof fetch;
  initialPolicy?: PolicyName;
  baseTickIntervalMs?: number;
  getTapeUrl?: (policy: PolicyName) => string;
}

/**
 * Creates the single wiring hub between TapeSource, the zustand store,
 * ref-driven 3D scene layers, camera rig flights, and presentational panels.
 */
export function createConnectRuntime(options: CreateConnectRuntimeOptions = {}): ConnectRuntime {
  const getTapeUrl = options.getTapeUrl ?? buildMockTapeUrl;
  const worldListeners = new Set<() => void>();

  let activeSource: SnapshotSource | null = null;
  let lastWorldRef: Record<string, unknown> | null = null;

  const notifyWorldListeners = () => {
    const nextWorld = activeSource?.getWorld?.() ?? null;
    if (nextWorld !== lastWorldRef) {
      lastWorldRef = nextWorld;
      for (const listener of worldListeners) {
        listener();
      }
    }
  };

  const makeTapeSource = (url: string, initialTick?: number): TapeSource => {
    return new TapeSource({
      url,
      initialTick,
      fetchImpl: options.fetchImpl,
      baseTickIntervalMs: options.baseTickIntervalMs ?? runtimeConfig.mockTickIntervalMs,
    });
  };

  const store = createSentinelStore({
    initialPolicy: options.initialPolicy ?? 'sentinel_full',
    sourceFactory: (policy, targetTick) => {
      const source = makeTapeSource(getTapeUrl(policy), targetTick);
      activeSource = source;
      source.onStatus?.((status) => {
        if (status === 'ready') {
          notifyWorldListeners();
        }
      });
      return source;
    },
  });

  const cameraFocusRef: { current: CameraFlyRequest | null } = { current: null };
  const shakeRef: { current: number } = { current: 0 };
  const terrainSamplerRef: { current: HeightSampler } = { current: () => 0 };

  const focusCell = (cell: [number, number], distance = 16, height = 14): void => {
    const gridSize = terrainConfig.grid.sourceSize;
    const [wx, wy, wz] = cellToWorld(cell[0], cell[1], gridSize, 0, terrainSamplerRef.current);
    cameraFocusRef.current = {
      target: [wx, wy + 0.6, wz],
      position: [wx + distance * 0.65, wy + height, wz + distance],
    };
  };

  const focusEntity = (entityId: string): boolean => {
    const frame = store.getFrame();
    const entity = frame?.entities.find((entry) => entry.id === entityId);
    if (!entity) return false;
    focusCell(entity.pos);
    return true;
  };

  const loadTapeUrl = async (url: string, policy?: PolicyName): Promise<void> => {
    const source = makeTapeSource(url);
    activeSource = source;
    source.onStatus?.((status) => {
      if (status === 'ready') {
        notifyWorldListeners();
      }
    });
    if (policy !== undefined) {
      store.useStore.setState((state) => ({
        policy: { ...state.policy, active: policy, loading: true },
      }));
    }
    try {
      await store.useStore.getState().attachSource(source);
      notifyWorldListeners();
    } finally {
      if (policy !== undefined) {
        store.useStore.setState((state) => ({
          policy: { ...state.policy, loading: false },
        }));
      }
    }
  };

  const loadPolicyTape = async (policy: PolicyName): Promise<void> => {
    await store.useStore.getState().setPolicy(policy);
    notifyWorldListeners();
  };

  const isActiveTapeMock = (): boolean => {
    const meta = activeSource?.getMeta?.() ?? null;
    const frame = store.getFrame();
    if (!meta && !frame) return true;
    const metaLabel = (meta as (TapeMeta & { label?: string; mock?: boolean }) | null)?.label;
    const metaMock = (meta as (TapeMeta & { mock?: boolean }) | null)?.mock;
    if (metaMock === true || metaLabel === 'MOCK') return true;
    if (frame?.preset?.name === 'MOCK') return true;
    return false;
  };

  return {
    store,
    getTapeUrl,
    getActiveSource: () => activeSource,
    getWorld: () => activeSource?.getWorld?.() ?? null,
    getMeta: () => activeSource?.getMeta?.() ?? null,
    getFrames: () => activeSource?.getFrames?.() ?? [],
    isActiveTapeMock,
    loadPolicyTape,
    loadTapeUrl,
    subscribeWorld: (listener: () => void) => {
      worldListeners.add(listener);
      return () => {
        worldListeners.delete(listener);
      };
    },
    cameraFocusRef,
    shakeRef,
    terrainSamplerRef,
    triggerShake: (durationSec: number) => {
      shakeRef.current = durationSec;
    },
    setTerrainSampler: (sampler: HeightSampler) => {
      terrainSamplerRef.current = sampler;
    },
    focusCell,
    focusEntity,
    setActiveSourceForTest: (source: SnapshotSource | null) => {
      activeSource = source;
      notifyWorldListeners();
    },
    dispose: () => {
      worldListeners.clear();
      store.dispose();
    },
  };
}

export const connectRuntime = createConnectRuntime();
