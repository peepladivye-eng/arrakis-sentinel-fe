import type { Snapshot, Tape, TapeMeta } from '../../api/types';
import { runtimeConfig } from '../../config/runtime.config';
import type {
  ControlCommand,
  ErrorListener,
  FrameListener,
  SnapshotSource,
  SourceError,
  SourceStatus,
  StatusListener,
  TapeBounds,
} from './types';
import { decompressGzip, TapeValidationError, toSourceError } from './tapeError';
import { validateTape } from './validateTape';

const MIN_SPEED = 0.25;
const MAX_SPEED = 16;

export interface TapeSourceResolveContext {
  fetchImpl: typeof fetch;
  signal: AbortSignal;
}

export interface TapeSourceOptions {
  url: string;
  expectedContractVersion?: string;
  baseTickIntervalMs?: number;
  fetchImpl?: typeof fetch;
  autoPlay?: boolean;
  initialTick?: number;
  loop?: boolean;
  onStatus?: StatusListener;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
  /**
   * Optional hook that replaces the default fetch -> decompress -> parse -> validate
   * acquisition chain (docs/CONTRACT.md section 4). Used by the dual-feed backend
   * source; all playback logic below is shared with the single-tape path.
   */
  resolveTape?: (context: TapeSourceResolveContext) => Promise<Tape>;
}

/**
 * Replays a recorded gzipped tape over the SnapshotSource interface.
 * Uses DecompressionStream('gzip') and strict contract validation.
 */
export class TapeSource implements SnapshotSource {
  readonly mode = 'tape' as const;

  private readonly url: string;
  private readonly expectedContractVersion: string;
  private readonly baseTickIntervalMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly autoPlay: boolean;
  private readonly initialTick: number | undefined;
  private readonly loop: boolean;
  private readonly resolveTape:
    | ((context: TapeSourceResolveContext) => Promise<Tape>)
    | undefined;
  private readonly setTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  private readonly clearTimer: (id: ReturnType<typeof setTimeout>) => void;

  private readonly frameListeners = new Set<FrameListener>();
  private readonly statusListeners = new Set<StatusListener>();
  private readonly errorListeners = new Set<ErrorListener>();

  private tape: Tape | null = null;
  private tickToIndex = new Map<number, number>();
  private currentIndex = 0;
  private playing = false;
  private speed = 1;
  private status: SourceStatus = 'idle';
  private error: SourceError | null = null;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private abortController: AbortController | null = null;
  private closed = false;

  constructor(options: TapeSourceOptions) {
    this.url = options.url;
    this.expectedContractVersion =
      options.expectedContractVersion ?? runtimeConfig.contractVersion;
    this.baseTickIntervalMs = options.baseTickIntervalMs ?? runtimeConfig.mockTickIntervalMs;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.autoPlay = options.autoPlay ?? false;
    this.initialTick = options.initialTick;
    this.loop = options.loop ?? false;
    this.resolveTape = options.resolveTape;
    this.setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
    if (options.onStatus) {
      this.statusListeners.add(options.onStatus);
    }
  }

  private async acquireTape(): Promise<Tape> {
    if (this.resolveTape) {
      return this.resolveTape({
        fetchImpl: this.fetchImpl,
        signal: this.abortController?.signal ?? new AbortController().signal,
      });
    }

    let response: Response;
    try {
      response = await this.fetchImpl(this.url, {
        signal: this.abortController?.signal,
      });
    } catch (err) {
      const sourceError = toSourceError(err, 'FETCH_FAILED');
      this.fail(sourceError);
      throw new TapeValidationError(
        'FETCH_FAILED',
        `Failed to fetch tape "${this.url}": ${sourceError.message}`,
      );
    }

    if (!response.ok) {
      const validationError = new TapeValidationError(
        'FETCH_FAILED',
        `Failed to fetch tape "${this.url}": HTTP ${response.status} ${response.statusText}`.trim(),
      );
      this.fail(validationError.toSourceError());
      throw validationError;
    }

    let rawBytes: ArrayBuffer;
    try {
      rawBytes = await response.arrayBuffer();
    } catch (err) {
      const validationError = new TapeValidationError(
        'FETCH_FAILED',
        `Failed to read tape body: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.fail(validationError.toSourceError());
      throw validationError;
    }

    let jsonText: string;
    const contentEncoding = response.headers.get('content-encoding')?.toLowerCase() ?? '';
    const bytes = new Uint8Array(rawBytes);
    const hasGzipMagic = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

    try {
      if (contentEncoding.includes('gzip') && !hasGzipMagic) {
        jsonText = new TextDecoder().decode(bytes);
      } else {
        jsonText = await decompressGzip(bytes);
      }
    } catch (err) {
      if (err instanceof TapeValidationError) {
        this.fail(err.toSourceError());
        throw err;
      }
      const sourceError = toSourceError(err, 'DECOMPRESS_FAILED');
      this.fail(sourceError);
      throw err;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      const validationError = new TapeValidationError(
        'PARSE_FAILED',
        `Invalid tape JSON: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.fail(validationError.toSourceError());
      throw validationError;
    }

    return validateTape(parsed, this.expectedContractVersion);
  }

  async connect(): Promise<void> {
    if (this.closed) {
      throw new TapeValidationError('CLOSED', 'TapeSource has already been closed.');
    }

    this.stopTimer();
    this.abortController?.abort();
    this.abortController = new AbortController();
    this.setStatus('loading', null);

    let validated: Tape;
    try {
      validated = await this.acquireTape();
    } catch (err) {
      if (this.closed) return;
      if (this.status !== 'error') {
        const sourceError =
          err instanceof TapeValidationError
            ? err.toSourceError()
            : toSourceError(err, 'INVALID_SHAPE');
        this.fail(sourceError);
      }
      throw err;
    }

    if (this.closed) return;

    this.tape = validated;
    this.tickToIndex.clear();
    validated.frames.forEach((frame, index) => {
      this.tickToIndex.set(frame.tick, index);
    });

    this.currentIndex =
      this.initialTick !== undefined ? this.resolveTickIndex(this.initialTick) : 0;
    this.setStatus('ready', null);
    this.emitCurrentFrame();

    if (this.autoPlay) {
      this.startPlayback();
    }
  }

  onFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener);
    return () => {
      this.frameListeners.delete(listener);
    };
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  onError(listener: ErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  control(command: ControlCommand): void {
    if (this.closed || !this.tape) return;

    switch (command.action) {
      case 'play': {
        this.startPlayback();
        break;
      }
      case 'pause': {
        this.pausePlayback();
        break;
      }
      case 'step': {
        this.pausePlayback();
        const rawDelta =
          typeof command.value === 'number' && Number.isFinite(command.value)
            ? Math.trunc(command.value)
            : 1;
        this.setIndex(this.currentIndex + rawDelta);
        this.emitCurrentFrame();
        break;
      }
      case 'step_back': {
        this.pausePlayback();
        const magnitude =
          typeof command.value === 'number' && Number.isFinite(command.value)
            ? Math.max(1, Math.abs(Math.trunc(command.value)))
            : 1;
        this.setIndex(this.currentIndex - magnitude);
        this.emitCurrentFrame();
        break;
      }
      case 'speed': {
        if (
          typeof command.value === 'number' &&
          Number.isFinite(command.value) &&
          command.value > 0
        ) {
          this.speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, command.value));
          if (this.playing) {
            this.stopTimer();
            this.scheduleNextTick();
          }
        }
        break;
      }
      case 'scrub':
      case 'seek': {
        if (typeof command.value === 'number' && Number.isFinite(command.value)) {
          this.currentIndex = this.resolveTickIndex(command.value);
          this.emitCurrentFrame();
        }
        break;
      }
      case 'reset': {
        this.pausePlayback();
        this.currentIndex = 0;
        this.emitCurrentFrame();
        break;
      }
      case 'set_policy':
      case 'set_seed': {
        // Policy reloads are orchestrated by the store so the new tape seeks to the same tick.
        break;
      }
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.playing = false;
    this.stopTimer();
    this.abortController?.abort();
    this.abortController = null;
    this.setStatus('closed', null);
    this.frameListeners.clear();
    this.statusListeners.clear();
    this.errorListeners.clear();
  }

  getBounds(): TapeBounds | null {
    if (!this.tape || this.tape.frames.length === 0) return null;
    const first = this.tape.frames[0];
    const last = this.tape.frames[this.tape.frames.length - 1];
    if (!first || !last) return null;
    return {
      meta: this.tape.meta,
      totalTicks: this.tape.frames.length,
      minTick: first.tick,
      maxTick: last.tick,
      policy: this.tape.meta.policy,
    };
  }

  getMeta(): TapeMeta | null {
    return this.tape?.meta ?? null;
  }

  getWorld(): Record<string, unknown> | null {
    return this.tape?.world ?? null;
  }

  getFrames(): readonly Snapshot[] {
    return this.tape?.frames ?? [];
  }

  getStatus(): SourceStatus {
    return this.status;
  }

  getError(): SourceError | null {
    return this.error;
  }

  getIndex(): number {
    return this.currentIndex;
  }

  getCurrentTick(): number {
    return this.tape?.frames[this.currentIndex]?.tick ?? 0;
  }

  getTotalFrames(): number {
    return this.tape?.frames.length ?? 0;
  }

  getSpeed(): number {
    return this.speed;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getFrame(tick?: number): Snapshot | null {
    if (!this.tape) return null;
    if (tick === undefined) {
      return this.tape.frames[this.currentIndex] ?? null;
    }
    const index = this.tickToIndex.get(tick);
    if (index === undefined) return null;
    return this.tape.frames[index] ?? null;
  }

  private resolveTickIndex(targetTick: number): number {
    if (!this.tape || this.tape.frames.length === 0) return 0;
    const exact = this.tickToIndex.get(targetTick);
    if (exact !== undefined) return exact;

    const frames = this.tape.frames;
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < frames.length; i += 1) {
      const frame = frames[i];
      if (!frame) continue;
      const dist = Math.abs(frame.tick - targetTick);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIndex = i;
      }
    }
    return bestIndex;
  }

  private setIndex(nextIndex: number): void {
    if (!this.tape) return;
    const maxIndex = Math.max(0, this.tape.frames.length - 1);
    this.currentIndex = Math.min(maxIndex, Math.max(0, nextIndex));
  }

  private startPlayback(): void {
    if (!this.tape || this.playing || this.closed) return;
    const maxIndex = this.tape.frames.length - 1;
    if (this.currentIndex >= maxIndex && !this.loop) {
      return;
    }
    this.playing = true;
    this.scheduleNextTick();
  }

  private pausePlayback(): void {
    this.playing = false;
    this.stopTimer();
  }

  private scheduleNextTick(): void {
    if (!this.playing || this.closed) return;
    const intervalMs = this.baseTickIntervalMs / this.speed;
    this.timerId = this.setTimer(() => {
      this.timerId = null;
      this.advanceOneFrame();
    }, intervalMs);
  }

  private advanceOneFrame(): void {
    if (!this.tape || !this.playing || this.closed) return;
    const maxIndex = this.tape.frames.length - 1;
    if (this.currentIndex >= maxIndex) {
      if (this.loop) {
        this.currentIndex = 0;
      } else {
        this.playing = false;
        return;
      }
    } else {
      this.currentIndex += 1;
    }

    this.emitCurrentFrame();

    if (this.currentIndex >= maxIndex && !this.loop) {
      this.playing = false;
      return;
    }
    this.scheduleNextTick();
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      this.clearTimer(this.timerId);
      this.timerId = null;
    }
  }

  private emitCurrentFrame(): void {
    const frame = this.tape?.frames[this.currentIndex];
    if (!frame) return;
    for (const listener of this.frameListeners) {
      listener(frame);
    }
  }

  private setStatus(status: SourceStatus, error: SourceError | null): void {
    this.status = status;
    this.error = error;
    for (const listener of this.statusListeners) {
      listener(status, error);
    }
  }

  private fail(error: SourceError): void {
    this.playing = false;
    this.stopTimer();
    this.setStatus('error', error);
    for (const listener of this.errorListeners) {
      listener(error);
    }
  }
}

