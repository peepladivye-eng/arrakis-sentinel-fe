import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeGrid, encodeGrid, GRID_CELLS, GRID_SIZE } from '../api/decode';
import { POLICY_NAMES, type EntityKind, type Snapshot } from '../api/types';
import { formatSimMinutes } from '../app/store';
import { TapeValidationError, validateTape } from '../app/source';
import { buildMockTape, SCRIPTED_EVENT_TICKS } from '../mock/seeded/buildMockTape';
import { canonicalJson, sha256Hex } from '../mock/seeded/hash';

function encodeRawBytes(length: number): string {
  const bytes = new Uint8Array(length);
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 0x800) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x800, bytes.length))));
  }
  return btoa(chunks.join(''));
}

function countByKind(frame: Snapshot): Partial<Record<EntityKind, number>> {
  const counts: Partial<Record<EntityKind, number>> = {};
  for (const entity of frame.entities) {
    counts[entity.kind] = (counts[entity.kind] ?? 0) + 1;
  }
  return counts;
}

function independentCanonicalSha256(frames: Snapshot[]): string {
  const json = canonicalJson(frames);
  return createHash('sha256').update(json).digest('hex');
}

describe('FE-1a decodeGrid / encodeGrid', () => {
  it('round-trips a 64x64 grid in row-major index = y*64 + x order', () => {
    const grid = new Float32Array(GRID_CELLS);
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        grid[y * GRID_SIZE + x] = (x * 0.7 + y * 0.3) / (GRID_SIZE - 1);
      }
    }
    const encoded = encodeGrid(grid);
    const decoded = decodeGrid(encoded);

    expect(decoded).toBeInstanceOf(Float32Array);
    expect(decoded.length).toBe(GRID_CELLS);

    for (let i = 0; i < GRID_CELLS; i += 1) {
      const expected = grid[i] ?? 0;
      const actual = decoded[i] ?? 0;
      expect(Math.abs(actual - expected)).toBeLessThanOrEqual(0.5 / 255 + 1e-6);
    }

    const a = decoded[3 * GRID_SIZE + 10] ?? 0;
    const b = decoded[10 * GRID_SIZE + 3] ?? 0;
    expect(a).toBeGreaterThan(b);
  });

  it('throws clear errors on wrong length or malformed base64', () => {
    expect(() => decodeGrid(encodeRawBytes(GRID_CELLS - 1))).toThrow(/4096.*4095|4095/i);
    expect(() => decodeGrid(encodeRawBytes(GRID_CELLS + 1))).toThrow(/4096.*4097|4097/i);
    expect(() => decodeGrid('')).toThrow(/non-empty/i);
    expect(() => decodeGrid('not-valid-base64!!!')).toThrow(/base64/i);
    expect(() => encodeGrid(new Float32Array(100))).toThrow(/4096.*100|100/i);
    const bad = new Float32Array(GRID_CELLS);
    bad[42] = Number.NaN;
    expect(() => encodeGrid(bad)).toThrow(/index 42/i);
  });
});

describe('FE-1a seeded hash & purity', () => {
  it('matches node:crypto SHA-256 exactly', () => {
    for (const sample of ['', 'arrakis', JSON.stringify({ b: 2, a: 1 }), 'x'.repeat(2048)]) {
      expect(sha256Hex(sample)).toBe(createHash('sha256').update(sample).digest('hex'));
    }
  });

  it('uses zero Math.random calls in src/mock/seeded', () => {
    const seededDir = path.resolve(__dirname, '..', 'mock', 'seeded');
    const files = fs.readdirSync(seededDir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = fs.readFileSync(path.join(seededDir, file), 'utf8');
      expect(content.match(/\bMath\.random\b/g)).toBeNull();
    }
  });
});

describe('FE-1a formatSimMinutes', () => {
  it('formats integer sim minutes onto the D<d> HH:MM clock', () => {
    expect(formatSimMinutes(0)).toBe('D1 00:00');
    expect(formatSimMinutes(15)).toBe('D1 00:15');
    expect(formatSimMinutes(1440)).toBe('D2 00:00');
    expect(formatSimMinutes(4320)).toBe('D4 00:00');
    expect(formatSimMinutes(2700)).toBe('D2 21:00');
  });
});

describe('FE-1a buildMockTape (joined backend contract)', () => {
  const tapes = {
    baseline: buildMockTape('baseline', 2027),
    sentinel_no_trust: buildMockTape('sentinel_no_trust', 2027),
    sentinel_full: buildMockTape('sentinel_full', 2027),
  } as const;

  it('produces valid 288-frame tapes passing validateTape for every policy', () => {
    for (const policy of POLICY_NAMES) {
      const tape = tapes[policy];
      expect(tape.meta.policy).toBe(policy);
      expect(tape.meta.ticks).toBe(288);
      expect(tape.meta.label).toBe('MOCK');
      expect(tape.meta.mock).toBe(true);
      expect(tape.meta.service).toBe('mock');
      expect(tape.frames).toHaveLength(288);

      const validated = validateTape(tape);
      expect(validated.frames).toHaveLength(288);

      for (const layerKey of ['elevation_b64', 'dune_b64', 'rock_b64', 'spice_b64'] as const) {
        const b64 = tape.world[layerKey];
        expect(typeof b64).toBe('string');
        const decoded = decodeGrid(b64 as string);
        expect(decoded.length).toBe(GRID_CELLS);
      }

      const first = tape.frames[0];
      expect(first).toBeDefined();
      if (!first) continue;

      expect(first.preset?.name).toBe('MOCK');
      expect(first.sim_time).toBe(0);
      expect(first.kpis.spice_delivered_t).toBeGreaterThan(0);
      expect(first.kpis.fraud_loss).toBeGreaterThanOrEqual(0);
      expect(first.assumptions.spice_price).toBeGreaterThan(0);
      expect(first.model.risk).toContain('mock');
      expect(first.kpis_solari.net_profit).toBeDefined();
      expect(first.pareto?.length).toBe(5);
      expect(first.sensor_sites?.length).toBe(3);
      expect(first.sensor_sites?.[0]?.gain).toBeGreaterThan(0);
      expect(first.chain.length).toBeGreaterThan(0);
      expect(countByKind(first)).toEqual({
        outpost: 8,
        refinery: 2,
        depot: 3,
        vendor: 6,
        broker: 1,
        harvester: 10,
        carrier: 4,
        sensor: 24,
        rescuer: 3,
      });
    }
  });

  it('produces deterministic tape_hash matching independent canonical SHA-256', () => {
    const again = buildMockTape('sentinel_full', 2027);
    expect(again.meta.tape_hash).toBe(tapes.sentinel_full.meta.tape_hash);
    expect(tapes.sentinel_full.meta.tape_hash).toBe(
      independentCanonicalSha256(tapes.sentinel_full.frames),
    );

    const otherSeed = buildMockTape('sentinel_full', 2028);
    expect(otherSeed.meta.tape_hash).not.toBe(tapes.sentinel_full.meta.tape_hash);
  }, 20000);

  it('includes scripted events at the exact PLAN.md section 8 ticks and 5.1 additions', () => {
    const full = tapes.sentinel_full;

    expect(full.frames[SCRIPTED_EVENT_TICKS.storm]?.active_events.some((e) => e.type === 'storm_front')).toBe(true);
    expect(full.frames[SCRIPTED_EVENT_TICKS.wormSurge]?.active_events.some((e) => e.type === 'worm_surge')).toBe(true);
    expect(full.frames[SCRIPTED_EVENT_TICKS.sensorSpoof]?.active_events.some((e) => e.type === 'sensor_spoof')).toBe(true);
    expect(full.frames[SCRIPTED_EVENT_TICKS.fraudBurst]?.active_events.some((e) => e.type === 'fraud_burst')).toBe(true);
    expect(full.frames[SCRIPTED_EVENT_TICKS.ledgerTamper]?.active_events.some((e) => e.type === 'ledger_tamper')).toBe(true);

    const frame150 = full.frames[150];
    expect(frame150?.thumpers).toHaveLength(1);
    expect(frame150?.thumpers[0]?.saving).not.toBeNull();
    expect(frame150?.rescue?.assignments.length).toBeGreaterThanOrEqual(1);
    expect(frame150?.rescue?.assignments[0]?.tick).toBe(150);
    expect(frame150?.worm_events.length).toBeGreaterThan(0);
    expect(frame150?.storms.length).toBeGreaterThan(0);

    const hasImputed = full.frames.some((f) => (f.imputed_cells?.length ?? 0) > 0);
    expect(hasImputed).toBe(true);

    const frame233 = full.frames[233];
    expect(frame233?.flagged_tx.length).toBeGreaterThan(0);
    expect(frame233?.flagged_tx[0]?.reasons.length).toBeGreaterThan(0);
    expect(frame233?.flagged_tx[0]?.held).toBeDefined();

    expect(full.frames[259]?.ledger_head.ok).toBe(true);
    expect(full.frames[260]?.ledger_head.ok).toBe(false);
    expect(full.frames[260]?.ledger_head.first_bad).toBe(255);
    expect(full.frames[260]?.chain.some((b) => b.ok === false)).toBe(true);

    const risk = decodeGrid(frame150?.risk_b64 ?? '');
    const riskHi = decodeGrid(frame150?.risk_hi_b64 ?? '');
    for (let i = 0; i < GRID_CELLS; i += 1) {
      expect(riskHi[i] ?? 0).toBeGreaterThanOrEqual(risk[i] ?? 0);
    }
  });

  it('shows the scripted policy divergence across baseline, sentinel_no_trust, and sentinel_full', () => {
    const baseLast = tapes.baseline.frames[287];
    const noTrustLast = tapes.sentinel_no_trust.frames[287];
    const fullLast = tapes.sentinel_full.frames[287];

    expect(baseLast?.kpis.harvesters_lost).toBe(1);
    expect(baseLast?.entities.find((e) => e.id === 'harvester-1')?.status).toBe('lost');
    expect(
      baseLast?.entities.find((e) => e.id === 'harvester-1')?.lost_cause,
    ).toBe('worm');

    expect(noTrustLast?.kpis.harvesters_lost).toBe(0);
    expect(noTrustLast?.kpis.fraud_loss ?? 0).toBeGreaterThan((fullLast?.kpis.fraud_loss ?? 0) * 3);

    const sensorAt203 = tapes.sentinel_full.frames[203]?.entities.find((e) => e.id === 'sensor-1');
    expect(sensorAt203?.status).toBe('quarantined');
    expect(fullLast?.entities.find((e) => e.id === 'vendor-3')?.status).toBe('quarantined');
    expect(fullLast?.kpis.harvesters_lost).toBe(0);
    expect(fullLast?.kpis.harvesters_saved).toBe(1);
  });
});

describe('FE-1a validateTape rejects broken tapes with path or CONTRACT_VERSION code', () => {
  const miniTapeSource = (() => {
    const full = buildMockTape('sentinel_full', 77);
    return {
      ...full,
      meta: { ...full.meta, ticks: 2 },
      frames: full.frames.slice(0, 2),
    };
  })();

  function cloneMiniTape(): Record<string, unknown> {
    return JSON.parse(JSON.stringify(miniTapeSource)) as Record<string, unknown>;
  }

  it('rejects missing required fields with an explicit path', () => {
    const tape = cloneMiniTape();
    const frames = tape.frames as Array<Record<string, unknown>>;
    const frame0 = frames[0] as Record<string, unknown>;
    const kpis = frame0.kpis as Record<string, unknown>;
    delete kpis.spice_delivered_t;

    expect(() => validateTape(tape)).toThrowError(TapeValidationError);
    try {
      validateTape(tape);
    } catch (err) {
      const e = err as TapeValidationError;
      expect(e.code).toBe('INVALID_SHAPE');
      expect(e.message).toContain('frames[0].kpis.spice_delivered_t');
    }
  });

  it('rejects wrong base64 grid lengths with the offending path', () => {
    for (const gridField of ['risk_b64', 'storm_b64', 'risk_hi_b64'] as const) {
      const tape = cloneMiniTape();
      const frames = tape.frames as Array<Record<string, unknown>>;
      const frame1 = frames[1] as Record<string, unknown>;
      frame1[gridField] = encodeRawBytes(GRID_CELLS - 4);

      try {
        validateTape(tape);
        expect.fail(`Expected validateTape to reject invalid ${gridField}`);
      } catch (err) {
        const e = err as TapeValidationError;
        expect(e.code).toBe('INVALID_SHAPE');
        expect(e.message).toContain(`frames[1].${gridField}`);
      }
    }
  });

  it('rejects malformed 5.1 optional fields with exact field paths', () => {
    const cases: Array<{ mutate: (frame: Record<string, unknown>) => void; expectedPath: string }> = [
      {
        mutate: (f) => {
          f.thumpers = [{ id: 't1', cell: [10], ticks_left: 5, saving: null }];
        },
        expectedPath: 'frames[0].thumpers[0].cell',
      },
      {
        mutate: (f) => {
          f.rescue = { assignments: [{ rescuer_id: 'r1', harvester_id: 'h1', eta: 'soon', tick: 1 }], unsaved: [] };
        },
        expectedPath: 'frames[0].rescue.assignments[0].eta',
      },
      {
        mutate: (f) => {
          f.pareto = [{ weights: { beta: 10, profit: 1 }, exp_tonnes: 1, exp_loss: 2, water_use: 3, selected: 'yes' }];
        },
        expectedPath: 'frames[0].pareto[0].selected',
      },
      {
        mutate: (f) => {
          const ks = f.kpis_solari as Record<string, unknown>;
          delete ks.net_profit;
        },
        expectedPath: 'frames[0].kpis_solari.net_profit',
      },
      {
        mutate: (f) => {
          f.imputed_cells = [[1, 'bad']];
        },
        expectedPath: 'frames[0].imputed_cells[0]',
      },
      {
        mutate: (f) => {
          f.sensor_sites = 'invalid';
        },
        expectedPath: 'frames[0].sensor_sites',
      },
      {
        mutate: (f) => {
          f.sensor_sites = [{ cell: [1, 2], gain: 'high' }];
        },
        expectedPath: 'frames[0].sensor_sites[0].gain',
      },
      {
        mutate: (f) => {
          f.preset = { name: '', aliases: {} };
        },
        expectedPath: 'frames[0].preset.name',
      },
      {
        mutate: (f) => {
          f.worm_events = [[1]];
        },
        expectedPath: 'frames[0].worm_events[0]',
      },
      {
        mutate: (f) => {
          f.model = { risk: 'x' };
        },
        expectedPath: 'frames[0].model.water',
      },
    ];

    for (const testCase of cases) {
      const tape = cloneMiniTape();
      const frames = tape.frames as Array<Record<string, unknown>>;
      const frame0 = frames[0] as Record<string, unknown>;
      testCase.mutate(frame0);

      try {
        validateTape(tape);
        expect.fail(`Expected validateTape to reject ${testCase.expectedPath}`);
      } catch (err) {
        const e = err as TapeValidationError;
        expect(e.code).toBe('INVALID_SHAPE');
        expect(e.message).toContain(testCase.expectedPath);
      }
    }
  });

  it('rejects wrong major contract_version with VERSION_MISMATCH and CONTRACT_VERSION label', () => {
    const tape = cloneMiniTape();
    const meta = tape.meta as Record<string, unknown>;
    meta.contract_version = '2.0.0';

    try {
      validateTape(tape, '1.0.0');
      expect.fail('Expected validateTape to reject wrong major version');
    } catch (err) {
      const e = err as TapeValidationError;
      expect(e.code).toBe('VERSION_MISMATCH');
      expect(e.message).toContain('CONTRACT_VERSION');
      expect(e.tapeVersion).toBe('2.0.0');
      expect(e.expectedMajor).toBe(1);
    }
  });
});


