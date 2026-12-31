import type { PolicyName, Snapshot, TapeMeta } from '../../api/types';

export type SourceMode = 'tape' | 'live';

export type SourceStatus =
  | 'idle'
  | 'connecting'
  | 'loading'
  | 'ready'
  | 'reconnecting'
  | 'error'
  | 'closed';

export type ControlAction =
  | 'play'
  | 'pause'
  | 'step'
  | 'step_back'
  | 'speed'
  | 'scrub'
  | 'seek'
  | 'reset'
  | 'set_policy'
  | 'set_seed';

export interface ControlCommand {
  action: ControlAction;
  value?: number | string;
}

export type SourceErrorCode =
  | 'FETCH_FAILED'
  | 'DECOMPRESS_FAILED'
  | 'PARSE_FAILED'
  | 'INVALID_SHAPE'
  | 'VERSION_MISMATCH'
  | 'EMPTY_TAPE'
  | 'NETWORK_ERROR'
  | 'CLOSED';

export interface SourceError {
  code: SourceErrorCode;
  message: string;
  path?: string;
  tapeVersion?: string;
  expectedMajor?: number;
}

export type FrameListener = (frame: Snapshot) => void;
export type StatusListener = (status: SourceStatus, error: SourceError | null) => void;
export type ErrorListener = (error: SourceError) => void;

export interface LiveEventMessage {
  type: string;
  payload: Record<string, unknown>;
}

export interface TapeBounds {
  meta: TapeMeta;
  totalTicks: number;
  minTick: number;
  maxTick: number;
  policy: PolicyName;
}

/**
 * Unified snapshot stream contract implemented by TapeSource and LiveSource.
 * Core shape: { connect, onFrame, control, close } (docs/PLAN.md section 5).
 */
export interface SnapshotSource {
  readonly mode: SourceMode;
  connect(): Promise<void>;
  onFrame(listener: FrameListener): () => void;
  control(command: ControlCommand): void;
  inject?(eventType: string, params: Record<string, unknown>): void;
  close(): void;
  onStatus?(listener: StatusListener): () => void;
  onError?(listener: ErrorListener): () => void;
  getBounds?(): TapeBounds | null;
  getMeta?(): TapeMeta | null;
  getWorld?(): Record<string, unknown> | null;
  getFrames?(): readonly Snapshot[];
  getStatus?(): SourceStatus;
  getError?(): SourceError | null;
}
