import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SourceErrorBanner } from '../app/source';
import { createBackendTapeSource, TapeSource } from '../app/source';
import { executeKeyAction, matchKeyBinding } from '../connect/keyboard';
import { mapIntegrityPanelProps } from '../connect/panels/core/mappers';
import { createConnectRuntime } from '../connect/runtime';
import { keymapConfig } from '../config/keymap.config';

const rootDir = path.resolve(__dirname, '..', '..');

function readTapeBody(filename: string): ArrayBuffer {
  const filePath = path.join(rootDir, 'public', 'tapes', filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Vendored tape missing: ${filePath}. Run npm run tapes:backend.`);
  }
  const bytes = fs.readFileSync(filePath);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer as ArrayBuffer;
}

function diskFetch(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  const filename = url.split('?')[0]?.split('/').pop() ?? '';
  if (filename.startsWith('world-') || filename.startsWith('integrity-')) {
    return Promise.resolve(
      new Response(readTapeBody(filename), { status: 200, headers: { 'Content-Type': 'application/gzip' } }),
    );
  }
  const mockFilename = filename.startsWith('mock-') ? filename : `mock-${filename}`;
  if (fs.existsSync(path.join(rootDir, 'public', 'tapes', mockFilename))) {
    return Promise.resolve(
      new Response(readTapeBody(mockFilename), {
        status: 200,
        headers: { 'Content-Type': 'application/gzip' },
      }),
    );
  }
  return Promise.resolve(new Response(null, { status: 404, statusText: 'Not Found' }));
}

function diskFetchImpl(): typeof fetch {
  return diskFetch as unknown as typeof fetch;
}

let cachedMiniTapeJson: string | null = null;
function getMiniTapeClone(): Record<string, unknown> {
  if (!cachedMiniTapeJson) {
    const full = JSON.parse(
      gunzipSync(fs.readFileSync(path.join(rootDir, 'public', 'tapes', 'mock-sentinel_full.json.gz'))).toString('utf8'),
    ) as {
      meta: Record<string, unknown>;
      world: Record<string, unknown>;
      frames: unknown[];
    };
    const miniFrames = full.frames.slice(0, 2);
    cachedMiniTapeJson = JSON.stringify({
      meta: {
        ...full.meta,
        ticks: 2,
        tape_hash: createHash('sha256').update(JSON.stringify(miniFrames)).digest('hex'),
      },
      world: full.world,
      frames: miniFrames,
    });
  }
  return JSON.parse(cachedMiniTapeJson) as Record<string, unknown>;
}

function makeBrokenTapeFetch(mutate: (tape: Record<string, unknown>) => void): typeof fetch {
  const broken = getMiniTapeClone();
  mutate(broken);
  const gz = gzipSync(Buffer.from(JSON.stringify(broken), 'utf8'));
  return (() =>
    Promise.resolve(
      new Response(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength) as ArrayBuffer, {
        status: 200,
        headers: { 'Content-Type': 'application/gzip' },
      }),
    )) as unknown as typeof fetch;
}

describe('FE-2 wiring integration', () => {
  it('loads the real vendored tapes, replays integrity beats, and reports measured data', async () => {
    const runtime = createConnectRuntime({ fetchImpl: diskFetchImpl() });
    try {
      await runtime.loadPolicyTape('sentinel_full');

      expect(runtime.store.useStore.getState().clock.status).toBe('ready');
      expect(runtime.store.useStore.getState().clock.totalTicks).toBe(288);
      expect(runtime.isActiveTapeMock()).toBe(false);
      expect(runtime.getWorld()?.elevation_b64).toBeTypeOf('string');

      runtime.store.useStore.getState().seek(200);
      const frame200 = runtime.store.getFrame();
      expect(frame200?.tick).toBe(200);
      expect(frame200?.kpis.sensors_quarantined ?? 0).toBeGreaterThan(0);

      runtime.store.useStore.getState().seek(260);
      const frame260 = runtime.store.getFrame();
      expect(frame260?.tick).toBe(260);
      expect(frame260?.ledger_head.ok).toBe(false);
      expect(frame260?.ledger_head.first_bad).toBe(255);

      const integrity260 = mapIntegrityPanelProps(frame260, runtime.getFrames(), false);
      expect(integrity260.firstBadIndex).toBe(255);
      expect(integrity260.breakAlert).toContain('255');
      expect(integrity260.blocks.some((b) => b.index === 255)).toBe(true);

      const integrity200 = mapIntegrityPanelProps(frame200, runtime.getFrames(), false);
      expect(integrity200.blocks.length).toBeGreaterThan(0);
    } finally {
      runtime.dispose();
    }
  });

  it('switches policies at the same tick and updates joined KPIs', async () => {
    const runtime = createConnectRuntime({ fetchImpl: diskFetchImpl() });
    try {
      await runtime.loadPolicyTape('sentinel_full');
      runtime.store.useStore.getState().seek(250);
      const fullFrame250 = runtime.store.getFrame();
      expect(fullFrame250?.kpis.harvesters_lost).toBe(0);

      await runtime.loadPolicyTape('baseline');
      expect(runtime.store.useStore.getState().policy.active).toBe('baseline');
      expect(runtime.store.getFrame()?.tick).toBe(250);
      const baseFrame250 = runtime.store.getFrame();

      const fullFrames = runtime.getFrames();
      void fullFrames;
      const baseLast = runtime.getFrames()[runtime.getFrames().length - 1];
      expect(baseLast?.kpis.harvesters_lost).toBeGreaterThan(0);
      expect(baseFrame250?.kpis.spice_delivered_t).toBeTypeOf('number');
    } finally {
      runtime.dispose();
    }
  });

  it('resolves dual backend feeds through createBackendTapeSource with full playback control', async () => {
    const source = createBackendTapeSource({
      policy: 'sentinel_full',
      fetchImpl: diskFetchImpl(),
    });
    try {
      await source.connect();
      expect(source.getStatus()).toBe('ready');
      expect(source.getTotalFrames()).toBe(288);
      expect(source.getCurrentTick()).toBe(1);
      source.control({ action: 'seek', value: 260 });
      expect(source.getCurrentTick()).toBe(260);
      const frame260 = source.getFrame(260);
      expect(frame260?.ledger_head.first_bad).toBe(255);
      expect(frame260?.chain.length).toBeGreaterThan(0);
    } finally {
      source.close();
    }
  });

  it('rejects a broken tape with field path and renders SourceErrorBanner without crashing', async () => {
    const brokenRuntime = createConnectRuntime({
      fetchImpl: makeBrokenTapeFetch((tape) => {
        const frames = tape.frames as Array<Record<string, unknown>>;
        const frame0 = frames[0] as Record<string, unknown>;
        const kpis = frame0.kpis as Record<string, unknown>;
        delete kpis.spice_delivered_t;
      }),
      getTapeUrl: (policy) => `/tapes/mock-${policy}.json.gz`,
    });
    void brokenRuntime;

    const directSource = new TapeSource({
      url: '/tapes/mock-sentinel_full.json.gz',
      fetchImpl: makeBrokenTapeFetch((tape) => {
        const frames = tape.frames as Array<Record<string, unknown>>;
        const frame0 = frames[0] as Record<string, unknown>;
        const kpis = frame0.kpis as Record<string, unknown>;
        delete kpis.spice_delivered_t;
      }),
    });

    try {
      await expect(directSource.connect()).rejects.toThrow();
      const err = directSource.getError();
      expect(err?.code).toBe('INVALID_SHAPE');
      expect(err?.path).toBe('frames[0].kpis.spice_delivered_t');

      render(
        <SourceErrorBanner
          title="Tape Load Error"
          code={err?.code ?? ''}
          message={err?.message ?? ''}
          path={err?.path}
        />,
      );
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByTestId('source-error-path')).toHaveTextContent(
        'frames[0].kpis.spice_delivered_t',
      );
    } finally {
      directSource.close();
    }
  });

  it('rejects a major contract_version mismatch and surfaces VERSION_MISMATCH details', async () => {
    const source = new TapeSource({
      url: '/tapes/mock-sentinel_full.json.gz',
      fetchImpl: makeBrokenTapeFetch((tape) => {
        const meta = tape.meta as Record<string, unknown>;
        meta.contract_version = '2.0.0';
      }),
    });

    try {
      await expect(source.connect()).rejects.toThrow();
      const err = source.getError();
      expect(err?.code).toBe('VERSION_MISMATCH');
      expect(err?.path).toBe('meta.contract_version');
      expect(err?.tapeVersion).toBe('2.0.0');
      expect(err?.expectedMajor).toBe(1);
    } finally {
      source.close();
    }
  });

  it('matches and executes keymapConfig actions (play/pause, speed, scrub, role, presentation)', async () => {
    const runtime = createConnectRuntime({ fetchImpl: diskFetchImpl() });
    try {
      await runtime.loadPolicyTape('sentinel_full');

      const space = keymapConfig.find((b) => b.action === 'togglePlay');
      expect(space && matchKeyBinding(new KeyboardEvent('keydown', { code: 'Space' }), space)).toBe(true);

      const shiftP = keymapConfig.find((b) => b.action === 'togglePresentation');
      expect(
        shiftP && matchKeyBinding(new KeyboardEvent('keydown', { key: 'P', shiftKey: true }), shiftP),
      ).toBe(true);

      executeKeyAction('speed4x', runtime);
      expect(runtime.store.useStore.getState().clock.speed).toBe(4);

      executeKeyAction('scrubForward', runtime);
      expect(runtime.store.getFrame()?.tick).toBe(11);

      executeKeyAction('scrubBack', runtime);
      expect(runtime.store.getFrame()?.tick).toBe(1);

      executeKeyAction('cycleRole', runtime);
      expect(runtime.store.useStore.getState().role.active).toBe('field');

      executeKeyAction('togglePresentation', runtime);
      expect(runtime.store.useStore.getState().flags.presentationMode).toBe(true);

      const focused = executeKeyAction('flyToEntity', runtime);
      expect(focused).toBe(true);
      expect(runtime.cameraFocusRef.current).not.toBeNull();
    } finally {
      runtime.dispose();
    }
  });
});




