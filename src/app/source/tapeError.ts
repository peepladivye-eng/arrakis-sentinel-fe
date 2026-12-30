import type { SourceError, SourceErrorCode } from './types';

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

export function toSourceError(err: unknown, fallbackCode: SourceErrorCode): SourceError {
  if (err instanceof TapeValidationError) {
    return err.toSourceError();
  }
  const message = err instanceof Error ? err.message : String(err);
  return { code: fallbackCode, message };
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
    throw new TapeValidationError('DECOMPRESS_FAILED', `Failed to decompress gzipped tape: ${detail}`);
  }
}
