import type { Snapshot, Tape, TapeService } from '../../api/types';
import { runtimeConfig } from '../../config/runtime.config';
import {
  isPolicyName,
  isRecord,
  validateGridAt,
  validateJoinedFrameAt,
  validateWorldStaticAt,
} from './joinedFrame';
import { TapeValidationError, decompressGzip, parseSemver, toSourceError } from './tapeError';

export { TapeValidationError, decompressGzip, parseSemver, toSourceError };
export type { ParsedSemver } from './tapeError';

const VALID_SERVICES: ReadonlySet<string> = new Set<string>([
  'world',
  'integrity',
  'mock',
]);

/**
 * Revised Contract Version Rule (docs/CONTRACT.md section 4):
 * - contract_version present: malformed or major-mismatched values are rejected loudly.
 * - contract_version absent: accepted only for a recognized backend feed service tag
 *   ('world' | 'integrity' | 'mock'); anything else fails with tapeVersion 'missing'.
 */
export function checkContractVersion(
  meta: Record<string, unknown>,
  expectedVersion: string,
): void {
  const expectedSemver = parseSemver(expectedVersion);
  if (!expectedSemver) {
    throw new TapeValidationError(
      'INVALID_SHAPE',
      `Client contractVersion "${expectedVersion}" is not a valid semver string.`,
      { path: 'contractVersion' },
    );
  }

  const contractVersion = meta.contract_version;
  if (
    contractVersion === undefined ||
    contractVersion === null ||
    contractVersion === ''
  ) {
    const service = meta.service;
    if (typeof service !== 'string' || !VALID_SERVICES.has(service)) {
      throw new TapeValidationError(
        'VERSION_MISMATCH',
        `[CONTRACT_VERSION] Tape meta.contract_version is missing and meta.service is "${String(
          service,
        )}" (expected major version ${expectedSemver.major}).`,
        {
          tapeVersion: 'missing',
          expectedMajor: expectedSemver.major,
          path: 'meta.contract_version',
        },
      );
    }
    return;
  }

  if (typeof contractVersion !== 'string') {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `[CONTRACT_VERSION] Tape meta.contract_version "${String(
        contractVersion,
      )}" is malformed (expected major version ${expectedSemver.major}).`,
      {
        tapeVersion: String(contractVersion),
        expectedMajor: expectedSemver.major,
        path: 'meta.contract_version',
      },
    );
  }

  const tapeSemver = parseSemver(contractVersion);
  if (!tapeSemver) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `[CONTRACT_VERSION] Tape meta.contract_version "${contractVersion}" is malformed (expected major version ${expectedSemver.major}).`,
      {
        tapeVersion: contractVersion,
        expectedMajor: expectedSemver.major,
        path: 'meta.contract_version',
      },
    );
  }

  if (tapeSemver.major !== expectedSemver.major) {
    throw new TapeValidationError(
      'VERSION_MISMATCH',
      `[CONTRACT_VERSION] Incompatible tape meta.contract_version "${contractVersion}" (expected major version ${expectedSemver.major}).`,
      {
        tapeVersion: contractVersion,
        expectedMajor: expectedSemver.major,
        path: 'meta.contract_version',
      },
    );
  }
}

function validateMockStaticAt(world: Record<string, unknown>): void {
  for (const layerKey of ['elevation_b64', 'dune_b64', 'rock_b64', 'spice_b64'] as const) {
    const value = world[layerKey];
    if (typeof value !== 'string') {
      throw new TapeValidationError(
        'INVALID_SHAPE',
        `Invalid tape at "world.${layerKey}": expected a base64 grid string.`,
        { path: `world.${layerKey}` },
      );
    }
    validateGridAt(value, `world.${layerKey}`);
  }
}

/**
 * Validates a decoded single-file tape (mock tapes, joined single-file tapes)
 * against docs/CONTRACT.md sections 1-4 using the shared joined-frame core.
 */
export function validateTape(
  raw: unknown,
  expectedVersion: string = runtimeConfig.contractVersion,
): Tape {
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

  checkContractVersion(meta, expectedVersion);

  const service: TapeService =
    meta.service === 'world' || meta.service === 'integrity' || meta.service === 'mock'
      ? meta.service
      : 'mock';

  if (!Number.isInteger(meta.seed)) {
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

  if (typeof meta.ticks !== 'number' || !Number.isInteger(meta.ticks) || meta.ticks < 0) {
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

  if (service === 'world') {
    validateWorldStaticAt(raw.world);
  } else {
    validateMockStaticAt(raw.world);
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
    validateJoinedFrameAt(raw.frames[i], `frames[${i}]`);
  }

  return raw as unknown as Tape;
}

export { validateJoinedFrameAt };

export function isValidSnapshot(raw: unknown): raw is Snapshot {
  try {
    validateJoinedFrameAt(raw, 'snapshot');
    return true;
  } catch {
    return false;
  }
}

