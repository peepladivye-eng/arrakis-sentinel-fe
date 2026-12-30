import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { POLICY_NAMES, type PolicyName } from '../api/types';
import {
  buildBackendIntegrityTapeUrl,
  buildBackendWorldTapeUrl,
  joinBackendTapes,
  validateIntegrityTape,
  validateTape,
  validateWorldTape,
} from '../app/source';

const rootDir = path.resolve(__dirname, '..', '..');

function readTapeJson(url: string): unknown {
  const filename = url.split('?')[0]?.split('/').pop();
  if (!filename) throw new Error(`Unable to derive tape filename from "${url}".`);
  const filePath = path.join(rootDir, 'public', 'tapes', filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Vendored tape missing: ${filePath}. Run npm run tapes:backend.`);
  }
  const raw = gunzipSync(fs.readFileSync(filePath));
  return JSON.parse(raw.toString('utf8')) as unknown;
}

function loadJoinedTape(policy: PolicyName) {
  const worldTape = validateWorldTape(readTapeJson(buildBackendWorldTapeUrl(policy)));
  const integrityTape = validateIntegrityTape(readTapeJson(buildBackendIntegrityTapeUrl(policy)));
  return joinBackendTapes(worldTape, integrityTape);
}

describe('backend tape URL helpers', () => {
  it('builds world and integrity tape URLs from config for every policy', () => {
    for (const policy of POLICY_NAMES) {
      expect(buildBackendWorldTapeUrl(policy)).toBe(`/tapes/world-${policy}.json.gz`);
      expect(buildBackendIntegrityTapeUrl(policy)).toBe(`/tapes/integrity-${policy}.json.gz`);
    }
  });
});

describe('real backend tapes (joined dual feed)', () => {
  it('validates both feeds and joins them for all three policies', () => {
    for (const policy of POLICY_NAMES) {
      const tape = loadJoinedTape(policy);

      expect(tape.meta.service).toBe('world');
      expect(tape.meta.policy).toBe(policy);
      expect(tape.meta.ticks).toBe(288);
      expect(tape.frames).toHaveLength(288);

      // Joined frames satisfy the shared single-tape validator as well.
      expect(() =>
        validateTape({
          meta: { ...tape.meta, service: 'mock' },
          world: tape.world,
          frames: tape.frames,
        }),
      ).not.toThrow();
    }
  });

  it('covers ticks 1..288 contiguously with 60 entities per world frame', () => {
    for (const policy of POLICY_NAMES) {
      const tape = loadJoinedTape(policy);
      const worldTape = validateWorldTape(readTapeJson(buildBackendWorldTapeUrl(policy)));

      tape.frames.forEach((frame, index) => {
        expect(frame.tick).toBe(index + 1);
      });
      worldTape.frames.forEach((frame) => {
        expect((frame.entities as unknown[]).length).toBe(60);
      });
    }
  });

  it('applies the integrity overlay on every joined frame', () => {
    for (const policy of POLICY_NAMES) {
      const tape = loadJoinedTape(policy);
      const integrityTape = validateIntegrityTape(readTapeJson(buildBackendIntegrityTapeUrl(policy)));

      tape.frames.forEach((frame, index) => {
        expect(frame.ledger_head.index).toBe(frame.tick - 1);
        expect(frame.chain.length).toBeGreaterThan(0);
        expect(frame.kpis).toHaveProperty('fraud_loss');
        expect(frame.flagged_tx).toBeDefined();

        const integrityFrame = integrityTape.frames[index];
        expect(integrityFrame?.ledger_head).toEqual(frame.ledger_head);
        expect(integrityFrame?.chain).toEqual(frame.chain);
        expect(integrityFrame?.flagged_tx).toEqual(frame.flagged_tx);
      });
    }
  });

  it('carries world-only joined fields including forecasts, storms, worm events, assumptions, and model', () => {
    for (const policy of POLICY_NAMES) {
      const tape = loadJoinedTape(policy);

      const firstFrame = tape.frames[0];
      expect(firstFrame?.assumptions.spice_price).toBeGreaterThan(0);
      expect(firstFrame?.model.risk.length).toBeGreaterThan(0);
      expect(firstFrame?.kpis.spice_delivered_t).toBeGreaterThanOrEqual(0);
      expect(firstFrame?.kpis_solari.net_profit).toBeTypeOf('number');

      const hasBroker = tape.frames.some((frame) =>
        frame.entities.some((entity) => entity.kind === 'broker'),
      );
      expect(hasBroker).toBe(true);

      const hasForecast = tape.frames.some((frame) =>
        frame.entities.some(
          (entity) => entity.kind === 'outpost' && entity.forecast !== undefined,
        ),
      );
      expect(hasForecast).toBe(true);

    }

    // Optional advisory outputs (sensor sites, storms, worm events) are only
    // guaranteed on sentinel policies; baseline records none of them.
    const fullTape = loadJoinedTape('sentinel_full');
    expect(fullTape.frames.some((frame) => frame.storms.length > 0)).toBe(true);
    expect(fullTape.frames.some((frame) => frame.worm_events.length > 0)).toBe(true);
    expect(fullTape.frames.some((frame) => frame.sensor_sites.length > 0)).toBe(true);
    expect(fullTape.frames.some((frame) => frame.pareto.length > 0)).toBe(true);
  });

  it('merges entity trust/status from integrity while preserving world loss states', () => {
    const tape = loadJoinedTape('sentinel_full');
    const worldTape = validateWorldTape(readTapeJson(buildBackendWorldTapeUrl('sentinel_full')));
    const integrityTape = validateIntegrityTape(
      readTapeJson(buildBackendIntegrityTapeUrl('sentinel_full')),
    );

    const sampleIdx = 199;
    const joinedFrame = tape.frames[sampleIdx];
    const worldFrame = worldTape.frames[sampleIdx] as unknown as {
      entities: Array<{ id: string; trust: number; status: string }>;
    };
    const integrityFrame = integrityTape.frames[sampleIdx] as unknown as {
      entities: Array<{ id: string; trust: number; status: string }>;
    };
    const integrityById = new Map(integrityFrame.entities.map((e) => [e.id, e]));

    for (const worldEntity of worldFrame.entities) {
      const joined = joinedFrame?.entities.find((e) => e.id === worldEntity.id);
      expect(joined).toBeDefined();
      const overlay = integrityById.get(worldEntity.id);
      if (!overlay) continue;
      if (worldEntity.status === 'lost' || worldEntity.status === 'offline') {
        expect(joined?.status).toBe(worldEntity.status);
      } else {
        expect(joined?.trust).toBe(overlay.trust);
        expect(joined?.status).toBe(overlay.status);
      }
    }
  });

  it('reproduces the scripted beats at ticks 120, 150, 200, 230, and 260', () => {
    const full = loadJoinedTape('sentinel_full');
    const baseline = loadJoinedTape('baseline');

    const beatFrame = (tape: typeof full, tick: number) =>
      tape.frames.find((frame) => frame.tick === tick);

    expect(beatFrame(full, 120)?.active_events.some((e) => e.type === 'storm_front')).toBe(true);
    expect(beatFrame(full, 120)?.storms.length).toBeGreaterThan(0);

    expect(beatFrame(full, 150)?.active_events.some((e) => e.type === 'worm_surge')).toBe(true);
    const wormWindow = full.frames.filter((frame) => frame.tick >= 150 && frame.tick <= 170);
    expect(wormWindow.some((frame) => frame.worm_events.length > 0)).toBe(true);

    const spoofFrame = beatFrame(full, 200);
    expect(
      spoofFrame?.alerts.some(
        (a) => a.text.toLowerCase().includes('pylon') || a.text.toLowerCase().includes('spoof'),
      ),
    ).toBe(true);
    const quarantinedBy205 = full.frames.some((frame) => frame.tick <= 205 && frame.kpis.sensors_quarantined > 0);
    expect(quarantinedBy205).toBe(true);

    const fraudFrame = beatFrame(full, 230);
    expect(
      fraudFrame?.alerts.some(
        (a) => a.text.toLowerCase().includes('flagged') || a.text.toLowerCase().includes('fraud'),
      ),
    ).toBe(true);
    expect(fraudFrame?.kpis.flagged).toBeGreaterThan(0);

    const tamperFrame = beatFrame(full, 260);
    expect(tamperFrame?.ledger_head.first_bad).toBe(255);
    expect(tamperFrame?.ledger_head.ok).toBe(false);
    expect(
      tamperFrame?.alerts.some((a) => a.text.toLowerCase().includes('ledger break')),
    ).toBe(true);

    // sentinel_full beats baseline on spice delivered and harvesters lost.
    const fullLast = full.frames[full.frames.length - 1];
    const baseLast = baseline.frames[baseline.frames.length - 1];
    expect(fullLast?.kpis.spice_delivered_t ?? -1).toBeGreaterThan(baseLast?.kpis.spice_delivered_t ?? -1);
    expect(baseLast?.kpis.harvesters_lost ?? -1).toBeGreaterThan(fullLast?.kpis.harvesters_lost ?? -1);
  });
});



