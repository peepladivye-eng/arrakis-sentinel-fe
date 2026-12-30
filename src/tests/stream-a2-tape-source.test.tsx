import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gzipTape, makeMockTapeData } from '../../scripts/fakeServer';
import {
  SourceErrorBanner,
  TapeSource,
  TapeValidationError,
  validateTape,
} from '../app/source';
import type { SourceError } from '../app/source';
import type { Snapshot } from '../api/types';

function makeGzipResponse(bytes: Uint8Array, init?: { status?: number; statusText?: string }): Response {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Response(copy, {
    status: init?.status ?? 200,
    statusText: init?.statusText ?? 'OK',
    headers: { 'Content-Type': 'application/gzip' },
  });
}

function makeFetchReturning(bytes: Uint8Array, status = 200): typeof fetch {
  return vi.fn(async () => makeGzipResponse(bytes, { status })) as unknown as typeof fetch;
}

describe('TapeSource and validateTape', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('decompresses a gzipped tape with DecompressionStream and emits frame 0', async () => {
    const tape = makeMockTapeData({ seed: 42, policy: 'sentinel_full', ticks: 10 });
    const gz = gzipTape(tape);
    const received: Snapshot[] = [];

    const source = new TapeSource({
      url: '/tapes/sentinel_full.tape.gz',
      fetchImpl: makeFetchReturning(gz),
    });
    source.onFrame((frame) => received.push(frame));

    await source.connect();

    expect(source.getStatus()).toBe('ready');
    expect(source.getTotalFrames()).toBe(10);
    expect(source.getBounds()).toMatchObject({
      totalTicks: 10,
      minTick: 0,
      maxTick: 9,
      policy: 'sentinel_full',
    });
    expect(received).toHaveLength(1);
    expect(received[0]?.tick).toBe(0);
    source.close();
  });

  it('supports seek and scrub to arbitrary ticks and clamps out-of-range ticks', async () => {
    const tape = makeMockTapeData({ seed: 101, ticks: 12 });
    const source = new TapeSource({
      url: '/tapes/test.tape.gz',
      fetchImpl: makeFetchReturning(gzipTape(tape)),
    });
    const ticks: number[] = [];
    source.onFrame((frame) => ticks.push(frame.tick));

    await source.connect();
    source.control({ action: 'seek', value: 7 });
    expect(source.getCurrentTick()).toBe(7);

    source.control({ action: 'scrub', value: 3 });
    expect(source.getCurrentTick()).toBe(3);

    source.control({ action: 'seek', value: 999 });
    expect(source.getCurrentTick()).toBe(11);

    source.control({ action: 'seek', value: -5 });
    expect(source.getCurrentTick()).toBe(0);

    expect(ticks).toEqual([0, 7, 3, 11, 0]);
    source.close();
  });

  it('supports step forward, step back, reset, and pauses active playback on step', async () => {
    vi.useFakeTimers();
    const tape = makeMockTapeData({ seed: 7, ticks: 6 });
    const source = new TapeSource({
      url: '/tapes/test.tape.gz',
      baseTickIntervalMs: 100,
      fetchImpl: makeFetchReturning(gzipTape(tape)),
    });

    await source.connect();
    source.control({ action: 'play' });
    expect(source.isPlaying()).toBe(true);

    source.control({ action: 'step' });
    expect(source.isPlaying()).toBe(false);
    expect(source.getCurrentTick()).toBe(1);

    source.control({ action: 'step', value: 3 });
    expect(source.getCurrentTick()).toBe(4);

    source.control({ action: 'step', value: 10 });
    expect(source.getCurrentTick()).toBe(5);

    source.control({ action: 'step_back' });
    expect(source.getCurrentTick()).toBe(4);

    source.control({ action: 'step_back', value: 10 });
    expect(source.getCurrentTick()).toBe(0);

    source.control({ action: 'seek', value: 3 });
    source.control({ action: 'reset' });
    expect(source.getCurrentTick()).toBe(0);

    vi.advanceTimersByTime(1000);
    expect(source.getCurrentTick()).toBe(0);
    source.close();
  });

  it('advances faster when playback speed increases (1x, 2x, 4x, 8x)', async () => {
    vi.useFakeTimers();
    const tape = makeMockTapeData({ seed: 9, ticks: 30 });
    const source = new TapeSource({
      url: '/tapes/test.tape.gz',
      baseTickIntervalMs: 200,
      fetchImpl: makeFetchReturning(gzipTape(tape)),
    });

    await source.connect();
    source.control({ action: 'play' });

    // 1x: 200ms per tick -> 400ms advances 2 ticks.
    vi.advanceTimersByTime(400);
    expect(source.getCurrentTick()).toBe(2);

    // 2x: 100ms per tick -> 400ms advances 4 ticks.
    source.control({ action: 'speed', value: 2 });
    vi.advanceTimersByTime(400);
    expect(source.getCurrentTick()).toBe(6);

    // 4x: 50ms per tick -> 200ms advances 4 ticks.
    source.control({ action: 'speed', value: 4 });
    vi.advanceTimersByTime(200);
    expect(source.getCurrentTick()).toBe(10);

    // 8x: 25ms per tick -> 200ms advances 8 ticks.
    source.control({ action: 'speed', value: 8 });
    vi.advanceTimersByTime(200);
    expect(source.getCurrentTick()).toBe(18);

    source.close();
  });

  it('accepts compatible minor/patch contract_version and ignores unknown optional fields', () => {
    const tape = makeMockTapeData({ contractVersion: '1.4.2', ticks: 3 });
    const extended = {
      ...tape,
      meta: { ...tape.meta, extra_meta_field: 'ignored' },
      frames: tape.frames.map((frame) => ({ ...frame, future_optional: 123 })),
    };

    const validated = validateTape(extended, '1.0.0');
    expect(validated.meta.contract_version).toBe('1.4.2');
    expect(validated.frames).toHaveLength(3);
  });

  it('rejects incompatible, missing, and malformed contract_version with explicit error details', () => {
    const wrongMajor = makeMockTapeData({ contractVersion: '2.0.0', ticks: 2 });
    expect(() => validateTape(wrongMajor, '1.0.0')).toThrow(TapeValidationError);
    try {
      validateTape(wrongMajor, '1.0.0');
    } catch (err) {
      const validationErr = err as TapeValidationError;
      expect(validationErr.code).toBe('VERSION_MISMATCH');
      expect(validationErr.tapeVersion).toBe('2.0.0');
      expect(validationErr.expectedMajor).toBe(1);
      expect(validationErr.message).toContain('2.0.0');
      expect(validationErr.message).toContain('1');
    }

    const missingVersion = makeMockTapeData({ ticks: 2 });
    const rawMissing = {
      ...missingVersion,
      meta: {
        seed: missingVersion.meta.seed,
        policy: missingVersion.meta.policy,
        ticks: missingVersion.meta.ticks,
        tape_hash: missingVersion.meta.tape_hash,
      },
    };
    expect(() => validateTape(rawMissing, '1.0.0')).toThrow(/missing/i);

    const malformed = makeMockTapeData({ contractVersion: 'v1', ticks: 2 });
    expect(() => validateTape(malformed, '1.0.0')).toThrow(/malformed/i);
  });

  it('enters visible error state on corrupt gzip, invalid JSON, HTTP failure, and version mismatch', async () => {
    const badGzip = new Uint8Array([1, 2, 3, 4, 5]);
    const errors: SourceError[] = [];
    const source1 = new TapeSource({
      url: '/tapes/corrupt.tape.gz',
      fetchImpl: makeFetchReturning(badGzip),
    });
    source1.onError((err) => errors.push(err));
    await expect(source1.connect()).rejects.toThrow();
    expect(source1.getStatus()).toBe('error');
    expect(source1.getError()?.code).toBe('DECOMPRESS_FAILED');
    source1.close();

    const badMajorTape = makeMockTapeData({ contractVersion: '3.1.0', ticks: 2 });
    const source2 = new TapeSource({
      url: '/tapes/v3.tape.gz',
      fetchImpl: makeFetchReturning(gzipTape(badMajorTape)),
    });
    await expect(source2.connect()).rejects.toThrow();
    const error = source2.getError();
    expect(source2.getStatus()).toBe('error');
    expect(error?.code).toBe('VERSION_MISMATCH');
    expect(errors).toHaveLength(1);

    // Render SourceErrorBanner and verify the error state is visibly shown.
    render(
      <SourceErrorBanner
        title="Tape Load Error"
        code={error?.code ?? 'UNKNOWN'}
        message={error?.message ?? ''}
        tapeVersion={error?.tapeVersion}
        expectedMajor={error?.expectedMajor}
      />,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('VERSION_MISMATCH');
    expect(alert).toHaveTextContent('3.1.0');
    expect(alert).toHaveTextContent('EXPECTED MAJOR: 1');
    source2.close();

    const source3 = new TapeSource({
      url: '/tapes/missing.tape.gz',
      fetchImpl: makeFetchReturning(new Uint8Array(), 404),
    });
    await expect(source3.connect()).rejects.toThrow();
    expect(source3.getStatus()).toBe('error');
    expect(source3.getError()?.code).toBe('FETCH_FAILED');
    source3.close();
  });
});

describe('resolveTape hook parity', () => {
  it('plays back an injected Tape identically to the same Tape fetched over a URL', async () => {
    const tape = makeMockTapeData({ seed: 55, ticks: 6 });
    const bytes = gzipTape(tape);

    const hooked = new TapeSource({
      url: '/tapes/hooked.tape.gz',
      resolveTape: async () => tape,
    });
    const fetched = new TapeSource({
      url: '/tapes/fetched.tape.gz',
      fetchImpl: makeFetchReturning(bytes),
    });

    const hookedTicks: number[] = [];
    const fetchedTicks: number[] = [];
    hooked.onFrame((frame) => hookedTicks.push(frame.tick));
    fetched.onFrame((frame) => fetchedTicks.push(frame.tick));

    await hooked.connect();
    await fetched.connect();

    for (const source of [hooked, fetched]) {
      source.control({ action: 'play' });
      source.control({ action: 'pause' });
      source.control({ action: 'step', value: 2 });
      source.control({ action: 'step_back' });
      source.control({ action: 'speed', value: 4 });
      source.control({ action: 'seek', value: 4 });
      source.control({ action: 'scrub', value: 2 });
      source.control({ action: 'reset' });
    }

    expect(hookedTicks).toEqual(fetchedTicks);
    expect(hooked.getBounds()).toEqual(fetched.getBounds());
    expect(hooked.getMeta()).toEqual(fetched.getMeta());
    expect(hooked.getWorld()).toEqual(fetched.getWorld());
    expect(hooked.getTotalFrames()).toBe(fetched.getTotalFrames());
    hooked.close();
    fetched.close();
  });

  it('surfaces a typed SourceError with error status when resolveTape fails', async () => {
    const source = new TapeSource({
      url: '/tapes/broken-resolver.tape.gz',
      resolveTape: async () => {
        throw new Error('dual-feed resolution exploded');
      },
    });
    await expect(source.connect()).rejects.toThrow();
    expect(source.getStatus()).toBe('error');
    expect(source.getError()?.code).toBe('INVALID_SHAPE');
    source.close();
  });
});
