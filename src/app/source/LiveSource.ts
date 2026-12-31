import type { Snapshot } from '../../api/types';
import type {
  ControlCommand,
  ErrorListener,
  FrameListener,
  LiveEventMessage,
  SnapshotSource,
  SourceError,
  SourceStatus,
  StatusListener,
} from './types';
import { isValidSnapshot } from './validateTape';

export interface LiveSourceOptions {
  url: string;
  reconnect?: boolean;
  initialBackoffMs?: number;
  maxBackoffMs?: number;
  backoffMultiplier?: number;
  maxRetries?: number;
  jitterRatio?: number;
  random?: () => number;
  webSocketFactory?: (url: string) => WebSocket;
  onEvent?: (event: LiveEventMessage) => void;
  onStatus?: StatusListener;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
  /** Skip schema validation on incoming snapshots (use for live backend that sends partial frames). */
  skipValidation?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * WebSocket snapshot source with exponential backoff reconnection.
 * Protocol matches docs/PLAN.md section 5 (WS /ws).
 */
export class LiveSource implements SnapshotSource {
  readonly mode = 'live' as const;

  private readonly url: string;
  private readonly reconnect: boolean;
  private readonly initialBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly backoffMultiplier: number;
  private readonly maxRetries: number;
  private readonly jitterRatio: number;
  private readonly random: () => number;
  private readonly webSocketFactory: (url: string) => WebSocket;
  private readonly onEvent?: (event: LiveEventMessage) => void;
  private readonly skipValidation: boolean;
  private readonly setTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  private readonly clearTimer: (id: ReturnType<typeof setTimeout>) => void;

  private readonly frameListeners = new Set<FrameListener>();
  private readonly statusListeners = new Set<StatusListener>();
  private readonly errorListeners = new Set<ErrorListener>();

  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private status: SourceStatus = 'idle';
  private error: SourceError | null = null;
  private closed = false;

  constructor(options: LiveSourceOptions) {
    this.url = options.url;
    this.reconnect = options.reconnect ?? true;
    this.initialBackoffMs = options.initialBackoffMs ?? 500;
    this.maxBackoffMs = options.maxBackoffMs ?? 16_000;
    this.backoffMultiplier = options.backoffMultiplier ?? 2;
    this.maxRetries = options.maxRetries ?? Number.POSITIVE_INFINITY;
    this.jitterRatio = options.jitterRatio ?? 0;
    this.random = options.random ?? (() => 0.5);
    this.webSocketFactory = options.webSocketFactory ?? ((url) => new WebSocket(url));
    this.onEvent = options.onEvent;
    this.skipValidation = options.skipValidation ?? false;
    this.setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
    if (options.onStatus) {
      this.statusListeners.add(options.onStatus);
    }
  }

  async connect(): Promise<void> {
    if (this.closed) {
      throw new Error('LiveSource has already been closed.');
    }
    this.clearReconnectTimer();
    this.setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting', null);
    await this.openSocket();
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

  sendRaw(payload: unknown): void {
    if (this.closed) return;
    if (!this.socket || this.socket.readyState !== 1) return;
    this.socket.send(JSON.stringify(payload));
  }

  control(command: ControlCommand): void {
    if (this.closed) return;
    if (!this.socket || this.socket.readyState !== 1) return;
    this.socket.send(
      JSON.stringify({
        type: 'control',
        payload: {
          action: command.action,
          ...(command.value !== undefined ? { value: command.value } : {}),
        },
      }),
    );
  }

  inject(eventType: string, params: Record<string, unknown>): void {
    if (this.closed) return;
    if (!this.socket || this.socket.readyState !== 1) return;
    this.socket.send(
      JSON.stringify({
        type: 'inject',
        payload: {
          type: eventType,
          params,
        },
      }),
    );
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.clearReconnectTimer();
    if (this.socket) {
      const ws = this.socket;
      this.socket = null;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      if (ws.readyState === 0 || ws.readyState === 1) {
        ws.close(1000, 'Client closed');
      }
    }
    this.setStatus('closed', null);
    this.frameListeners.clear();
    this.statusListeners.clear();
    this.errorListeners.clear();
  }

  getStatus(): SourceStatus {
    return this.status;
  }

  getError(): SourceError | null {
    return this.error;
  }

  getAttempt(): number {
    return this.attempt;
  }

  computeBackoffMs(attemptIndex: number): number {
    const base = Math.min(
      this.maxBackoffMs,
      this.initialBackoffMs * Math.pow(this.backoffMultiplier, Math.max(0, attemptIndex)),
    );
    if (this.jitterRatio <= 0) return Math.round(base);
    const jitterSpan = base * this.jitterRatio;
    const offset = (this.random() * 2 - 1) * jitterSpan;
    return Math.max(0, Math.round(base + offset));
  }

  private openSocket(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      let ws: WebSocket;
      try {
        ws = this.webSocketFactory(this.url);
      } catch (err) {
        const sourceError: SourceError = {
          code: 'NETWORK_ERROR',
          message: `Failed to create WebSocket for "${this.url}": ${err instanceof Error ? err.message : String(err)}`,
        };
        this.emitError(sourceError);
        this.setStatus('error', sourceError);
        reject(new Error(sourceError.message));
        return;
      }

      this.socket = ws;

      ws.onopen = () => {
        if (this.closed || this.socket !== ws) return;
        this.attempt = 0;
        this.setStatus('ready', null);
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onmessage = (event: MessageEvent) => {
        if (this.closed || this.socket !== ws) return;
        this.handleMessage(event.data);
      };

      ws.onerror = () => {
        if (this.closed || this.socket !== ws) return;
        const sourceError: SourceError = {
          code: 'NETWORK_ERROR',
          message: `WebSocket error on "${this.url}".`,
        };
        this.emitError(sourceError);
        if (!settled) {
          settled = true;
          reject(new Error(sourceError.message));
        }
      };

      ws.onclose = () => {
        if (this.closed || this.socket !== ws) return;
        this.socket = null;
        if (!settled) {
          settled = true;
          reject(new Error(`WebSocket closed before opening for "${this.url}".`));
        }
        this.scheduleReconnect();
      };
    });
  }

  private handleMessage(rawData: unknown): void {
    if (typeof rawData !== 'string') {
      this.emitError({
        code: 'INVALID_SHAPE',
        message: 'Expected JSON text message from WebSocket.',
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch (err) {
      this.emitError({
        code: 'PARSE_FAILED',
        message: `Invalid WebSocket JSON payload: ${err instanceof Error ? err.message : String(err)}`,
      });
      return;
    }

    if (!isRecord(parsed) || typeof parsed.type !== 'string') {
      this.emitError({
        code: 'INVALID_SHAPE',
        message: 'WebSocket message must be an object with a string "type" field.',
      });
      return;
    }

    if (parsed.type === 'snapshot') {
      // Accept both `payload` (fake server / legacy) and `data` (real backend).
      const snap = parsed.payload ?? parsed.data;
      if (!this.skipValidation && !isValidSnapshot(snap)) {
        this.emitError({
          code: 'INVALID_SHAPE',
          message: 'WebSocket snapshot payload failed schema validation.',
        });
        return;
      }
      for (const listener of this.frameListeners) {
        listener(snap as Snapshot);
      }
      return;
    }

    const eventPayload = parsed.payload ?? parsed.data;
    if (parsed.type === 'event' && isRecord(eventPayload)) {
      this.onEvent?.({
        type: typeof eventPayload.type === 'string' ? eventPayload.type : 'event',
        payload: eventPayload,
      });
    }
  }

  private scheduleReconnect(): void {
    if (this.closed) return;
    if (!this.reconnect) {
      this.setStatus('closed', null);
      return;
    }
    if (this.attempt >= this.maxRetries) {
      const sourceError: SourceError = {
        code: 'NETWORK_ERROR',
        message: `WebSocket failed after ${this.attempt} reconnect attempt(s).`,
      };
      this.setStatus('error', sourceError);
      this.emitError(sourceError);
      return;
    }

    const delayMs = this.computeBackoffMs(this.attempt);
    this.attempt += 1;
    this.setStatus('reconnecting', null);

    this.reconnectTimer = this.setTimer(() => {
      this.reconnectTimer = null;
      if (this.closed) return;
      void this.openSocket().catch(() => {
        // Error and close handlers drive retries.
      });
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      this.clearTimer(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setStatus(status: SourceStatus, error: SourceError | null): void {
    this.status = status;
    this.error = error;
    for (const listener of this.statusListeners) {
      listener(status, error);
    }
  }

  private emitError(error: SourceError): void {
    for (const listener of this.errorListeners) {
      listener(error);
    }
  }
}
