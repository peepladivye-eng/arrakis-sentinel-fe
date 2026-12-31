/**
 * LiveBackendSource â€“ joins the world-service WebSocket (:8001/ws) and the
 * integrity-service WebSocket (:8002/ws) into a single merged Snapshot stream.
 *
 * The world snapshot is the primary stream.  When an integrity frame arrives
 * it is merged with the last world frame using the same logic as joinFrames()
 * in backendTapes.ts (trust overlay + integrity KPIs + flagged_tx + ledger).
 * Either stream alone can produce a frame; the merge is best-effort.
 */
import type { Block, EntityBase, PolicyName, Snapshot, TapeMeta } from '../../api/types';
import { backendConfig } from '../../config/backend.config';
import { LiveSource, type LiveSourceOptions } from './LiveSource';
import type {
  ControlCommand,
  ErrorListener,
  FrameListener,
  SnapshotSource,
  SourceError,
  SourceStatus,
  StatusListener,
} from './types';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asNumber(v: unknown): number {
  return typeof v === 'number' ? v : 0;
}

function normalizeWorldFrame(raw: unknown): Snapshot {
  if (!isRecord(raw)) return raw as Snapshot;

  // Zero-fill missing integrity KPIs so the frame always has the full contract shape.
  const rawKpis = isRecord(raw.kpis) ? raw.kpis : {};
  const kpis = {
    ...rawKpis,
    fraud_loss:     rawKpis.fraud_loss     ?? 0,
    flagged:        rawKpis.flagged        ?? 0,
    blocked:        rawKpis.blocked        ?? 0,
    escrow_held:    rawKpis.escrow_held    ?? 0,
    escrow_released:rawKpis.escrow_released?? 0,
    escrow_frozen:  rawKpis.escrow_frozen  ?? 0,
  };

  // Fix shipments: Pydantic serialises the `from` alias as `from_` in some versions
  const shipments = Array.isArray(raw.shipments)
    ? raw.shipments.map((s) => {
        if (!isRecord(s)) return s;
        // from_ is the Python field name; `from` is the alias the frontend expects
        if ('from_' in s && !('from' in s)) {
          return { ...s, from: s['from_'] };
        }
        return s;
      })
    : [];

  // World frames don't carry integrity fields â€” add defaults so the store accepts them
  return {
    ...(raw as Record<string, unknown>),
    kpis,
    shipments,
    flagged_tx: Array.isArray(raw.flagged_tx) ? raw.flagged_tx : [],
    ledger_head: isRecord(raw.ledger_head)
      ? raw.ledger_head
      : { index: 0, hash: 'live', ok: true, first_bad: null },
    chain: Array.isArray(raw.chain) ? raw.chain : [],
  } as unknown as Snapshot;
}

function mergeIntegrity(
  world: Snapshot,
  integrity: Record<string, unknown> | null,
): Snapshot {
  if (!integrity) return world;

  // Overlay trust/status from integrity entities
  const overlayMap = new Map<string, { trust: number; status: EntityBase['status'] }>();
  if (Array.isArray(integrity.entities)) {
    for (const e of integrity.entities) {
      if (isRecord(e) && typeof e.id === 'string') {
        overlayMap.set(e.id, {
          trust: asNumber(e.trust),
          status: (e.status as EntityBase['status']) ?? 'ok',
        });
      }
    }
  }

  const entities: EntityBase[] = world.entities.map((entity) => {
    const overlay = overlayMap.get(entity.id);
    if (!overlay) return entity;
    if (entity.status === 'lost' || entity.status === 'offline') return entity;
    return { ...entity, trust: overlay.trust, status: overlay.status };
  });

  // Merge integrity KPIs
  const integrityKpis = isRecord(integrity.kpis)
    ? {
        fraud_loss: asNumber(integrity.kpis.fraud_loss),
        flagged: asNumber(integrity.kpis.flagged),
        blocked: asNumber(integrity.kpis.blocked),
        escrow_held: asNumber(integrity.kpis.escrow_held),
        escrow_released: asNumber(integrity.kpis.escrow_released),
        escrow_frozen: asNumber(integrity.kpis.escrow_frozen),
      }
    : {};

  // Merge alerts â€” integrity alerts first, dedup by id
  const seenIds = new Set<string>();
  const integrityAlerts = Array.isArray(integrity.alerts)
    ? (integrity.alerts as Snapshot['alerts'])
    : [];
  const alerts = [...integrityAlerts, ...world.alerts].filter((a) => {
    if (seenIds.has(a.id)) return false;
    seenIds.add(a.id);
    return true;
  });

  return {
    ...world,
    entities,
    kpis: { ...world.kpis, ...integrityKpis },
    alerts,
    flagged_tx: Array.isArray(integrity.flagged_tx)
      ? (integrity.flagged_tx as Snapshot['flagged_tx'])
      : world.flagged_tx,
    ledger_head: isRecord(integrity.ledger_head)
      ? (integrity.ledger_head as unknown as Snapshot['ledger_head'])
      : world.ledger_head,
    chain: Array.isArray(integrity.chain)
      ? (integrity.chain as Block[])
      : world.chain,
  };
}

export interface LiveBackendSourceOptions {
  worldWsUrl?: string;
  integrityWsUrl?: string;
  liveSourceOptions?: Partial<LiveSourceOptions>;
}

/**
 * Joins world WS + integrity WS into one merged SnapshotSource.
 * The world stream drives frames; integrity overlays are applied best-effort.
 */
export class LiveBackendSource implements SnapshotSource {
  readonly mode = 'live' as const;

  private readonly worldSource: LiveSource;
  private readonly integritySource: LiveSource;

  private lastIntegrityFrame: Record<string, unknown> | null = null;
  private lastWorldFrame: Snapshot | null = null;
  private worldStatic: Record<string, unknown> | null = null;
  private readonly frameBuffer: Snapshot[] = [];

  private readonly frameListeners = new Set<FrameListener>();
  private readonly statusListeners = new Set<StatusListener>();
  private readonly errorListeners = new Set<ErrorListener>();

  private worldStatus: SourceStatus = 'idle';
  private worldError: SourceError | null = null;

  constructor(options: LiveBackendSourceOptions = {}) {
    const wsOpts = options.liveSourceOptions ?? {};

    this.worldSource = new LiveSource({
      ...wsOpts,
      url: options.worldWsUrl ?? backendConfig.worldWsUrl,
      skipValidation: true,
      onStatus: (s, e) => {
        this.worldStatus = s;
        this.worldError = e;
        for (const l of this.statusListeners) l(s, e);
      },
    });

    this.integritySource = new LiveSource({
      ...wsOpts,
      url: options.integrityWsUrl ?? backendConfig.integrityWsUrl,
      skipValidation: true,
      // Integrity connection failures are non-fatal â€” world stream still works.
      onStatus: () => { /* ignore integrity status changes */ },
    });

    // World frames are primary
    this.worldSource.onFrame((raw) => {
      const snapshot = normalizeWorldFrame(raw);
      this.lastWorldFrame = snapshot;
      const merged = mergeIntegrity(snapshot, this.lastIntegrityFrame);
      this.frameBuffer.push(merged);
      for (const l of this.frameListeners) l(merged);
    });

    // Integrity frames re-merge with the last world frame
    this.integritySource.onFrame((raw) => {
      this.lastIntegrityFrame = raw as unknown as Record<string, unknown>;
      if (this.lastWorldFrame) {
        const merged = mergeIntegrity(this.lastWorldFrame, this.lastIntegrityFrame);
        for (const l of this.frameListeners) l(merged);
      }
    });

    this.worldSource.onError((e) => {
      for (const l of this.errorListeners) l(e);
    });
  }

  async connect(): Promise<void> {
    // Fetch world static data (terrain grids, roster) via REST
    try {
      const worldRestUrl = backendConfig.worldRestUrl;
      const res = await fetch(`${worldRestUrl}/api/world`);
      if (res.ok) {
        this.worldStatic = await res.json() as Record<string, unknown>;
      }
    } catch {
      // Non-fatal â€” terrain falls back to seeded grids
    }

    // Connect both WebSockets; integrity failure is non-fatal
    await Promise.allSettled([
      this.worldSource.connect(),
      this.integritySource.connect(),
    ]);
    if (this.worldStatus === 'error') {
      throw new Error(this.worldError?.message ?? 'World service connection failed');
    }
  }

  onFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener);
    return () => { this.frameListeners.delete(listener); };
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => { this.statusListeners.delete(listener); };
  }

  onError(listener: ErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => { this.errorListeners.delete(listener); };
  }

  /** Send control commands to the world service (flat format expected by backend). */
  control(command: ControlCommand): void {
    // Map frontend control actions to the backend's supported action names.
    // Backend supports: play, pause, step, speed, reset, set_policy, set_seed, seek
    let action = command.action;
    let value = command.value;

    if (action === 'step_back') {
      // Backend has no step_back; seek to previous tick instead.
      const currentTick = this.lastWorldFrame?.tick ?? 0;
      action = 'seek';
      value = Math.max(0, currentTick - 1);
    } else if (action === 'scrub') {
      action = 'seek';
    } else if (action === 'set_policy') {
      // Policy changes go through the backend's set_policy action.
      // The store will also create a new source; we just forward the command here.
    }

    this.worldSource.sendRaw({
      type: 'control',
      action,
      ...(value !== undefined ? { value } : {}),
    });
  }

  /** Inject events into the world service. */
  inject(eventType: string, params: Record<string, unknown>): void {
    this.worldSource.sendRaw({
      type: 'inject',
      event: eventType,
      params,
    });
  }

  getBounds() {
    if (!this.lastWorldFrame) return null;
    const tick = this.lastWorldFrame.tick;
    const meta = this.getMeta();
    if (!meta) return null;
    return {
      meta,
      totalTicks: tick,
      minTick: 0,
      maxTick: tick,
      policy: this.lastWorldFrame.policy as PolicyName,
    };
  }

  getMeta(): TapeMeta | null {
    if (!this.lastWorldFrame) return null;
    return {
      seed: this.lastWorldFrame.seed,
      policy: this.lastWorldFrame.policy as PolicyName,
      ticks: this.lastWorldFrame.tick,
      tape_hash: 'live',
      service: 'world',
    };
  }

  getWorld(): Record<string, unknown> | null {
    return this.worldStatic;
  }

  getFrames(): readonly Snapshot[] {
    return this.frameBuffer;
  }

  getStatus(): SourceStatus {
    return this.worldStatus;
  }

  getError(): SourceError | null {
    return this.worldError;
  }

  close(): void {
    this.worldSource.close();
    this.integritySource.close();
    this.frameListeners.clear();
    this.statusListeners.clear();
    this.errorListeners.clear();
  }
}

/** Singleton factory used by createConnectRuntime. */
export function createLiveBackendSource(options?: LiveBackendSourceOptions): LiveBackendSource {
  return new LiveBackendSource(options);
}

