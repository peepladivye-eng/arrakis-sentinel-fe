import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gzipTape, makeMockTapeData } from '../../scripts/fakeServer';
import type { PolicyName, Snapshot } from '../api/types';
import { TapeSource } from '../app/source';
import {
  computeAlpha,
  createSentinelStore,
  interpolateAllEntityPositions,
  interpolateEntityPos,
  lerp,
  lerpPos,
} from '../app/store';

function makeTapeFetchMap(ticks = 20, override?: Partial<Record<PolicyName, Uint8Array>>) {
  const map: Record<PolicyName, Uint8Array> = {
    baseline:
      override?.baseline ?? gzipTape(makeMockTapeData({ seed: 2027, policy: 'baseline', ticks })),
    sentinel_no_trust:
      override?.sentinel_no_trust ??
      gzipTape(makeMockTapeData({ seed: 2027, policy: 'sentinel_no_trust', ticks })),
    sentinel_full:
      override?.sentinel_full ??
      gzipTape(makeMockTapeData({ seed: 2027, policy: 'sentinel_full', ticks })),
  };

  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const key: PolicyName = url.includes('baseline')
      ? 'baseline'
      : url.includes('sentinel_no_trust')
        ? 'sentinel_no_trust'
        : 'sentinel_full';
    const bytes = map[key];
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new Response(copy, {
      status: 200,
      headers: { 'Content-Type': 'application/gzip' },
    });
  }) as unknown as typeof fetch;
}

describe('interpolation helpers', () => {
  it('computes clamped alpha and linearly interpolates scalars and positions', () => {
    expect(computeAlpha(100, 300, 300)).toBe(0);
    expect(computeAlpha(100, 300, 400)).toBe(0.5);
    expect(computeAlpha(100, 300, 600)).toBe(1);
    expect(computeAlpha(100, 300, 50)).toBe(0);
    expect(computeAlpha(200, 200, 250)).toBe(1);

    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(lerp(10, 20, 5)).toBe(20);
    expect(lerp(10, 20, -1)).toBe(10);

    const out: [number, number] = [0, 0];
    const result = lerpPos([2, 4], [10, 20], 0.5, out);
    expect(result).toBe(out);
    expect(out).toEqual([6, 12]);
  });

  it('interpolates entity positions between prevFrame and currFrame', () => {
    const tape = makeMockTapeData({ seed: 5, ticks: 3 });
    const prev = tape.frames[0] ?? null;
    const curr = tape.frames[1] ?? null;
    expect(prev).not.toBeNull();
    expect(curr).not.toBeNull();
    if (!prev || !curr) return;

    const prevHarv = prev.entities.find((e) => e.id === 'harv-1');
    const currHarv = curr.entities.find((e) => e.id === 'harv-1');
    expect(prevHarv).toBeDefined();
    expect(currHarv).toBeDefined();
    if (!prevHarv || !currHarv) return;

    const mid = interpolateEntityPos('harv-1', prev, curr, 0.5);
    expect(mid).toEqual([
      (prevHarv.pos[0] + currHarv.pos[0]) / 2,
      (prevHarv.pos[1] + currHarv.pos[1]) / 2,
    ]);

    expect(interpolateEntityPos('missing-id', prev, curr, 0.5)).toBeNull();

    const all = interpolateAllEntityPositions(prev, curr, 0.5);
    expect(all.get('harv-1')).toEqual(mid);
    expect(all.size).toBe(curr.entities.length);

    // Lost entity snaps to its final recorded position.
    const lostCurr: Snapshot = {
      ...curr,
      entities: curr.entities.map((e) => (e.id === 'harv-1' ? { ...e, status: 'lost' } : e)),
    };
    expect(interpolateEntityPos('harv-1', prev, lostCurr, 0.2)).toEqual(currHarv.pos);
  });
});

describe('createSentinelStore', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reloads policy tape and lands on the exact same tick on setPolicy', async () => {
    const fetchImpl = makeTapeFetchMap(20);
    const bundle = createSentinelStore({
      initialPolicy: 'sentinel_full',
      sourceFactory: (policy, targetTick) =>
        new TapeSource({
          url: `/tapes/${policy}.tape.gz`,
          initialTick: targetTick,
          fetchImpl,
        }),
    });

    await bundle.useStore.getState().setPolicy('sentinel_full');
    bundle.useStore.getState().seek(13);
    bundle.useStore.getState().setSpeed(4);
    expect(bundle.getFrame()?.tick).toBe(13);
    expect(bundle.getFrame()?.policy).toBe('sentinel_full');

    await bundle.useStore.getState().setPolicy('baseline');
    expect(bundle.useStore.getState().policy.active).toBe('baseline');
    expect(bundle.useStore.getState().policy.loading).toBe(false);
    expect(bundle.getFrame()?.tick).toBe(13);
    expect(bundle.getFrame()?.policy).toBe('baseline');
    expect(bundle.useStore.getState().clock.tick).toBe(13);
    expect(bundle.useStore.getState().clock.speed).toBe(4);

    await bundle.useStore.getState().cyclePolicy();
    expect(bundle.useStore.getState().policy.active).toBe('sentinel_no_trust');
    expect(bundle.getFrame()?.tick).toBe(13);
    expect(bundle.getFrame()?.policy).toBe('sentinel_no_trust');

    bundle.dispose();
  });

  it('sets visible error state when setPolicy loads an invalid tape', async () => {
    const invalidBytes = gzipTape(makeMockTapeData({ contractVersion: '9.0.0', policy: 'baseline' }));
    const fetchImpl = makeTapeFetchMap(10, { baseline: invalidBytes });
    const bundle = createSentinelStore({
      initialPolicy: 'sentinel_full',
      sourceFactory: (policy, targetTick) =>
        new TapeSource({
          url: `/tapes/${policy}.tape.gz`,
          initialTick: targetTick,
          fetchImpl,
        }),
    });

    await expect(bundle.useStore.getState().setPolicy('baseline')).rejects.toThrow();
    expect(bundle.useStore.getState().clock.status).toBe('error');
    expect(bundle.useStore.getState().clock.error?.code).toBe('VERSION_MISMATCH');
    expect(bundle.useStore.getState().policy.loading).toBe(false);
    bundle.dispose();
  });

  it('does not re-render unrelated slice selectors on frame change and caps clock updates at 8 Hz', () => {
    vi.useFakeTimers();
    let clockNow = 1000;
    const tape = makeMockTapeData({ seed: 11, ticks: 20 });

    const bundle = createSentinelStore({
      maxUpdateHz: 8,
      now: () => clockNow,
    });

    const renders = {
      selection: 0,
      layers: 0,
      policy: 0,
      role: 0,
      flags: 0,
      clockTick: 0,
    };
    const seenTicks: number[] = [];

    function Probe() {
      bundle.useStore((s) => s.selection);
      renders.selection += 1;
      return null;
    }
    function LayersProbe() {
      bundle.useStore((s) => s.layers);
      renders.layers += 1;
      return null;
    }
    function PolicyProbe() {
      bundle.useStore((s) => s.policy);
      renders.policy += 1;
      return null;
    }
    function RoleProbe() {
      bundle.useStore((s) => s.role);
      renders.role += 1;
      return null;
    }
    function FlagsProbe() {
      bundle.useStore((s) => s.flags);
      renders.flags += 1;
      return null;
    }
    function ClockProbe() {
      const tick = bundle.useStore((s) => s.clock.tick);
      renders.clockTick += 1;
      seenTicks.push(tick);
      return null;
    }

    render(
      <>
        <Probe />
        <LayersProbe />
        <PolicyProbe />
        <RoleProbe />
        <FlagsProbe />
        <ClockProbe />
      </>,
    );

    expect(renders.selection).toBe(1);
    expect(renders.layers).toBe(1);
    expect(renders.policy).toBe(1);
    expect(renders.role).toBe(1);
    expect(renders.flags).toBe(1);
    expect(renders.clockTick).toBe(1);

    // Push 10 frames (ticks 1..10) within 100ms (100 Hz burst).
    act(() => {
      for (let i = 1; i <= 10; i += 1) {
        clockNow = 1000 + (i - 1) * 10;
        const frame = tape.frames[i];
        if (frame) bundle.ingestFrame(frame);
      }
    });

    // Ref-style getters always hold the exact latest and previous frames immediately.
    expect(bundle.getFrame()?.tick).toBe(10);
    expect(bundle.getPrevFrame()?.tick).toBe(9);

    // Unrelated selectors did NOT re-render at all.
    expect(renders.selection).toBe(1);
    expect(renders.layers).toBe(1);
    expect(renders.policy).toBe(1);
    expect(renders.role).toBe(1);
    expect(renders.flags).toBe(1);

    // Only the initial flush (tick 1) fired within the 125ms window (1 extra render after mount).
    expect(renders.clockTick).toBe(2);
    expect(seenTicks[seenTicks.length - 1]).toBe(1);

    // Advance past 125ms -> trailing flush delivers latest tick (10).
    act(() => {
      clockNow = 1130;
      vi.advanceTimersByTime(130);
    });
    expect(renders.clockTick).toBe(3);
    expect(seenTicks[seenTicks.length - 1]).toBe(10);
    expect(renders.selection).toBe(1);
    expect(renders.layers).toBe(1);
    expect(renders.policy).toBe(1);
    expect(renders.role).toBe(1);
    expect(renders.flags).toBe(1);

    // Verify slice actions update only their own slice.
    act(() => {
      bundle.useStore.getState().selectEntity('harv-1');
      bundle.useStore.getState().toggleLayer('risk');
      bundle.useStore.getState().setRole('auditor');
      bundle.useStore.getState().toggleFlag('demoMode');
    });
    expect(bundle.useStore.getState().selection.entityId).toBe('harv-1');
    expect(bundle.useStore.getState().layers.risk).toBe(false);
    expect(bundle.useStore.getState().role.active).toBe('auditor');
    expect(bundle.useStore.getState().flags.demoMode).toBe(true);

    bundle.dispose();
  });
});
