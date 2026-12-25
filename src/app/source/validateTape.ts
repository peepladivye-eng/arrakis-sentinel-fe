import type { EntityStatus, PolicyName, Snapshot, Tape } from '../../api/types';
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

  constructor(
    code: SourceErrorCode,
    message: string,
    extra?: { tapeVersion?: string; expectedMajor?: number },
  ) {
    super(message);
    this.name = 'TapeValidationError';
    this.code = code;
    this.tapeVersion = extra?.tapeVersion;
    this.expectedMajor = extra?.expectedMajor;
  }

  toSourceError(): SourceError {
    return {
      code: this.code,
      message: this.message,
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

export function isValidSnapshot(raw: unknown): raw is Snapshot {
  if (!isRecord(raw)) return false;
  if (!isFiniteNumber(raw.tick)) return false;
  if (typeof raw.sim_time !== 'string') return false;
  if (!isFiniteNumber(raw.speed)) return false;
  if (!isPolicyName(raw.policy)) return false;
  if (typeof raw.risk_b64 !== 'string') return false;
  if (typeof raw.storm_b64 !== 'string') return false;

  if (!Array.isArray(raw.entities)) return false;
  for (const entity of raw.entities) {
    if (!isRecord(entity)) return false;
    if (typeof entity.id !== 'string' || entity.id.length === 0) return false;
    if (typeof entity.kind !== 'string' || entity.kind.length === 0) return false;
    if (typeof entity.name !== 'string') return false;
    if (!isCoordPair(entity.pos)) return false;
    if (!isFiniteNumber(entity.trust)) return false;
    if (typeof entity.status !== 'string' || !VALID_ENTITY_STATUSES.has(entity.status)) {
      return false;
    }
  }

  if (!Array.isArray(raw.hotspots)) return false;
  if (!Array.isArray(raw.shipments)) return false;
  if (!Array.isArray(raw.alerts)) return false;
  if (!Array.isArray(raw.flagged_tx)) return false;
  if (!Array.isArray(raw.active_events)) return false;

  if (!isRecord(raw.ledger_head)) return false;
  if (!isFiniteNumber(raw.ledger_head.index)) return false;
  if (typeof raw.ledger_head.hash !== 'string') return false;
  if (typeof raw.ledger_head.ok !== 'boolean') return false;
  if (raw.ledger_head.first_bad !== null && !isFiniteNumber(raw.ledger_head.first_bad)) {
    return false;
  }

  if (!isRecord(raw.kpis)) return false;
  if (!isFiniteNumber(raw.kpis.spice_delivered)) return false;
  if (!isFiniteNumber(raw.kpis.harvesters_lost)) return false;
  if (!isFiniteNumber(raw.kpis.water_shortage_hours)) return false;
  if (!isFiniteNumber(raw.kpis.fraud_loss)) return false;
  if (!isFiniteNumber(raw.kpis.mission_health)) return false;

  return true;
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
    );
  }

  if (!isRecord(raw)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape root must be a JSON object.');
  }

  const meta = raw.meta;
  if (!isRecord(meta)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape is missing a valid "meta" object.');
  }

  const contractVersion = meta.contract_version;
  if (typeof contractVersion !== 'string' || contractVersion.trim().length === 0) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `Tape contract_version is missing (expected major version ${expectedSemver.major}).`,
      { tapeVersion: 'missing', expectedMajor: expectedSemver.major },
    );
  }

  const tapeSemver = parseSemver(contractVersion);
  if (!tapeSemver) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `Tape contract_version "${contractVersion}" is malformed (expected major version ${expectedSemver.major}).`,
      { tapeVersion: contractVersion, expectedMajor: expectedSemver.major },
    );
  }

  if (tapeSemver.major !== expectedSemver.major) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `Incompatible tape contract_version "${contractVersion}" (expected major version ${expectedSemver.major}).`,
      { tapeVersion: contractVersion, expectedMajor: expectedSemver.major },
    );
  }

  if (typeof meta.seed !== 'number' || !Number.isInteger(meta.seed)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape meta.seed must be an integer.');
  }

  if (!isPolicyName(meta.policy)) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      `Tape meta.policy "${String(meta.policy)}" is not a supported policy.`,
    );
  }

  if (!isNonNegativeInt(meta.ticks)) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      'Tape meta.ticks must be a non-negative integer.',
    );
  }

  if (typeof meta.tape_hash !== 'string' || meta.tape_hash.trim().length === 0) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      'Tape meta.tape_hash must be a non-empty string.',
    );
  }

  if (!isRecord(raw.world)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape is missing a valid "world" object.');
  }

  if (!Array.isArray(raw.frames)) {
    throw new TapeValidationError('INVALID_SHAPE', 'Tape "frames" must be an array.');
  }

  if (raw.frames.length === 0) {
    throw new TapeValidationError('EMPTY_TAPE', 'Tape contains zero frames.');
  }

  if (meta.ticks !== raw.frames.length) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      `Tape meta.ticks (${meta.ticks}) does not match frames.length (${raw.frames.length}).`,
    );
  }

  for (let i = 0; i < raw.frames.length; i += 1) {
    const frame = raw.frames[i];
    if (!isValidSnapshot(frame)) {
      throw new TapeValidationError(
        'INVALID_SHAPE',
        `Tape frame at index ${i} failed Snapshot schema validation.`,
      );
    }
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
