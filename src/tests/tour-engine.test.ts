import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../config/copy';
import { tourConfig, tourTotalDurationSec } from '../config/tour.config';
import { layoutConfig } from '../layout/layout.config';
import { SCRIPTED_EVENT_TICKS } from '../mock/seeded/buildMockTape';
import { cameraPathsConfig } from '../scene/camera/cameraPaths.config';
import {
  createTourEngine,
  resolveCopyKey,
  validateTourConfig,
  type TourClock,
  type TourConfig,
  type TourStepEvent,
} from '../tour';

function createFakeClock(initialMs = 0): TourClock & { advance(ms: number): void; set(ms: number): void } {
  let nowMs = initialMs;
  return {
    now: () => nowMs,
    advance(ms: number) {
      nowMs += ms;
    },
    set(ms: number) {
      nowMs = ms;
    },
  };
}

const sampleTour: TourConfig = {
  id: 'sample-tour',
  version: '1.0.0',
  targetDurationSec: 30,
  steps: [
    {
      id: 's1',
      atTick: 10,
      durationSec: 10,
      cameraPath: 'establishingOrbit',
      focusPanel: 'top-bar',
      caption: 'tour.steps.establishing',
      policy: 'baseline',
    },
    {
      id: 's2',
      atTick: 20,
      durationSec: 12,
      cameraPath: 'riskReveal',
      focusPanel: 'threat-oracle',
      caption: 'tour.steps.storm',
      policy: 'sentinel_full',
    },
    {
      id: 's3',
      atTick: 30,
      durationSec: 8,
      cameraPath: 'ledgerShock',
      focusPanel: null,
      caption: 'tour.steps.ledgerTamper',
      policy: 'sentinel_full',
    },
  ],
};

describe('createTourEngine', () => {
  it('navigates steps in order with next/prev and clamps at boundaries', () => {
    const events: TourStepEvent[] = [];
    const clock = createFakeClock(1000);
    const engine = createTourEngine(sampleTour, {
      clock,
      callbacks: { onStep: (event) => events.push(event) },
    });

    expect(engine.currentIndex()).toBe(0);
    expect(engine.currentStep().id).toBe('s1');

    // prev at index 0 is a no-op
    expect(engine.prev().id).toBe('s1');
    expect(events).toHaveLength(0);

    // next advances through steps
    expect(engine.next().id).toBe('s2');
    expect(engine.currentIndex()).toBe(1);
    expect(engine.next().id).toBe('s3');
    expect(engine.currentIndex()).toBe(2);

    // next at final step clamps cleanly
    expect(engine.next().id).toBe('s3');
    expect(engine.currentIndex()).toBe(2);

    // prev walks back
    expect(engine.prev().id).toBe('s2');
    expect(engine.currentIndex()).toBe(1);

    expect(events.map((e) => ({ index: e.index, prev: e.previousIndex, reason: e.reason }))).toEqual([
      { index: 1, prev: 0, reason: 'next' },
      { index: 2, prev: 1, reason: 'next' },
      { index: 1, prev: 2, reason: 'prev' },
    ]);
  });

  it('supports jumpTo with clamping and resets step progress', () => {
    const events: TourStepEvent[] = [];
    const clock = createFakeClock(0);
    const engine = createTourEngine(sampleTour, {
      clock,
      callbacks: { onStep: (event) => events.push(event) },
    });

    engine.start();
    clock.advance(4000);
    expect(engine.progress().stepProgress).toBeCloseTo(0.4, 5);

    expect(engine.jumpTo(2).id).toBe('s3');
    expect(engine.currentIndex()).toBe(2);
    expect(engine.progress().stepProgress).toBe(0);
    expect(engine.progress().totalElapsedMs).toBe(22_000);

    // Clamps negative and overflowing indices
    expect(engine.jumpTo(-5).id).toBe('s1');
    expect(engine.currentIndex()).toBe(0);
    expect(engine.jumpTo(99).id).toBe('s3');
    expect(engine.currentIndex()).toBe(2);

    // Rejects non-finite index
    expect(() => engine.jumpTo(Number.NaN)).toThrow(RangeError);

    expect(events.map((e) => e.reason)).toEqual(['start', 'jump', 'jump', 'jump']);
  });

  it('uses injected clock for progress, pause/resume, auto-advance, and completion', () => {
    const clock = createFakeClock(5000);
    const onStep = vi.fn();
    const onComplete = vi.fn();
    const engine = createTourEngine(sampleTour, {
      clock,
      callbacks: { onStep, onComplete },
    });

    expect(engine.isActive()).toBe(false);
    expect(engine.progress().stepProgress).toBe(0);

    engine.start();
    expect(engine.isActive()).toBe(true);
    expect(onStep).toHaveBeenCalledTimes(1);

    clock.advance(5000);
    const mid = engine.progress();
    expect(mid.elapsedMs).toBe(5000);
    expect(mid.stepProgress).toBeCloseTo(0.5, 5);
    expect(mid.totalElapsedMs).toBe(5000);
    expect(mid.totalDurationMs).toBe(30_000);
    expect(mid.totalProgress).toBeCloseTo(5 / 30, 5);

    // Pause freezes elapsed progress even as the clock moves forward
    engine.pause();
    expect(engine.isActive()).toBe(false);
    clock.advance(60_000);
    expect(engine.progress().elapsedMs).toBe(5000);

    // Resume continues from the paused offset
    engine.resume();
    expect(engine.isActive()).toBe(true);
    clock.advance(8000); // 5000 + 8000 = 13000 -> crosses 10s step into step 1 with 3s carryover
    const afterAdvance = engine.tick();
    expect(afterAdvance.index).toBe(1);
    expect(afterAdvance.elapsedMs).toBe(3000);
    expect(afterAdvance.stepProgress).toBeCloseTo(3 / 12, 5);
    expect(onStep).toHaveBeenLastCalledWith(
      expect.objectContaining({ index: 1, previousIndex: 0, reason: 'advance' }),
    );

    // Advance past remaining steps (9s left in step 1 + 8s in step 2 = 17s)
    clock.advance(25_000);
    const done = engine.tick();
    expect(done.completed).toBe(true);
    expect(done.active).toBe(false);
    expect(done.index).toBe(2);
    expect(done.stepProgress).toBe(1);
    expect(done.totalProgress).toBe(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(2, expect.objectContaining({ id: 's3' }));
  });

  it('throws when initialized with zero steps', () => {
    expect(() =>
      createTourEngine({
        id: 'empty',
        version: '1.0.0',
        targetDurationSec: 10,
        steps: [],
      }),
    ).toThrow(/at least one step/);
  });

  it('keeps src/tour free of store, Snapshot, and UI imports', () => {
    const tourDir = path.resolve(__dirname, '..', 'tour');
    const files = fs.readdirSync(tourDir).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(path.join(tourDir, file), 'utf8');
      expect(content).not.toMatch(/from\s+['"]react['"]/);
      expect(content).not.toMatch(/from\s+['"]zustand['"]/);
      expect(content).not.toMatch(/app\/store/);
      expect(content).not.toMatch(/api\/types/);
    }
  });
});

describe('validateTourConfig and tourConfig data', () => {
  const copyRecord = copy as unknown as Readonly<Record<string, unknown>>;
  const validCameraPaths = Object.keys(cameraPathsConfig.paths);
  const validFocusPanels = Object.keys(layoutConfig.regions).flatMap((regionKey) => {
    const region = layoutConfig.regions[regionKey as keyof typeof layoutConfig.regions];
    return region.panels.map((p) => p.id);
  });

  it('validates the real 90-second tourConfig against copy, camera paths, and panel IDs', () => {
    const result = validateTourConfig(tourConfig, {
      copy: copyRecord,
      cameraPaths: validCameraPaths,
      focusPanels: validFocusPanels,
    });

    expect(result.issues).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.totalDurationSec).toBe(90);
    expect(tourTotalDurationSec).toBe(90);

    // Opens on baseline losing a harvester, then sentinel_full saving it
    expect(tourConfig.steps[0]?.policy).toBe('baseline');
    expect(tourConfig.steps[0]?.atTick).toBe(SCRIPTED_EVENT_TICKS.sensorSpoof + 5);
    expect(tourConfig.steps[1]?.policy).toBe('sentinel_full');

    // Includes all five scripted mock event ticks
    const ticks = tourConfig.steps.map((s) => s.atTick);
    expect(ticks).toContain(SCRIPTED_EVENT_TICKS.storm);
    expect(ticks).toContain(SCRIPTED_EVENT_TICKS.wormSurge);
    expect(ticks).toContain(SCRIPTED_EVENT_TICKS.sensorSpoof);
    expect(ticks).toContain(SCRIPTED_EVENT_TICKS.fraudBurst);
    expect(ticks).toContain(SCRIPTED_EVENT_TICKS.ledgerTamper);
  });

  it('rejects non-increasing ticks within the same tour or chapter', () => {
    const [s0, s1, s2] = sampleTour.steps;
    if (!s0 || !s1 || !s2) throw new Error('Expected 3 sample steps');

    const badTicks: TourConfig = {
      ...sampleTour,
      steps: [
        s0,
        { ...s1, atTick: 10 }, // equal
        { ...s2, atTick: 5 }, // decreasing
      ],
    };

    const result = validateTourConfig(badTicks, { copy: copyRecord });
    expect(result.valid).toBe(false);
    expect(result.issues.map((i) => i.path)).toEqual(['steps[1].atTick', 'steps[2].atTick']);
  });

  it('allows a rewind between chapters, and rejects it when requireGlobalIncreasingTicks is true', () => {
    const [s0, s1, s2] = sampleTour.steps;
    if (!s0 || !s1 || !s2) throw new Error('Expected 3 sample steps');

    const chaptered: TourConfig = {
      id: 'chaptered',
      version: '1.0.0',
      targetDurationSec: 20,
      steps: [
        { ...s0, chapter: 'open', atTick: 205 },
        { ...s1, chapter: 'open', atTick: 206 },
        { ...s2, chapter: 'story', atTick: 120 },
      ],
    };

    expect(validateTourConfig(chaptered, { copy: copyRecord }).valid).toBe(true);
    const strict = validateTourConfig(chaptered, {
      copy: copyRecord,
      requireGlobalIncreasingTicks: true,
    });
    expect(strict.valid).toBe(false);
    expect(strict.issues.some((i) => i.path === 'steps[2].atTick')).toBe(true);
  });

  it('rejects missing copy keys, unknown camera paths, unknown panels, and bad durations', () => {
    const invalid: TourConfig = {
      id: 'invalid',
      version: '1.0.0',
      targetDurationSec: 10,
      steps: [
        {
          id: 'dup',
          atTick: 10,
          durationSec: 0,
          cameraPath: 'nonexistentCam',
          focusPanel: 'nonexistentPanel',
          caption: 'tour.steps.doesNotExist',
          policy: 'baseline',
        },
        {
          id: 'dup',
          atTick: 20,
          durationSec: 5,
          cameraPath: 'riskReveal',
          focusPanel: null,
          caption: 'tour.steps.storm',
          policy: 'sentinel_full',
        },
      ],
    };

    const result = validateTourConfig(invalid, {
      copy: copyRecord,
      cameraPaths: validCameraPaths,
      focusPanels: validFocusPanels,
    });

    expect(result.valid).toBe(false);
    const paths = result.issues.map((i) => i.path);
    expect(paths).toContain('steps[0].durationSec');
    expect(paths).toContain('steps[0].cameraPath');
    expect(paths).toContain('steps[0].focusPanel');
    expect(paths).toContain('steps[0].caption');
    expect(paths).toContain('steps[1].id');
  });

  it('resolveCopyKey resolves nested strings and returns undefined for missing or object paths', () => {
    expect(resolveCopyKey(copyRecord, 'tour.steps.storm')).toContain('120');
    expect(resolveCopyKey(copyRecord, 'tour.steps')).toBeUndefined();
    expect(resolveCopyKey(copyRecord, 'tour.missing.key')).toBeUndefined();
    expect(resolveCopyKey(copyRecord, '')).toBeUndefined();
  });
});
