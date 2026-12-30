// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeServer, makeMockTapeData, type FakeServerHandle } from '../../scripts/fakeServer';
import type { Snapshot } from '../api/types';
import { isValidSnapshot, LiveSource, TapeSource } from '../app/source';

class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  readonly sent: string[] = [];

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }

  triggerOpen(): void {
    this.readyState = 1;
    this.onopen?.({} as Event);
  }

  triggerClose(): void {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}

describe('LiveSource and fakeServer', () => {
  let server: FakeServerHandle | null = null;

  afterEach(async () => {
    vi.useRealTimers();
    FakeSocket.instances = [];
    if (server) {
      await server.close();
      server = null;
    }
  });

  it('reconnects with exponential backoff when socket drops', async () => {
    vi.useFakeTimers();
    const source = new LiveSource({
      url: 'ws://127.0.0.1:9999/ws',
      initialBackoffMs: 100,
      backoffMultiplier: 2,
      maxBackoffMs: 400,
      webSocketFactory: (url) => new FakeSocket(url) as unknown as WebSocket,
    });

    const connectPromise = source.connect();
    expect(FakeSocket.instances).toHaveLength(1);
    FakeSocket.instances[0]?.triggerOpen();
    await connectPromise;
    expect(source.getStatus()).toBe('ready');

    // First drop -> 100ms delay
    FakeSocket.instances[0]?.triggerClose();
    expect(source.getStatus()).toBe('reconnecting');
    expect(source.computeBackoffMs(0)).toBe(100);
    expect(source.computeBackoffMs(1)).toBe(200);
    expect(source.computeBackoffMs(2)).toBe(400);
    expect(source.computeBackoffMs(5)).toBe(400);

    vi.advanceTimersByTime(99);
    expect(FakeSocket.instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.instances).toHaveLength(2);

    // Second drop -> 200ms delay
    FakeSocket.instances[1]?.triggerClose();
    vi.advanceTimersByTime(199);
    expect(FakeSocket.instances).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.instances).toHaveLength(3);

    // Reopen resets attempt counter
    FakeSocket.instances[2]?.triggerOpen();
    expect(source.getStatus()).toBe('ready');
    expect(source.getAttempt()).toBe(0);

    source.close();
    expect(source.getStatus()).toBe('closed');
  });

  it('replays mock tape frames from scripts/fakeServer.ts over WebSocket and forwards controls', async () => {
    server = await createFakeServer({
      port: 0,
      intervalMs: 40,
      autoPlay: false,
      tape: makeMockTapeData({ seed: 123, policy: 'sentinel_full', ticks: 8 }),
    });

    const frames: Snapshot[] = [];
    const source = new LiveSource({
      url: server.url,
      reconnect: false,
    });
    const receivedFrame = new Promise<void>((resolve) => {
      source.onFrame((frame) => {
        frames.push(frame);
        if (frames.length >= 2) resolve();
      });
    });

    await source.connect();
    source.control({ action: 'step' });
    await receivedFrame;

    expect(frames[0]?.tick).toBe(0);
    expect(frames[1]?.tick).toBe(1);
    expect(server.getReceivedMessages()).toEqual([
      { type: 'control', payload: { action: 'step' } },
    ]);

    source.close();
  });

  it('serves valid gzipped tapes from fakeServer HTTP endpoint for TapeSource', async () => {
    server = await createFakeServer({
      port: 0,
      autoPlay: false,
      tape: makeMockTapeData({ seed: 321, policy: 'sentinel_full', ticks: 6 }),
    });

    const source = new TapeSource({
      url: `${server.httpUrl}/tapes/sentinel_full.tape.gz`,
    });
    await source.connect();
    expect(source.getTotalFrames()).toBe(6);
    expect(source.getCurrentTick()).toBe(0);
    source.control({ action: 'seek', value: 4 });
    expect(source.getCurrentTick()).toBe(4);
    source.close();
  });
});

describe('live payload joined-contract parity', () => {
  it('validates every server snapshot payload through the shared joined-frame validator', () => {
    const tape = makeMockTapeData({ seed: 909, policy: 'baseline', ticks: 4 });
    for (const frame of tape.frames) {
      expect(isValidSnapshot(frame)).toBe(true);
    }
  });
});

