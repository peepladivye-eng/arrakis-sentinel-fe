import { assertValidGridBase64 } from '../../api/decode';
import type {
  AlertSeverity,
  EntityKind,
  EntityStatus,
  PolicyName,
  Snapshot,
  Tape,
} from '../../api/types';
import { runtimeConfig } from '../../config/runtime.config';
import type { SourceError, SourceErrorCode } from './types';

const VALID_POLICIES: ReadonlySet<string> = new Set<PolicyName>([
  'baseline',
  'sentinel_no_trust',
  'sentinel_full',
]);

const VALID_ENTITY_STATUSES: ReadonlySet<string> = new Set<EntityStatus>([
  'ok',
  'degraded',
  'quarantined',
  'lost',
]);

const VALID_ENTITY_KINDS: ReadonlySet<string> = new Set<EntityKind>([
  'outpost',
  'refinery',
  'depot',
  'vendor',
  'harvester',
  'carrier',
  'sensor',
  'rescuer',
]);

const VALID_ALERT_SEVERITIES: ReadonlySet<string> = new Set<AlertSeverity>([
  'info',
  'warn',
  'critical',
]);

const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
}

export class TapeValidationError extends Error {
  readonly code: SourceErrorCode;
  readonly tapeVersion?: string;
  readonly expectedMajor?: number;
  readonly path?: string;

  constructor(
    code: SourceErrorCode,
    message: string,
    extra?: { tapeVersion?: string; expectedMajor?: number; path?: string },
  ) {
    super(message);
    this.name = 'TapeValidationError';
    this.code = code;
    this.tapeVersion = extra?.tapeVersion;
    this.expectedMajor = extra?.expectedMajor;
    this.path = extra?.path;
  }

  toSourceError(): SourceError {
    return {
      code: this.code,
      message: this.message,
      ...(this.path !== undefined ? { path: this.path } : {}),
      ...(this.tapeVersion !== undefined ? { tapeVersion: this.tapeVersion } : {}),
      ...(this.expectedMajor !== undefined ? { expectedMajor: this.expectedMajor } : {}),
    };
  }
}

export function parseSemver(version: string): ParsedSemver | null {
  const match = SEMVER_PATTERN.exec(version.trim());
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  return { major, minor, patch };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPolicyName(value: unknown): value is PolicyName {
  return typeof value === 'string' && VALID_POLICIES.has(value);
}

function isCoordPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isFiniteNumber(value[0]) &&
    isFiniteNumber(value[1])
  );
}

function failAt(path: string, message: string): never {
  throw new TapeValidationError('INVALID_SHAPE', `Invalid tape at "${path}": ${message}`, { path });
}

function validateGridAt(value: unknown, path: string): void {
  if (typeof value !== 'string') {
    failAt(path, 'expected a base64 grid string.');
  }
  try {
    assertValidGridBase64(value, path, runtimeConfig.gridSize);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    failAt(path, detail);
  }
}

function validateCoordPairAt(value: unknown, path: string): void {
  if (!isCoordPair(value)) {
    failAt(path, 'expected a [number, number] coordinate pair.');
  }
}

function validateCoordListAt(value: unknown, path: string): void {
  if (!Array.isArray(value)) {
    failAt(path, 'expected an array of [number, number] coordinates.');
  }
  for (let i = 0; i < value.length; i += 1) {
    validateCoordPairAt(value[i], `${path}[${i}]`);
  }
}

function validateSnapshotAt(raw: unknown, prefix: string): void {
  if (!isRecord(raw)) failAt(prefix, 'expected a Snapshot object.');
  if (!isFiniteNumber(raw.tick)) failAt(`${prefix}.tick`, 'expected a finite number.');
  if (typeof raw.sim_time !== 'string') failAt(`${prefix}.sim_time`, 'expected a string.');
  if (!isFiniteNumber(raw.speed)) failAt(`${prefix}.speed`, 'expected a finite number.');
  if (!isPolicyName(raw.policy)) {
    failAt(`${prefix}.policy`, `unsupported policy "${String(raw.policy)}".`);
  }

  validateGridAt(raw.risk_b64, `${prefix}.risk_b64`);
  validateGridAt(raw.storm_b64, `${prefix}.storm_b64`);

  if (!Array.isArray(raw.entities)) failAt(`${prefix}.entities`, 'expected an array.');
  for (let i = 0; i < raw.entities.length; i += 1) {
    const entity = raw.entities[i];
    const ep = `${prefix}.entities[${i}]`;
    if (!isRecord(entity)) failAt(ep, 'expected an entity object.');
    if (typeof entity.id !== 'string' || entity.id.length === 0) {
      failAt(`${ep}.id`, 'expected a non-empty string.');
    }
    if (typeof entity.kind !== 'string' || !VALID_ENTITY_KINDS.has(entity.kind)) {
      failAt(`${ep}.kind`, `unsupported entity kind "${String(entity.kind)}".`);
    }
    if (typeof entity.name !== 'string') failAt(`${ep}.name`, 'expected a string.');
    validateCoordPairAt(entity.pos, `${ep}.pos`);
    if (!isFiniteNumber(entity.trust)) failAt(`${ep}.trust`, 'expected a finite number.');
    if (typeof entity.status !== 'string' || !VALID_ENTITY_STATUSES.has(entity.status)) {
      failAt(`${ep}.status`, `unsupported entity status "${String(entity.status)}".`);
    }

    if (entity.task !== undefined && typeof entity.task !== 'string') {
      failAt(`${ep}.task`, 'expected a string.');
    }
    if (entity.route !== undefined) validateCoordListAt(entity.route, `${ep}.route`);
    if (entity.cargo_t !== undefined && !isFiniteNumber(entity.cargo_t)) {
      failAt(`${ep}.cargo_t`, 'expected a finite number.');
    }
    if (entity.fuel !== undefined && !isFiniteNumber(entity.fuel)) {
      failAt(`${ep}.fuel`, 'expected a finite number.');
    }
    if (entity.pop !== undefined && !isFiniteNumber(entity.pop)) {
      failAt(`${ep}.pop`, 'expected a finite number.');
    }
    if (entity.tank_l !== undefined && !isFiniteNumber(entity.tank_l)) {
      failAt(`${ep}.tank_l`, 'expected a finite number.');
    }
    if (entity.cap_l !== undefined && !isFiniteNumber(entity.cap_l)) {
      failAt(`${ep}.cap_l`, 'expected a finite number.');
    }
    if (entity.forecast_p10 !== undefined && !isFiniteNumber(entity.forecast_p10)) {
      failAt(`${ep}.forecast_p10`, 'expected a finite number.');
    }
    if (entity.forecast_p50 !== undefined && !isFiniteNumber(entity.forecast_p50)) {
      failAt(`${ep}.forecast_p50`, 'expected a finite number.');
    }
    if (entity.forecast_p90 !== undefined && !isFiniteNumber(entity.forecast_p90)) {
      failAt(`${ep}.forecast_p90`, 'expected a finite number.');
    }
    if (entity.shortage !== undefined && typeof entity.shortage !== 'boolean') {
      failAt(`${ep}.shortage`, 'expected a boolean.');
    }
    if (entity.reading !== undefined && !isFiniteNumber(entity.reading)) {
      failAt(`${ep}.reading`, 'expected a finite number.');
    }
    if (entity.consistency !== undefined && !isFiniteNumber(entity.consistency)) {
      failAt(`${ep}.consistency`, 'expected a finite number.');
    }
  }

  if (!Array.isArray(raw.hotspots)) failAt(`${prefix}.hotspots`, 'expected an array.');
  for (let i = 0; i < raw.hotspots.length; i += 1) {
    const hs = raw.hotspots[i];
    const hp = `${prefix}.hotspots[${i}]`;
    if (!isRecord(hs)) failAt(hp, 'expected a hotspot object.');
    validateCoordPairAt(hs.cell, `${hp}.cell`);
    if (!isFiniteNumber(hs.p)) failAt(`${hp}.p`, 'expected a finite number.');
    if (!isFiniteNumber(hs.eta_ticks)) failAt(`${hp}.eta_ticks`, 'expected a finite number.');
    if (!Array.isArray(hs.drivers) || !hs.drivers.every((d) => typeof d === 'string')) {
      failAt(`${hp}.drivers`, 'expected an array of strings.');
    }
  }

  if (!Array.isArray(raw.shipments)) failAt(`${prefix}.shipments`, 'expected an array.');
  for (let i = 0; i < raw.shipments.length; i += 1) {
    const sh = raw.shipments[i];
    const sp = `${prefix}.shipments[${i}]`;
    if (!isRecord(sh)) failAt(sp, 'expected a shipment object.');
    if (typeof sh.from !== 'string') failAt(`${sp}.from`, 'expected a string.');
    if (typeof sh.to !== 'string') failAt(`${sp}.to`, 'expected a string.');
    if (!isFiniteNumber(sh.kl)) failAt(`${sp}.kl`, 'expected a finite number.');
    validateCoordListAt(sh.route, `${sp}.route`);
  }

  if (!Array.isArray(raw.alerts)) failAt(`${prefix}.alerts`, 'expected an array.');
  for (let i = 0; i < raw.alerts.length; i += 1) {
    const alert = raw.alerts[i];
    const ap = `${prefix}.alerts[${i}]`;
    if (!isRecord(alert)) failAt(ap, 'expected an alert object.');
    if (typeof alert.id !== 'string') failAt(`${ap}.id`, 'expected a string.');
    if (typeof alert.severity !== 'string' || !VALID_ALERT_SEVERITIES.has(alert.severity)) {
      failAt(`${ap}.severity`, `unsupported alert severity "${String(alert.severity)}".`);
    }
    if (typeof alert.text !== 'string') failAt(`${ap}.text`, 'expected a string.');
    if (typeof alert.entity_id !== 'string') failAt(`${ap}.entity_id`, 'expected a string.');
    if (!isFiniteNumber(alert.tick)) failAt(`${ap}.tick`, 'expected a finite number.');
  }

  if (!Array.isArray(raw.flagged_tx)) failAt(`${prefix}.flagged_tx`, 'expected an array.');
  for (let i = 0; i < raw.flagged_tx.length; i += 1) {
    const tx = raw.flagged_tx[i];
    const tp = `${prefix}.flagged_tx[${i}]`;
    if (!isRecord(tx)) failAt(tp, 'expected a flagged transaction object.');
    if (typeof tx.id !== 'string') failAt(`${tp}.id`, 'expected a string.');
    if (!isFiniteNumber(tx.score)) failAt(`${tp}.score`, 'expected a finite number.');
    if (!Array.isArray(tx.reasons) || !tx.reasons.every((r) => typeof r === 'string')) {
      failAt(`${tp}.reasons`, 'expected an array of strings.');
    }
    if (tx.tick !== undefined && !isFiniteNumber(tx.tick)) {
      failAt(`${tp}.tick`, 'expected a finite number.');
    }
    if (tx.amount_solari !== undefined && !isFiniteNumber(tx.amount_solari)) {
      failAt(`${tp}.amount_solari`, 'expected a finite number.');
    }
  }

  if (!isRecord(raw.ledger_head)) failAt(`${prefix}.ledger_head`, 'expected an object.');
  if (!isFiniteNumber(raw.ledger_head.index)) {
    failAt(`${prefix}.ledger_head.index`, 'expected a finite number.');
  }
  if (typeof raw.ledger_head.hash !== 'string') {
    failAt(`${prefix}.ledger_head.hash`, 'expected a string.');
  }
  if (typeof raw.ledger_head.ok !== 'boolean') {
    failAt(`${prefix}.ledger_head.ok`, 'expected a boolean.');
  }
  if (raw.ledger_head.first_bad !== null && !isFiniteNumber(raw.ledger_head.first_bad)) {
    failAt(`${prefix}.ledger_head.first_bad`, 'expected a finite number or null.');
  }

  if (!isRecord(raw.kpis)) failAt(`${prefix}.kpis`, 'expected an object.');
  for (const key of [
    'spice_delivered',
    'harvesters_lost',
    'water_shortage_hours',
    'fraud_loss',
    'mission_health',
  ] as const) {
    if (!isFiniteNumber(raw.kpis[key])) {
      failAt(`${prefix}.kpis.${key}`, 'expected a finite number.');
    }
  }

  if (!Array.isArray(raw.active_events)) failAt(`${prefix}.active_events`, 'expected an array.');
  for (let i = 0; i < raw.active_events.length; i += 1) {
    const ev = raw.active_events[i];
    const ep = `${prefix}.active_events[${i}]`;
    if (!isRecord(ev)) failAt(ep, 'expected an active event object.');
    if (typeof ev.type !== 'string' || ev.type.length === 0) {
      failAt(`${ep}.type`, 'expected a non-empty string.');
    }
    if (!isRecord(ev.params)) failAt(`${ep}.params`, 'expected a params object.');
    for (const [pk, pv] of Object.entries(ev.params)) {
      const validScalar =
        typeof pv === 'string' || (typeof pv === 'number' && Number.isFinite(pv)) || typeof pv === 'boolean';
      if (!validScalar) {
        failAt(`${ep}.params.${pk}`, 'expected a string, finite number, or boolean.');
      }
    }
    if (ev.start_tick !== undefined && !isFiniteNumber(ev.start_tick)) {
      failAt(`${ep}.start_tick`, 'expected a finite number.');
    }
    if (ev.end_tick !== undefined && !isFiniteNumber(ev.end_tick)) {
      failAt(`${ep}.end_tick`, 'expected a finite number.');
    }
  }

  // Final-scope optional Snapshot additions (docs/CONTRACT.md section 1 / PLAN.md 5.1)
  if (raw.risk_hi_b64 !== undefined) {
    validateGridAt(raw.risk_hi_b64, `${prefix}.risk_hi_b64`);
  }

  if (raw.thumpers !== undefined) {
    if (!Array.isArray(raw.thumpers)) failAt(`${prefix}.thumpers`, 'expected an array.');
    for (let i = 0; i < raw.thumpers.length; i += 1) {
      const thumper = raw.thumpers[i];
      const tp = `${prefix}.thumpers[${i}]`;
      if (!isRecord(thumper)) failAt(tp, 'expected a thumper object.');
      if (typeof thumper.id !== 'string' || thumper.id.length === 0) {
        failAt(`${tp}.id`, 'expected a non-empty string.');
      }
      validateCoordPairAt(thumper.cell, `${tp}.cell`);
      if (!isFiniteNumber(thumper.ticks_left)) {
        failAt(`${tp}.ticks_left`, 'expected a finite number.');
      }
    }
  }

  if (raw.rescue !== undefined) {
    const rp = `${prefix}.rescue`;
    if (!isRecord(raw.rescue)) failAt(rp, 'expected a rescue object.');
    if (!Array.isArray(raw.rescue.assignments)) {
      failAt(`${rp}.assignments`, 'expected an array.');
    }
    for (let i = 0; i < raw.rescue.assignments.length; i += 1) {
      const item = raw.rescue.assignments[i];
      const ip = `${rp}.assignments[${i}]`;
      if (!isRecord(item)) failAt(ip, 'expected a rescue assignment object.');
      if (typeof item.rescuer_id !== 'string') failAt(`${ip}.rescuer_id`, 'expected a string.');
      if (typeof item.harvester_id !== 'string') failAt(`${ip}.harvester_id`, 'expected a string.');
      if (!isFiniteNumber(item.eta)) failAt(`${ip}.eta`, 'expected a finite number.');
    }
    if (!Array.isArray(raw.rescue.unsaved)) {
      failAt(`${rp}.unsaved`, 'expected an array.');
    }
    for (let i = 0; i < raw.rescue.unsaved.length; i += 1) {
      const item = raw.rescue.unsaved[i];
      const ip = `${rp}.unsaved[${i}]`;
      if (!isRecord(item)) failAt(ip, 'expected an unsaved rescue object.');
      if (typeof item.harvester_id !== 'string') failAt(`${ip}.harvester_id`, 'expected a string.');
      if (!isFiniteNumber(item.shortfall_ticks)) {
        failAt(`${ip}.shortfall_ticks`, 'expected a finite number.');
      }
    }
  }

  if (raw.pareto !== undefined) {
    if (!Array.isArray(raw.pareto)) failAt(`${prefix}.pareto`, 'expected an array.');
    for (let i = 0; i < raw.pareto.length; i += 1) {
      const plan = raw.pareto[i];
      const pp = `${prefix}.pareto[${i}]`;
      if (!isRecord(plan)) failAt(pp, 'expected a pareto plan object.');
      if (!isRecord(plan.weights)) failAt(`${pp}.weights`, 'expected a weights record.');
      for (const [wk, wv] of Object.entries(plan.weights)) {
        if (!isFiniteNumber(wv)) {
          failAt(`${pp}.weights.${wk}`, 'expected a finite number.');
        }
      }
      if (!isFiniteNumber(plan.exp_tonnes)) failAt(`${pp}.exp_tonnes`, 'expected a finite number.');
      if (!isFiniteNumber(plan.exp_loss)) failAt(`${pp}.exp_loss`, 'expected a finite number.');
      if (!isFiniteNumber(plan.water_use)) failAt(`${pp}.water_use`, 'expected a finite number.');
      if (typeof plan.selected !== 'boolean') failAt(`${pp}.selected`, 'expected a boolean.');
    }
  }

  if (raw.kpis_solari !== undefined) {
    const kp = `${prefix}.kpis_solari`;
    if (!isRecord(raw.kpis_solari)) failAt(kp, 'expected a kpis_solari object.');
    for (const key of [
      'revenue',
      'fuel',
      'replacement',
      'fraud_loss',
      'shortage_penalty',
      'net_profit',
      'harvesters_saved',
      'water_per_kg',
    ] as const) {
      if (!isFiniteNumber(raw.kpis_solari[key])) {
        failAt(`${kp}.${key}`, 'expected a finite number.');
      }
    }
  }

  if (raw.imputed_cells !== undefined) {
    validateCoordListAt(raw.imputed_cells, `${prefix}.imputed_cells`);
  }

  if (raw.sensor_sites !== undefined) {
    validateCoordListAt(raw.sensor_sites, `${prefix}.sensor_sites`);
  }

  if (raw.preset !== undefined) {
    const pp = `${prefix}.preset`;
    if (!isRecord(raw.preset)) failAt(pp, 'expected a preset object.');
    if (typeof raw.preset.name !== 'string' || raw.preset.name.length === 0) {
      failAt(`${pp}.name`, 'expected a non-empty string.');
    }
    if (!isRecord(raw.preset.aliases)) failAt(`${pp}.aliases`, 'expected an aliases record.');
    for (const [ak, av] of Object.entries(raw.preset.aliases)) {
      if (typeof av !== 'string') {
        failAt(`${pp}.aliases.${ak}`, 'expected a string.');
      }
    }
  }
}

export function isValidSnapshot(raw: unknown): raw is Snapshot {
  try {
    validateSnapshotAt(raw, 'snapshot');
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates a decoded tape object against docs/CONTRACT.md sections 3 and 4.
 * Rejects missing/malformed contract_version and major version mismatches loudly.
 */
export function validateTape(
  raw: unknown,
  expectedVersion: string = runtimeConfig.contractVersion,
): Tape {
  const expectedSemver = parseSemver(expectedVersion);
  if (!expectedSemver) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      `Client contractVersion "${expectedVersion}" is not a valid semver string.`,
      { path: 'contractVersion' },
    );
  }

  if (!isRecord(raw)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape root must be a JSON object.', {
      path: 'root',
    });
  }

  const meta = raw.meta;
  if (!isRecord(meta)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape is missing a valid "meta" object.', {
      path: 'meta',
    });
  }

  const contractVersion = meta.contract_version;
  if (typeof contractVersion !== 'string' || contractVersion.trim().length === 0) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `[CONTRACT_VERSION] Tape meta.contract_version is missing (expected major version ${expectedSemver.major}).`,
      { tapeVersion: 'missing', expectedMajor: expectedSemver.major, path: 'meta.contract_version' },
    );
  }

  const tapeSemver = parseSemver(contractVersion);
  if (!tapeSemver) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `[CONTRACT_VERSION] Tape meta.contract_version "${contractVersion}" is malformed (expected major version ${expectedSemver.major}).`,
      { tapeVersion: contractVersion, expectedMajor: expectedSemver.major, path: 'meta.contract_version' },
    );
  }

  if (tapeSemver.major !== expectedSemver.major) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `[CONTRACT_VERSION] Incompatible tape meta.contract_version "${contractVersion}" (expected major version ${expectedSemver.major}).`,
      { tapeVersion: contractVersion, expectedMajor: expectedSemver.major, path: 'meta.contract_version' },
    );
  }

  if (typeof meta.seed !== 'number' || !Number.isInteger(meta.seed)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape meta.seed must be an integer.', {
      path: 'meta.seed',
    });
  }

  if (!isPolicyName(meta.policy)) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      `Tape meta.policy "${String(meta.policy)}" is not a supported policy.`,
      { path: 'meta.policy' },
    );
  }

  if (!isNonNegativeInt(meta.ticks)) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      'Tape meta.ticks must be a non-negative integer.',
      { path: 'meta.ticks' },
    );
  }

  if (typeof meta.tape_hash !== 'string' || meta.tape_hash.trim().length === 0) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      'Tape meta.tape_hash must be a non-empty string.',
      { path: 'meta.tape_hash' },
    );
  }

  if (!isRecord(raw.world)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape is missing a valid "world" object.', {
      path: 'world',
    });
  }

  if (!Array.isArray(raw.frames)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape "frames" must be an array.', {
      path: 'frames',
    });
  }

  if (raw.frames.length === 0) {
    throw new TapeValidationError('EMPTY_TAPE', 'Tape contains zero frames.', { path: 'frames' });
  }

  if (meta.ticks !== raw.frames.length) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      `Tape meta.ticks (${meta.ticks}) does not match frames.length (${raw.frames.length}).`,
      { path: 'meta.ticks' },
    );
  }

  for (let i = 0; i < raw.frames.length; i += 1) {
    validateSnapshotAt(raw.frames[i], `frames[${i}]`);
  }

  return raw as unknown as Tape;
}

/**
 * Decompresses gzip bytes using the Web Standard DecompressionStream API.
 */
export async function decompressGzip(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new TapeValidationError(
      'DECOMPRESS_FAILED',
      'DecompressionStream is not available in this runtime.',
    );
  }

  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (input.byteLength === 0) {
    throw new TapeValidationError('DECOMPRESS_FAILED', 'Tape payload is empty.');
  }

  const copy = new Uint8Array(new ArrayBuffer(input.byteLength));
  copy.set(input);

  try {
    const sourceStream = new ReadableStream<BufferSource>({
      start(controller) {
        controller.enqueue(copy);
        controller.close();
      },
    });
    const decompressed = sourceStream.pipeThrough(new DecompressionStream('gzip'));
    const reader = decompressed.getReader();
    const chunks: Uint8Array[] = [];
    let totalLength = 0;

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      totalLength += value.byteLength;
    }

    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return new TextDecoder().decode(merged);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new TapeValidationError(
      'DECOMPRESS_FAILED',
      `Failed to decompress gzipped tape: ${detail}`,
    );
  }
}

export function toSourceError(err: unknown, fallbackCode: SourceErrorCode): SourceError {
  if (err instanceof TapeValidationError) {
    return err.toSourceError();
  }
  const message = err instanceof Error ? err.message : String(err);
  return { code: fallbackCode, message };
}
