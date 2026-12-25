import type { PolicyName, Snapshot } from '../../api/types';
import type { QualityTierName } from '../../config/quality.config';
import type { RoleName } from '../../layout/roles.config';
import type { SnapshotSource, SourceError, SourceStatus } from '../source/types';

export type LayerName =
  | 'risk'
  | 'riskHi'
  | 'storm'
  | 'trust'
  | 'water'
  | 'routes'
  | 'thumpers'
  | 'imputed';

export type FlagName =
  | 'demoMode'
  | 'presentationMode'
  | 'soundMuted'
  | 'shortcutsOpen'
  | 'impactOpen'
  | 'judgeMode';

export interface ClockSlice {
  tick: number;
  simTime: string;
  playing: boolean;
  speed: number;
  totalTicks: number;
  minTick: number;
  maxTick: number;
  status: SourceStatus;
  error: SourceError | null;
}

export interface SelectionSlice {
  entityId: string | null;
  cell: [number, number] | null;
  selectedTxId: string | null;
}

export type LayersSlice = Record<LayerName, boolean>;

export interface PolicySlice {
  active: PolicyName;
  loading: boolean;
  available: readonly PolicyName[];
}

export interface RoleSlice {
  active: RoleName;
}

export interface FlagsSlice {
  demoMode: boolean;
  presentationMode: boolean;
  soundMuted: boolean;
  shortcutsOpen: boolean;
  impactOpen: boolean;
  judgeMode: boolean;
  qualityTier: QualityTierName;
}

export interface SentinelStoreState {
  clock: ClockSlice;
  selection: SelectionSlice;
  layers: LayersSlice;
  policy: PolicySlice;
  role: RoleSlice;
  flags: FlagsSlice;

  // Clock / playback actions
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  step: (delta?: number) => void;
  stepBack: () => void;
  setSpeed: (speed: number) => void;
  seek: (tick: number) => void;
  scrub: (tick: number) => void;
  reset: () => void;

  // Selection actions
  selectEntity: (entityId: string | null) => void;
  selectCell: (cell: [number, number] | null) => void;
  selectTx: (txId: string | null) => void;
  clearSelection: () => void;

  // Layer actions
  toggleLayer: (layer: LayerName) => void;
  setLayer: (layer: LayerName, visible: boolean) => void;
  setLayers: (partial: Partial<LayersSlice>) => void;

  // Policy actions
  setPolicy: (name: PolicyName) => Promise<void>;
  cyclePolicy: () => Promise<void>;

  // Role actions
  setRole: (role: RoleName) => void;

  // Flag actions
  setFlag: (flag: FlagName, value: boolean) => void;
  toggleFlag: (flag: FlagName) => void;
  setQualityTier: (tier: QualityTierName) => void;

  // Source lifecycle
  attachSource: (source: SnapshotSource) => Promise<void>;
  clearError: () => void;
}

export interface FrameTimestamps {
  prevAtMs: number;
  currentAtMs: number;
}

export type FrameRefListener = (frame: Snapshot, prevFrame: Snapshot | null) => void;

export interface CreateSentinelStoreOptions {
  initialPolicy?: PolicyName;
  initialRole?: RoleName;
  maxUpdateHz?: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
  sourceFactory?: (policy: PolicyName, targetTick: number) => SnapshotSource;
}
