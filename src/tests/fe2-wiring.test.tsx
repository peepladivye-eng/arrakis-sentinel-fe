import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SourceErrorBanner } from '../app/source';
import { executeKeyAction, matchKeyBinding } from '../connect/keyboard';
import { mapIntegrityPanelProps } from '../connect/panels/core/mappers';
import { createConnectRuntime } from '../connect/runtime';
import { keymapConfig } from '../config/keymap.config';

const rootDir = path.resolve(__dirname, '..', '..');

let cachedMiniTapeJson: string | null = null;
function getMiniTapeClone(): Record<string, unknown> {
  if (!cachedMiniTapeJson) {
    const filePath = path.join(rootDir, 'public', 'tapes', 'mock-sentinel_full.json.gz');
    const full = JSON.parse(gunzipSync(fs.readFileSync(filePath)).toString('utf8')) as {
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

function makeTapeFetchFromDisk(): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    const filename = url.split('?')[0]?.split('/').pop() ?? '';
    const filePath = path.join(rootDir, 'public', 'tapes', filename);
    if (!fs.existsSync(filePath)) {
      return new Response(null, { status: 404, statusText: 'Not Found' });
    }
    const bytes = fs.readFileSync(filePath);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new Response(copy, {
      status: 200,
      headers: { 'Content-Type': 'application/gzip' },
    });
  }) as unknown as typeof fetch;
}

function makeBrokenTapeFetch(mutate: (tape: Record<string, unknown>) => void): typeof fetch {
  const broken = getMiniTapeClone();
  mutate(broken);
  const gz = gzipSync(Buffer.from(JSON.stringify(broken), 'utf8'));
  return (async () => {
    const copy = new Uint8Array(gz.byteLength);
    copy.set(gz);
    return new Response(copy, {
      status: 200,
      headers: { 'Content-Type': 'application/gzip' },
    });
  }) as unknown as typeof fetch;
}

describe('FE-2 wiring integration', () => {
  it('loads mock-sentinel_full.json.gz, delivers sensor_spoof alert at tick 200 and ledger_tamper at block 255 at tick 260', async () => {
    const runtime = createConnectRuntime({ fetchImpl: makeTapeFetchFromDisk() });
    try {
      await runtime.loadPolicyTape('sentinel_full');

      expect(runtime.store.useStore.getState().clock.status).toBe('ready');
      expect(runtime.store.useStore.getState().clock.totalTicks).toBe(288);
      expect(runtime.isActiveTapeMock()).toBe(true);
      expect(runtime.getWorld()?.elevation_b64).toBeTypeOf('string');

      // Jump to tick 200 -> sensor_spoof active & alert present in store and Integrity adapter.
      runtime.store.useStore.getState().seek(200);
      const frame200 = runtime.store.getFrame();
      expect(frame200?.tick).toBe(200);
      expect(frame200?.active_events.some((e) => e.type === 'sensor_spoof')).toBe(true);
      expect(frame200?.alerts.some((a) => a.id === 'alert-spoof-start-200')).toBe(true);

      const integrity200 = mapIntegrityPanelProps(frame200, runtime.getFrames(), true);
      expect(integrity200.activeAlerts.some((a) => a.id === 'alert-spoof-start-200')).toBe(true);
      expect(integrity200.breakAlert).toContain('sensor-1');
      expect(integrity200.firstBadIndex).toBeNull();

      // Jump to tick 260 -> ledger_tamper at block 255 present in store and Integrity adapter.
      runtime.store.useStore.getState().seek(260);
      const frame260 = runtime.store.getFrame();
      expect(frame260?.tick).toBe(260);
      expect(frame260?.active_events.some((e) => e.type === 'ledger_tamper')).toBe(true);
      expect(frame260?.ledger_head.ok).toBe(false);
      expect(frame260?.ledger_head.first_bad).toBe(255);

      const integrity260 = mapIntegrityPanelProps(frame260, runtime.getFrames(), true);
      expect(integrity260.firstBadIndex).toBe(255);
      expect(integrity260.breakAlert).toContain('255');
      expect(integrity260.blocks.some((b) => b.index === 255)).toBe(true);
    } finally {
      runtime.dispose();
    }
  });

  it('switches policies at the same tick and updates KPIs/alerts', async () => {
    const runtime = createConnectRuntime({ fetchImpl: makeTapeFetchFromDisk() });
    try {
      await runtime.loadPolicyTape('sentinel_full');
      runtime.store.useStore.getState().seek(250);
      expect(runtime.store.getFrame()?.kpis.harvesters_lost).toBe(0);

      await runtime.loadPolicyTape('baseline');
      expect(runtime.store.useStore.getState().policy.active).toBe('baseline');
      expect(runtime.store.getFrame()?.tick).toBe(250);
      expect(runtime.store.getFrame()?.kpis.harvesters_lost).toBe(1);
    } finally {
      runtime.dispose();
    }
  });

  it('rejects a broken tape with field path and renders SourceErrorBanner without crashing', async () => {
    const brokenRuntime = createConnectRuntime({
      fetchImpl: makeBrokenTapeFetch((tape) => {
        const frames = tape.frames as Array<Record<string, unknown>>;
        const frame0 = frames[0] as Record<string, unknown>;
        const kpis = frame0.kpis as Record<string, unknown>;
        delete kpis.spice_delivered;
      }),
    });

    try {
      await expect(brokenRuntime.loadPolicyTape('sentinel_full')).rejects.toThrow();
      const err = brokenRuntime.store.useStore.getState().clock.error;
      expect(err?.code).toBe('INVALID_SHAPE');
      expect(err?.path).toBe('frames[0].kpis.spice_delivered');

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
        'frames[0].kpis.spice_delivered',
      );
    } finally {
      brokenRuntime.dispose();
    }
  });

  it('rejects a major contract_version mismatch and surfaces VERSION_MISMATCH details', async () => {
    const mismatchRuntime = createConnectRuntime({
      fetchImpl: makeBrokenTapeFetch((tape) => {
        const meta = tape.meta as Record<string, unknown>;
        meta.contract_version = '2.0.0';
      }),
    });

    try {
      await expect(mismatchRuntime.loadPolicyTape('sentinel_full')).rejects.toThrow();
      const err = mismatchRuntime.store.useStore.getState().clock.error;
      expect(err?.code).toBe('VERSION_MISMATCH');
      expect(err?.path).toBe('meta.contract_version');
      expect(err?.tapeVersion).toBe('2.0.0');
      expect(err?.expectedMajor).toBe(1);
    } finally {
      mismatchRuntime.dispose();
    }
  });

  it('matches and executes keymapConfig actions (play/pause, speed, scrub, role, presentation)', async () => {
    const runtime = createConnectRuntime({ fetchImpl: makeTapeFetchFromDisk() });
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
      expect(runtime.store.getFrame()?.tick).toBe(10);

      executeKeyAction('scrubBack', runtime);
      expect(runtime.store.getFrame()?.tick).toBe(0);

      executeKeyAction('cycleRole', runtime);
      expect(runtime.store.useStore.getState().role.active).toBe('field');

      executeKeyAction('togglePresentation', runtime);
      expect(runtime.store.useStore.getState().flags.presentationMode).toBe(true);

      // Fly-to focuses the selected entity via cameraFocusRef.
      const focused = executeKeyAction('flyToEntity', runtime);
      expect(focused).toBe(true);
      expect(runtime.cameraFocusRef.current).not.toBeNull();
    } finally {
      runtime.dispose();
    }
  });
});
