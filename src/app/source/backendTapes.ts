import type { Block, EntityBase, PolicyName, Snapshot, Tape, TapeMeta } from '../../api/types';
import { runtimeConfig } from '../../config/runtime.config';
import { TapeSource, type TapeSourceOptions } from './TapeSource';
import {
  ASSUMPTION_KEYS,
  INTEGRITY_KPI_KEYS,
  SOLARI_KPI_KEYS,
  VALID_INTEGRITY_STATUSES,
  WORLD_KPI_KEYS,
  failAt,
  isFiniteNumber,
  isPolicyName,
  isRecord,
  validateAlertAt,
  validateBlockAt,
  validateFlaggedTxAt,
  validateJoinedFrameAt,
  validateNumericKeysAt,
  validateWorldStaticAt,
} from './joinedFrame';
import { TapeValidationError, decompressGzip } from './tapeError';
import { checkContractVersion } from './validateTape';

export interface WorldBackendTape {
  meta: Record<string, unknown>;
  world: Record<string, unknown>;
  frames: Array<Record<string, unknown>>;
}

export interface IntegrityBackendTape {
  meta: Record<string, unknown>;
  frames: Array<Record<string, unknown>>;
}

export function buildBackendWorldTapeUrl(policy: PolicyName): string {
  return `${runtimeConfig.tapesPath}/world-${policy}${runtimeConfig.backendTapeSuffix}`;
}

export function buildBackendIntegrityTapeUrl(policy: PolicyName): string {
  return `${runtimeConfig.tapesPath}/${runtimeConfig.integrityTapePrefix}${policy}${runtimeConfig.backendTapeSuffix}`;
}

async function fetchTapeBytes(
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await fetchImpl(url, signal ? { signal } : undefined);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new TapeValidationError('FETCH_FAILED', `Failed to fetch tape "${url}": ${detail}`);
  }
  if (!response.ok) {
    throw new TapeValidationError(
      'FETCH_FAILED',
      `Failed to fetch tape "${url}": HTTP ${response.status} ${response.statusText}`.trim(),
    );
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

async function fetchAndParseTape(
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<unknown> {
  const bytes = await fetchTapeBytes(url, fetchImpl, signal);
  let jsonText: string;
  try {
    jsonText = await decompressGzip(bytes);
  } catch (err) {
    if (err instanceof TapeValidationError) throw err;
    const detail = err instanceof Error ? err.message : String(err);
    throw new TapeValidationError('DECOMPRESS_FAILED', `Failed to decompress tape "${url}": ${detail}`);
  }
  try {
    return JSON.parse(jsonText) as unknown;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new TapeValidationError('PARSE_FAILED', `Invalid tape JSON for "${url}": ${detail}`);
  }
}

function validateMetaAt(
  raw: unknown,
  expectedService: 'world' | 'integrity',
): Record<string, unknown> {
  if (!isRecord(raw)) failAt('meta', 'expected an object.');
  if (raw.service !== expectedService) {
    failAt('meta.service', `expected "${expectedService}", received "${String(raw.service)}".`);
  }
  checkContractVersion(raw, runtimeConfig.contractVersion);
  if (!Number.isInteger(raw.seed)) failAt('meta.seed', 'expected an integer.');
  if (!isPolicyName(raw.policy)) failAt('meta.policy', 'unsupported policy.');
  if (typeof raw.ticks !== 'number' || !Number.isInteger(raw.ticks) || raw.ticks < 0) {
    failAt('meta.ticks', 'expected a non-negative integer.');
  }
  if (expectedService === 'world') {
    if (typeof raw.tape_hash !== 'string' || raw.tape_hash.length === 0) {
      failAt('meta.tape_hash', 'expected a non-empty string.');
    }
  } else if (raw.tape_hash !== undefined && typeof raw.tape_hash !== 'string') {
    failAt('meta.tape_hash', 'expected a string.');
  }
  return raw;
}

function validateTickCoverage(frames: ReadonlyArray<Record<string, unknown>>, ticks: number, label: string): void {
  if (frames.length === 0) {
    throw new TapeValidationError('EMPTY_TAPE', `${label} tape contains zero frames.`);
  }
  if (frames.length !== ticks) {
    failAt('meta.ticks', `${label} tape meta.ticks (${ticks}) does not match frames.length (${frames.length}).`);
  }
  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i];
    const expected = i + 1;
    const actual = frame?.tick;
    if (typeof actual !== 'number' || !Number.isInteger(actual) || actual !== expected) {
      failAt(`frames[${i}].tick`, `expected tick ${expected} (contiguous 1-based coverage), received "${String(actual)}".`);
    }
  }
}


function validateWorldFrameAt(raw: unknown, prefix: string): void {
  if (!isRecord(raw)) failAt(prefix, 'expected a Snapshot object.');
  validateJoinedFrameAt(
    {
      tick: raw.tick,
      sim_time: raw.sim_time,
      speed: raw.speed,
      policy: raw.policy,
      seed: raw.seed,
      risk_b64: raw.risk_b64,
      risk_hi_b64: raw.risk_hi_b64,
      storm_b64: raw.storm_b64,
      entities: raw.entities,
      hotspots: raw.hotspots,
      shipments: raw.shipments,
      alerts: raw.alerts,
      kpis: { ...pickKeys(raw.kpis, WORLD_KPI_KEYS), ...zeroKeys(INTEGRITY_KPI_KEYS) },
      kpis_solari: pickKeys(raw.kpis_solari, SOLARI_KPI_KEYS),
      active_events: raw.active_events,
      worm_events: raw.worm_events,
      storms: raw.storms,
      thumpers: raw.thumpers,
      rescue: raw.rescue,
      pareto: raw.pareto,
      imputed_cells: raw.imputed_cells,
      sensor_sites: raw.sensor_sites,
      assumptions: pickKeys(raw.assumptions, ASSUMPTION_KEYS),
      model: raw.model,
      flagged_tx: [],
      ledger_head: { index: 0, hash: 'world', ok: true, first_bad: null },
      chain: [],
      preset: raw.preset,
    },
    prefix,
  );
}

function pickKeys(raw: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!isRecord(raw)) failAt('kpis', 'expected an object.');
  const out: Record<string, unknown> = {};
  for (const key of keys) out[key] = raw[key];
  return out;
}

function zeroKeys(keys: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of keys) out[key] = 0;
  return out;
}

export function validateWorldTape(raw: unknown): WorldBackendTape {
  if (!isRecord(raw)) failAt('root', 'expected an object.');
  const meta = validateMetaAt(raw.meta, 'world');
  validateWorldStaticAt(raw.world);
  if (!Array.isArray(raw.frames)) failAt('frames', 'expected an array.');
  const frames = raw.frames as Array<Record<string, unknown>>;
  validateTickCoverage(frames, meta.ticks as number, 'world');
  for (let i = 0; i < frames.length; i += 1) {
    validateWorldFrameAt(frames[i], `frames[${i}]`);
  }
  return { meta, world: raw.world as Record<string, unknown>, frames };
}

function validateIntegrityFrameAt(raw: unknown, prefix: string): void {
  if (!isRecord(raw)) failAt(prefix, 'expected an integrity frame object.');
  if (!Number.isInteger(raw.tick)) failAt(`${prefix}.tick`, 'expected an integer.');
  if (!Array.isArray(raw.entities)) failAt(`${prefix}.entities`, 'expected an array.');
  for (let i = 0; i < raw.entities.length; i += 1) {
    const entity = raw.entities[i];
    const ep = `${prefix}.entities[${i}]`;
    if (!isRecord(entity)) failAt(ep, 'expected an entity object.');
    if (typeof entity.id !== 'string' || entity.id.length === 0) {
      failAt(`${ep}.id`, 'expected a non-empty string.');
    }
    if (!isFiniteNumber(entity.trust)) failAt(`${ep}.trust`, 'expected a finite number.');
    if (
      typeof entity.status !== 'string' ||
      !VALID_INTEGRITY_STATUSES.has(entity.status)
    ) {
      failAt(`${ep}.status`, `unsupported integrity status "${String(entity.status)}".`);
    }
  }
  if (!Array.isArray(raw.flagged_tx)) failAt(`${prefix}.flagged_tx`, 'expected an array.');
  for (let i = 0; i < raw.flagged_tx.length; i += 1) {
    validateFlaggedTxAt(raw.flagged_tx[i], `${prefix}.flagged_tx[${i}]`);
  }
  if (!Array.isArray(raw.alerts)) failAt(`${prefix}.alerts`, 'expected an array.');
  for (let i = 0; i < raw.alerts.length; i += 1) {
    validateAlertAt(raw.alerts[i], `${prefix}.alerts[${i}]`);
  }
  if (!isRecord(raw.ledger_head)) failAt(`${prefix}.ledger_head`, 'expected an object.');
  const lh = raw.ledger_head;
  if (!Number.isInteger(lh.index)) failAt(`${prefix}.ledger_head.index`, 'expected an integer.');
  if (typeof lh.hash !== 'string') failAt(`${prefix}.ledger_head.hash`, 'expected a string.');
  if (typeof lh.ok !== 'boolean') failAt(`${prefix}.ledger_head.ok`, 'expected a boolean.');
  if (lh.first_bad !== null && !Number.isInteger(lh.first_bad)) {
    failAt(`${prefix}.ledger_head.first_bad`, 'expected an integer or null.');
  }
  const tick = raw.tick as number;
  if ((lh.index as number) !== tick - 1) {
    failAt(
      `${prefix}.ledger_head.index`,
      `expected ledger_head.index ${tick - 1} for tick ${tick}, received "${String(lh.index)}".`,
    );
  }
  if (!Array.isArray(raw.chain)) failAt(`${prefix}.chain`, 'expected an array.');
  let prevIndex = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < raw.chain.length; i += 1) {
    const block = raw.chain[i];
    const bp = `${prefix}.chain[${i}]`;
    validateBlockAt(block, bp);
    const index = (block as Record<string, unknown>).index as number;
    if (index <= prevIndex) failAt(bp, 'expected strictly increasing block indexes.');
    prevIndex = index;
  }
  if (!isRecord(raw.kpis)) failAt(`${prefix}.kpis`, 'expected an object.');
  validateNumericKeysAt(raw.kpis, INTEGRITY_KPI_KEYS, `${prefix}.kpis`);
}

export function validateIntegrityTape(raw: unknown): IntegrityBackendTape {
  if (!isRecord(raw)) failAt('root', 'expected an object.');
  const meta = validateMetaAt(raw.meta, 'integrity');
  if (!Array.isArray(raw.frames)) failAt('frames', 'expected an array.');
  const frames = raw.frames as Array<Record<string, unknown>>;
  validateTickCoverage(frames, meta.ticks as number, 'integrity');
  for (let i = 0; i < frames.length; i += 1) {
    validateIntegrityFrameAt(frames[i], `frames[${i}]`);
  }
  return { meta, frames };
}

interface IntegrityKpis {
  fraud_loss: number;
  flagged: number;
  blocked: number;
  escrow_held: number;
  escrow_released: number;
  escrow_frozen: number;
}

interface IntegrityAlert {
  id: string;
  severity: 'info' | 'warn' | 'critical';
  text: string;
  entity_id: string | null;
  tick: number;
}

function asSnapshot(raw: Record<string, unknown>): Snapshot {
  return raw as unknown as Snapshot;
}

function asNumber(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

function asIntegrityKpis(raw: unknown): IntegrityKpis {
  const rec = isRecord(raw) ? raw : {};
  return {
    fraud_loss: asNumber(rec.fraud_loss),
    flagged: asNumber(rec.flagged),
    blocked: asNumber(rec.blocked),
    escrow_held: asNumber(rec.escrow_held),
    escrow_released: asNumber(rec.escrow_released),
    escrow_frozen: asNumber(rec.escrow_frozen),
  };
}

function asAlerts(raw: unknown): IntegrityAlert[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is IntegrityAlert => isRecord(item));
}

function joinFrames(
  worldFrameRaw: Record<string, unknown>,
  integrityFrameRaw: Record<string, unknown>,
): Snapshot {
  const worldFrame = asSnapshot(worldFrameRaw);
  const integrity = isRecord(integrityFrameRaw) ? integrityFrameRaw : {};
  const integrityEntities = new Map<string, { trust: number; status: 'ok' | 'degraded' | 'quarantined' }>();
  for (const entity of Array.isArray(integrity.entities) ? integrity.entities : []) {
    if (isRecord(entity) && typeof entity.id === 'string') {
      integrityEntities.set(entity.id, {
        trust: asNumber(entity.trust),
        status: entity.status as 'ok' | 'degraded' | 'quarantined',
      });
    }
  }

  const entities: EntityBase[] = worldFrame.entities.map((entity) => {
    const overlay = integrityEntities.get(entity.id);
    if (!overlay) return entity;
    if (entity.status === 'lost' || entity.status === 'offline') return entity;
    return { ...entity, trust: overlay.trust, status: overlay.status };
  });

  const integrityKpis = asIntegrityKpis(integrity.kpis);
  const kpis = { ...worldFrame.kpis, ...integrityKpis };

  const seenAlertIds = new Set<string>();
  const alerts = [
    ...asAlerts(integrity.alerts),
    ...worldFrame.alerts,
  ].filter((alert) => {
    if (seenAlertIds.has(alert.id)) return false;
    seenAlertIds.add(alert.id);
    return true;
  });

  const frame: Snapshot = {
    ...worldFrame,
    entities,
    kpis,
    alerts,
    flagged_tx: (Array.isArray(integrity.flagged_tx)
      ? integrity.flagged_tx
      : []) as Snapshot['flagged_tx'],
    ledger_head: (isRecord(integrity.ledger_head)
      ? integrity.ledger_head
      : worldFrame.ledger_head) as Snapshot['ledger_head'],
    chain: (Array.isArray(integrity.chain) ? integrity.chain : []) as Block[],
  };
  return frame;
}

export function joinBackendTapes(
  worldTape: WorldBackendTape,
  integrityTape: IntegrityBackendTape,
): Tape {
  const worldMeta = worldTape.meta;
  const integrityMeta = integrityTape.meta;
  if (worldMeta.policy !== integrityMeta.policy) {
    failAt(
      'integrity.meta.policy',
      `policy mismatch: world "${String(worldMeta.policy)}" vs integrity "${String(integrityMeta.policy)}".`,
    );
  }
  if (worldMeta.seed !== integrityMeta.seed) {
    failAt(
      'integrity.meta.seed',
      `seed mismatch: world "${String(worldMeta.seed)}" vs integrity "${String(integrityMeta.seed)}".`,
    );
  }
  if (worldMeta.ticks !== integrityMeta.ticks) {
    failAt(
      'integrity.meta.ticks',
      `ticks mismatch: world "${String(worldMeta.ticks)}" vs integrity "${String(integrityMeta.ticks)}".`,
    );
  }

  const frames: Snapshot[] = [];
  for (let i = 0; i < worldTape.frames.length; i += 1) {
    const worldFrame = worldTape.frames[i];
    const integrityFrame = integrityTape.frames[i];
    if (!worldFrame) continue;
    frames.push(joinFrames(worldFrame, integrityFrame ?? {}));
  }

  const meta: TapeMeta = {
    seed: worldMeta.seed as number,
    policy: worldMeta.policy as PolicyName,
    ticks: frames.length,
    tape_hash: worldMeta.tape_hash as string,
    service: 'world',
    ...(typeof worldMeta.scenario === 'string' ? { scenario: worldMeta.scenario } : {}),
    ...(typeof worldMeta.preset === 'string' ? { preset: worldMeta.preset } : {}),
  };

  return { meta, world: worldTape.world, frames };
}

export interface BackendTapeSourceOptions
  extends Omit<TapeSourceOptions, 'url' | 'expectedContractVersion'> {
  policy: PolicyName;
  fetchImpl?: typeof fetch;
  initialTick?: number;
}

export function createBackendTapeSource(
  options: BackendTapeSourceOptions,
): TapeSource {
  const { policy, fetchImpl, initialTick, ...rest } = options;
  const worldUrl = buildBackendWorldTapeUrl(policy);
  const integrityUrl = buildBackendIntegrityTapeUrl(policy);
  const impl: typeof fetch = fetchImpl ?? ((input, init) => fetch(input, init));

  const resolveTape = async (context: { signal?: AbortSignal }): Promise<Tape> => {
    const [worldRaw, integrityRaw] = await Promise.all([
      fetchAndParseTape(worldUrl, impl, context.signal),
      fetchAndParseTape(integrityUrl, impl, context.signal),
    ]);
    const worldTape = validateWorldTape(worldRaw);
    const integrityTape = validateIntegrityTape(integrityRaw);
    return joinBackendTapes(worldTape, integrityTape);
  };

  return new TapeSource({
    ...rest,
    url: worldUrl,
    ...(fetchImpl !== undefined ? { fetchImpl } : {}),
    ...(initialTick !== undefined ? { initialTick } : {}),
    resolveTape,
  });
}





