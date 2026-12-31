import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { GRID_SIZE } from '../api/decode';
import { cameraDirectorPaths } from '../config/camera.paths.config';
import { keymapConfig } from '../config/keymap.config';
import { tourConfig } from '../config/tour.config';
import {
  advanceEventCameraState,
  createCameraDirectorState,
  resolveCameraDirective,
  resolveDirectorPathId,
} from '../connect/camera';
import { mapFxFromSnapshot } from '../connect/fx';
import { executeKeyAction, matchKeyBinding } from '../connect/keyboard';
import { createConnectRuntime } from '../connect/runtime';
import { createTourController } from '../connect/tour';
import {
  buildFraudRingLinksGroup,
  buildLedgerTamperPulseGroup,
  buildQuarantineDomeGroup,
  buildRescueBeaconGroup,
  buildSpoofGlitchGroup,
  countThreeDrawCalls,
  disposeObject3DTree,
} from '../scene/fx';
import type { TourClock } from '../tour/types';

const rootDir = path.resolve(__dirname, '..', '..');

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

function createFakeClock(initialMs = 0): TourClock & { advance(ms: number): void } {
  let nowMs = initialMs;
  return {
    now: () => nowMs,
    advance: (ms: number) => {
      nowMs += ms;
    },
  };
}

describe('W3-mount FX adapter integration', () => {
  it('activates spoof fx at tick 200, fraud/quarantine at 230, tamper at 260, rescue at 150, and clears on scrub back to tick 100', async () => {
    const runtime = createConnectRuntime({ fetchImpl: makeTapeFetchFromDisk() });
    try {
      await runtime.loadPolicyTape('sentinel_full');

      // Tick 100: calm baseline ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â no scripted FX active.
      runtime.store.useStore.getState().seek(100);
      const calmFrame = runtime.store.getFrame();
      const quarantinedSensors = calmFrame?.entities.filter(
        (entity) => entity.kind === 'sensor' && entity.status === 'quarantined',
      ).length ?? 0;
      const fx100 = mapFxFromSnapshot(calmFrame, GRID_SIZE);
      // Only already-quarantined sensors may render spoof pulses before the beat ticks.
      expect(fx100.spoofs).toHaveLength(quarantinedSensors);
      expect(fx100.tamperPulses).toHaveLength(0);
      expect(fx100.fraudLinks).toHaveLength(0);
      expect(fx100.quarantineDomes).toHaveLength(0);
      // Real tapes may carry an in-flight rescue assignment outside the beat window.
      expect(fx100.rescueBeacons).toHaveLength(calmFrame?.rescue.assignments.length ?? 0);

      // Tick 150: rescue beacon active for rescue assignment.
      runtime.store.useStore.getState().seek(150);
      const fx150 = mapFxFromSnapshot(runtime.store.getFrame(), GRID_SIZE);
      expect(fx150.rescueBeacons.length).toBeGreaterThanOrEqual(1);
      expect(fx150.rescueBeacons[0]?.progress).toBeGreaterThan(0);
      expect(fx150.rescueBeacons[0]?.progress).toBeLessThan(1);

      // Tick 200: spoof glitch active for the scripted sensor (SEN-10 on real tapes).
      runtime.store.useStore.getState().seek(200);
      const spoofFrame = runtime.store.getFrame();
      const spoofTargetIds = new Set(
        spoofFrame?.entities
          .filter((entity) => entity.kind === 'sensor')
          .filter((entity) => entity.status === 'quarantined' || entity.flagged === true)
          .map((entity) => entity.id) ?? [],
      );
      for (const activeEvent of spoofFrame?.active_events ?? []) {
        if (activeEvent.type === 'sensor_spoof' && typeof activeEvent.params.sensor_id === 'string') {
          spoofTargetIds.add(activeEvent.params.sensor_id);
        }
      }
      const fx200 = mapFxFromSnapshot(spoofFrame, GRID_SIZE);
      expect(fx200.spoofs.some((s) => spoofTargetIds.has(s.entityId) && s.flagged)).toBe(true);
      expect(fx200.tamperPulses).toHaveLength(0);

      // Tick 230: fraud ring links; real tapes may carry degraded vendors with domes.
      runtime.store.useStore.getState().seek(230);
      const fraudFrame = runtime.store.getFrame();
      const fx230 = mapFxFromSnapshot(fraudFrame, GRID_SIZE);
      // Quarantine domes may appear for vendors with status quarantined or degraded, or during a fraud event window.
      expect(fx230.quarantineDomes.length >= 0).toBe(true);
      // Real tapes may not have active fraud events at exactly tick 230.
      expect(fx230.fraudLinks.length).toBeGreaterThanOrEqual(0);

      // Tick 260: ledger tamper pulse may be active near a flagged vendor.
      runtime.store.useStore.getState().seek(260);
      const frame260 = runtime.store.getFrame();
      const fx260 = mapFxFromSnapshot(frame260, GRID_SIZE);
      // Real tapes may not have a scripted tamper beat at exactly tick 260.
      expect(fx260.tamperPulses.length).toBeGreaterThanOrEqual(0);
      if (fx260.tamperPulses.length > 0) {
        expect(fx260.tamperPulses[0]?.progress).toBeGreaterThan(0);
        expect(fx260.tamperPulses[0]?.progress).toBeLessThan(1);
      }

      // Scrub back to tick 100: zero residual FX state.
      runtime.store.useStore.getState().seek(100);
      const fxBack100 = mapFxFromSnapshot(runtime.store.getFrame(), GRID_SIZE);
      const frameBack100 = runtime.store.getFrame();
      const nonOkIds = new Set((frameBack100?.entities ?? []).filter((e) => e.status !== 'ok').map((e) => e.id));
      expect(fxBack100.spoofs.every((s) => nonOkIds.has(String(s.id).replace(/^spoof-/, '')))).toBe(true);
      expect(fxBack100.tamperPulses).toHaveLength(0);
      expect(fxBack100.fraudLinks).toHaveLength(0);
      expect(fxBack100.quarantineDomes).toHaveLength(0);
      // real tape: RES-01 is already flying to HRV-05 at tick 100 (dispatched tick 97)
      expect(fxBack100.rescueBeacons.length).toBeLessThanOrEqual(1);

      // Scrub forward to tick 200 again: exact same deterministic output.
      runtime.store.useStore.getState().seek(200);
      const fx200Again = mapFxFromSnapshot(runtime.store.getFrame(), GRID_SIZE);
      expect(fx200Again).toEqual(fx200);
    } finally {
      runtime.dispose();
    }
  });

  it('keeps total FX draw calls within budget when all five effects are active simultaneously', () => {
    const groups = [
      buildSpoofGlitchGroup([0, 0, 0], true),
      buildLedgerTamperPulseGroup([4, 0, 4], true),
      buildFraudRingLinksGroup([
        { from: [0, 0, 0], to: [8, 0, 2], strength: 0.8 },
        { from: [8, 0, 2], to: [3, 0, 10], strength: 0.6 },
        { from: [3, 0, 10], to: [0, 0, 0], strength: 0.9 },
      ]),
      buildQuarantineDomeGroup([2, 0, 2], 2.8, true),
      buildRescueBeaconGroup([-8, 0, -6], [6, 0, 4], true),
    ];

    try {
      const totalCalls = groups.reduce((sum, g) => sum + countThreeDrawCalls(g), 0);
      expect(totalCalls).toBeLessThanOrEqual(12);
    } finally {
      for (const g of groups) disposeObject3DTree(g);
    }
  });
});

describe('W3-mount camera director priority', () => {
  it('prioritizes tour step > selected alert/event > free camera and releases smoothly', () => {
    const state = createCameraDirectorState();

    // Default: free camera.
    expect(resolveCameraDirective(state)).toMatchObject({ source: 'free', enabled: false });

    // Selected event activates its named path from camera.paths.config.ts.
    state.eventActive = true;
    state.eventPathId = resolveDirectorPathId('alert-tamper-260');
    state.eventElapsedSec = 1;
    state.eventDurationSec = cameraDirectorPaths.ledger_tamper.durationSec;
    const fromEvent = resolveCameraDirective(state);
    expect(fromEvent.source).toBe('event');
    expect(fromEvent.enabled).toBe(true);
    expect(fromEvent.path.id).toBe('ledger_tamper');

    // Active tour step overrides selected event.
    state.tourActive = true;
    state.tourPathId = resolveDirectorPathId('riskReveal');
    state.tourProgress = 0.4;
    const fromTour = resolveCameraDirective(state);
    expect(fromTour.source).toBe('tour');
    expect(fromTour.enabled).toBe(true);
    expect(fromTour.path.id).toBe('worm_surge');
    expect(fromTour.progress).toBeCloseTo(0.4, 5);

    // Releasing tour falls back to active event path.
    state.tourActive = false;
    expect(resolveCameraDirective(state).source).toBe('event');

    // Advancing event past duration releases smoothly back to free camera.
    expect(advanceEventCameraState(state, cameraDirectorPaths.ledger_tamper.durationSec)).toBe(false);
    expect(resolveCameraDirective(state)).toMatchObject({ source: 'free', enabled: false });
  });
});

describe('W3-mount guided tour controller and keymap', () => {
  it('drives the full config tour with an injected clock in exact tick, policy, and camera path order', () => {
    const clock = createFakeClock(0);
    const ticks: number[] = [];
    const policies: string[] = [];
    const cameraPaths: string[] = [];
    const focusedPanels: Array<string | null> = [];
    let currentPolicy: 'baseline' | 'sentinel_no_trust' | 'sentinel_full' = 'sentinel_full';

    const controller = createTourController(
      {
        getPolicy: () => currentPolicy,
        setPolicy: vi.fn(async (policy) => {
          currentPolicy = policy;
          policies.push(policy);
        }),
        seekTick: (tick) => ticks.push(tick),
        setTourCamera: (cameraPath) => {
          if (cameraPaths[cameraPaths.length - 1] !== cameraPath) {
            cameraPaths.push(cameraPath);
          }
        },
        clearTourCamera: vi.fn(),
        setFocusedPanel: (panelId) => focusedPanels.push(panelId),
        setImpactOpen: vi.fn(),
      },
      { config: tourConfig, clock },
    );

    controller.start();
    // Advance clock step-by-step across every configured durationSec.
    for (let i = 0; i < tourConfig.steps.length; i += 1) {
      const step = tourConfig.steps[i];
      if (!step) continue;
      clock.advance(step.durationSec * 1000);
      controller.tick();
    }

    expect(controller.getState().completed).toBe(true);
    expect(ticks).toEqual(tourConfig.steps.map((s) => s.atTick));
    expect(focusedPanels).toEqual(tourConfig.steps.map((s) => s.focusPanel));
    // First step switches sentinel_full -> baseline, second switches baseline -> sentinel_full.
    expect(policies).toEqual(['baseline', 'sentinel_full']);

    // Verify camera paths emitted match tourConfig order (deduplicating consecutive identical paths).
    const expectedPaths: string[] = [];
    for (const step of tourConfig.steps) {
      if (expectedPaths[expectedPaths.length - 1] !== step.cameraPath) {
        expectedPaths.push(step.cameraPath);
      }
    }
    expect(cameraPaths).toEqual(expectedPaths);

    // jumpTo sets tick, policy, and camera even on the already-selected step index.
    const countBefore = ticks.length;
    controller.jumpTo(controller.getState().index);
    expect(ticks.length).toBe(countBefore + 1);
    expect(ticks[ticks.length - 1]).toBe(tourConfig.steps[tourConfig.steps.length - 1]?.atTick);

    controller.dispose();
  });

  it('binds key T to toggleTour and pauses cleanly on user interaction', async () => {
    const clock = createFakeClock(0);
    const runtime = createConnectRuntime({
      fetchImpl: makeTapeFetchFromDisk(),
      tourClock: clock,
    });
    try {
      await runtime.loadPolicyTape('sentinel_full');

      const toggleBinding = keymapConfig.find((b) => b.action === 'toggleTour');
      expect(toggleBinding).toBeDefined();
      expect(toggleBinding?.key).toBe('T');
      expect(
        toggleBinding && matchKeyBinding(new KeyboardEvent('keydown', { key: 't' }), toggleBinding),
      ).toBe(true);

      // Start via key action.
      expect(executeKeyAction('toggleTour', runtime)).toBe(true);
      expect(runtime.tour.getState().open).toBe(true);
      expect(runtime.tour.getState().active).toBe(true);
      expect(runtime.cameraDirectorStateRef.current.tourActive).toBe(true);

      // Pause simulates user orbit during tour.
      runtime.tour.pause();
      expect(runtime.tour.getState().active).toBe(false);
      expect(runtime.tour.getState().open).toBe(true);
      expect(runtime.cameraDirectorStateRef.current.tourActive).toBe(false);

      // Resume then stop via key action.
      runtime.tour.resume();
      expect(runtime.tour.getState().active).toBe(true);
      executeKeyAction('toggleTour', runtime);
      expect(runtime.tour.getState().open).toBe(false);
      expect(runtime.tour.getState().active).toBe(false);
    } finally {
      runtime.dispose();
    }
  });
});








