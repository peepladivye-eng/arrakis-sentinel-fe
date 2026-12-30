import { encodeGrid, GRID_CELLS, GRID_SIZE } from '../../api/decode.ts';
import type {
  ActiveEvent,
  Alert,
  Assumptions,
  Block,
  EntityBase,
  EntityStatus,
  FlaggedTransaction,
  Forecast,
  Hotspot,
  Kpis,
  KpisSolari,
  LedgerHead,
  ModelState,
  ParetoPlan,
  PolicyName,
  PresetInfo,
  RescueAssignment,
  RescueUnsaved,
  SensorSite,
  Shipment,
  Snapshot,
  StormCell,
  Tape,
  Thumper,
} from '../../api/types.ts';
import { runtimeConfig } from '../../config/runtime.config.ts';
import { computeTapeHash, sha256Hex } from './hash.ts';
import { deriveRng, randRange, round4 } from './rng.ts';

const TOTAL_TICKS = 288;
const TICK_MINUTES = runtimeConfig.tickMinutes;

export const SCRIPTED_EVENT_TICKS = {
  storm: 120,
  wormSurge: 150,
  sensorSpoof: 200,
  fraudBurst: 230,
  ledgerTamper: 260,
  tamperBlock: 255,
} as const;

const SPICE_PRICE_SOLARI = 1200;
const HARVESTER_REPLACEMENT_SOLARI = 42000;
const SHORTAGE_PENALTY_PER_HOUR = 650;
const THUMPER_COST_SOLARI = 300;
const C_FUEL_SOLARI = 9;
const RECYCLING_INDEX = 0.92;
const MACHINE_VALUE_SOLARI = 72000;
const GAMMA = 0.0061;

const MOCK_PRESET: PresetInfo = {
  name: 'MOCK',
  aliases: {
    outpost: 'Outpost (MOCK)',
    refinery: 'Refinery (MOCK)',
    depot: 'Water Depot (MOCK)',
    vendor: 'Vendor (MOCK)',
    broker: 'Broker (MOCK)',
    harvester: 'Harvester (MOCK)',
    carrier: 'Carrier (MOCK)',
    sensor: 'Sensor (MOCK)',
    rescuer: 'Rescuer (MOCK)',
  },
};

const MOCK_ASSUMPTIONS: Assumptions = {
  spice_price: SPICE_PRICE_SOLARI,
  machine_value: MACHINE_VALUE_SOLARI,
  gamma: GAMMA,
  c_fuel: C_FUEL_SOLARI,
  recycling_index: RECYCLING_INDEX,
  thumper_cost: THUMPER_COST_SOLARI,
  shortage_penalty_per_hour: SHORTAGE_PENALTY_PER_HOUR,
};

const MOCK_MODEL: ModelState = { risk: 'seeded-mock', water: 'seeded-mock' };

const PARETO_TEMPLATES: readonly Omit<ParetoPlan, 'selected'>[] = [
  { weights: { beta: 10, profit: 1.0 }, exp_tonnes: 148.4, exp_loss: 28.6, water_use: 412 },
  { weights: { beta: 25, profit: 0.9 }, exp_tonnes: 139.2, exp_loss: 18.4, water_use: 386 },
  { weights: { beta: 40, profit: 0.8 }, exp_tonnes: 128.5, exp_loss: 10.2, water_use: 354 },
  { weights: { beta: 60, profit: 0.7 }, exp_tonnes: 114.8, exp_loss: 5.9, water_use: 328 },
  { weights: { beta: 85, profit: 0.6 }, exp_tonnes: 98.1, exp_loss: 2.7, water_use: 304 },
];

interface GeneratedWorld {
  elevation: Float32Array;
  dune: Float32Array;
  rock: Float32Array;
  spice: Float32Array;
  richField: [number, number];
  spiceFields: Array<[number, number]>;
  outposts: Array<{ id: string; name: string; pos: [number, number]; pop: number; capL: number }>;
  refineries: Array<{ id: string; name: string; pos: [number, number] }>;
  depots: Array<{ id: string; name: string; pos: [number, number] }>;
  vendors: Array<{ id: string; name: string; pos: [number, number] }>;
  brokers: Array<{ id: string; name: string; pos: [number, number] }>;
  harvesters: Array<{
    id: string;
    name: string;
    home: [number, number];
    field: [number, number];
    speed: number;
    phase: number;
  }>;
  carriers: Array<{
    id: string;
    name: string;
    fromId: string;
    toId: string;
    from: [number, number];
    to: [number, number];
    phase: number;
  }>;
  sensors: Array<{ id: string; name: string; pos: [number, number] }>;
  rescuers: Array<{ id: string; name: string; base: [number, number] }>;
  spoofedSensorId: string;
  victimHarvesterId: string;
  compromisedVendorId: string;
  thumperCell: [number, number];
  sensorSites: Array<{ cell: [number, number]; gain: number }>;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampCell(value: number): number {
  return value < 0 ? 0 : value > GRID_SIZE - 1 ? GRID_SIZE - 1 : value;
}

function makeWhiteNoise(rng: () => number): Float32Array {
  const out = new Float32Array(GRID_CELLS);
  for (let i = 0; i < GRID_CELLS; i += 1) {
    out[i] = rng() * 2 - 1;
  }
  return out;
}

function gaussianBlur(grid: Float32Array, sigma: number): Float32Array {
  if (sigma <= 0.05) return new Float32Array(grid);

  const radius = Math.max(1, Math.min(GRID_SIZE - 1, Math.ceil(sigma * 2.5)));
  const kernel = new Float32Array(radius * 2 + 1);
  const twoSigmaSq = 2 * sigma * sigma;
  let sum = 0;

  for (let i = -radius; i <= radius; i += 1) {
    const w = Math.exp(-(i * i) / twoSigmaSq);
    kernel[i + radius] = w;
    sum += w;
  }
  for (let i = 0; i < kernel.length; i += 1) {
    kernel[i] = (kernel[i] ?? 0) / sum;
  }

  const temp = new Float32Array(GRID_CELLS);
  for (let y = 0; y < GRID_SIZE; y += 1) {
    const row = y * GRID_SIZE;
    for (let x = 0; x < GRID_SIZE; x += 1) {
      let acc = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sx = Math.max(0, Math.min(GRID_SIZE - 1, x + k));
        acc += (grid[row + sx] ?? 0) * (kernel[k + radius] ?? 0);
      }
      temp[row + x] = acc;
    }
  }

  const out = new Float32Array(GRID_CELLS);
  for (let y = 0; y < GRID_SIZE; y += 1) {
    const row = y * GRID_SIZE;
    for (let x = 0; x < GRID_SIZE; x += 1) {
      let acc = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sy = Math.max(0, Math.min(GRID_SIZE - 1, y + k));
        acc += (temp[sy * GRID_SIZE + x] ?? 0) * (kernel[k + radius] ?? 0);
      }
      out[row + x] = acc;
    }
  }
  return out;
}

function normalizeGrid(grid: Float32Array): Float32Array {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < grid.length; i += 1) {
    const v = grid[i] ?? 0;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const out = new Float32Array(grid.length);
  for (let i = 0; i < grid.length; i += 1) {
    out[i] = clamp01(((grid[i] ?? 0) - min) / span);
  }
  return out;
}

function lerpPoint(a: [number, number], b: [number, number], t: number): [number, number] {
  return [round4(a[0] + (b[0] - a[0]) * t), round4(a[1] + (b[1] - a[1]) * t)];
}

function distance(a: [number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function makeStraightRoute(a: [number, number], b: [number, number], steps = 5): Array<[number, number]> {
  const route: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    route.push(lerpPoint(a, b, i / steps));
  }
  return route;
}

function makeDetourRoute(
  a: [number, number],
  b: [number, number],
  avoid: [number, number],
  offset: number,
): Array<[number, number]> {
  const midX = (a[0] + b[0]) * 0.5;
  const midY = (a[1] + b[1]) * 0.5;
  const dx = midX - avoid[0];
  const dy = midY - avoid[1];
  const len = Math.hypot(dx, dy) || 1;
  const waypoint: [number, number] = [
    round4(clampCell(midX + (dx / len) * offset)),
    round4(clampCell(midY + (dy / len) * offset)),
  ];
  return [
    [round4(a[0]), round4(a[1])],
    lerpPoint(a, waypoint, 0.5),
    waypoint,
    lerpPoint(waypoint, b, 0.5),
    [round4(b[0]), round4(b[1])],
  ];
}

function generateWorld(seed: number): GeneratedWorld {
  const terrainRng = deriveRng(seed, 1);
  const entityRng = deriveRng(seed, 2);

  const rawElevation = new Float32Array(GRID_CELLS);
  for (let k = 0; k <= 4; k += 1) {
    const amp = Math.pow(0.5, k);
    const sigma = 16 / Math.pow(2, k);
    const octave = gaussianBlur(makeWhiteNoise(terrainRng), sigma);
    for (let i = 0; i < GRID_CELLS; i += 1) {
      rawElevation[i] = (rawElevation[i] ?? 0) + amp * (octave[i] ?? 0);
    }
  }
  const elevation = normalizeGrid(rawElevation);

  const sorted = Array.from(elevation).sort((a, b) => a - b);
  const rockCutoff = sorted[Math.floor(GRID_CELLS * 0.82)] ?? 0.72;
  const rock = new Float32Array(GRID_CELLS);
  for (let i = 0; i < GRID_CELLS; i += 1) {
    rock[i] = (elevation[i] ?? 0) >= rockCutoff ? 1 : 0;
  }

  const windAngle = 0.6;
  const cosT = Math.cos(windAngle);
  const sinT = Math.sin(windAngle);
  const warp = gaussianBlur(makeWhiteNoise(terrainRng), 6);
  const dune = new Float32Array(GRID_CELLS);
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const i = y * GRID_SIZE + x;
      if ((rock[i] ?? 0) > 0.5) {
        dune[i] = 0;
      } else {
        const w = warp[i] ?? 0;
        dune[i] = clamp01(0.5 + 0.5 * Math.sin(0.9 * (x * cosT + y * sinT) + 3 * w));
      }
    }
  }

  const rawSpice = gaussianBlur(makeWhiteNoise(terrainRng), 3.6);
  const normSpice = normalizeGrid(rawSpice);
  const spice = new Float32Array(GRID_CELLS);
  let richIdx = 0;
  let richVal = -1;

  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const i = y * GRID_SIZE + x;
      if ((rock[i] ?? 0) > 0.5) {
        spice[i] = 0;
        continue;
      }
      const val = clamp01(((normSpice[i] ?? 0) - 0.42) / 0.52);
      spice[i] = val;
      const inside = x >= 14 && x <= 50 && y >= 14 && y <= 50;
      if (inside && val > richVal) {
        richVal = val;
        richIdx = i;
      }
    }
  }

  const richField: [number, number] = [richIdx % GRID_SIZE, Math.floor(richIdx / GRID_SIZE)];

  const spiceFields: Array<[number, number]> = [richField];
  for (let i = 1; i < 10; i += 1) {
    const angle = (i / 9) * Math.PI * 2 + randRange(entityRng, -0.25, 0.25);
    const radius = randRange(entityRng, 12, 22);
    spiceFields.push([
      round4(Math.max(8, Math.min(55, richField[0] + Math.cos(angle) * radius))),
      round4(Math.max(8, Math.min(55, richField[1] + Math.sin(angle) * radius))),
    ]);
  }

  const outposts = Array.from({ length: 8 }, (_, idx) => {
    const angle = (idx / 8) * Math.PI * 2 + 0.2;
    const radius = 19 + randRange(entityRng, -2.5, 3.5);
    return {
      id: `outpost-${idx + 1}`,
      name: `Outpost ${idx + 1}`,
      pos: [
        round4(Math.max(5, Math.min(58, 32 + Math.cos(angle) * radius))),
        round4(Math.max(5, Math.min(58, 32 + Math.sin(angle) * radius))),
      ] as [number, number],
      pop: Math.round(randRange(entityRng, 90, 260)),
      capL: Math.round(randRange(entityRng, 900, 1400)),
    };
  });

  const refineries = [
    {
      id: 'refinery-1',
      name: 'Refinery North',
      pos: [
        round4(Math.max(8, Math.min(55, richField[0] - 10 + randRange(entityRng, -1.5, 1.5)))),
        round4(Math.max(8, Math.min(55, richField[1] - 8 + randRange(entityRng, -1.5, 1.5)))),
      ] as [number, number],
    },
    {
      id: 'refinery-2',
      name: 'Refinery South',
      pos: [
        round4(Math.max(8, Math.min(55, richField[0] + 11 + randRange(entityRng, -1.5, 1.5)))),
        round4(Math.max(8, Math.min(55, richField[1] + 9 + randRange(entityRng, -1.5, 1.5)))),
      ] as [number, number],
    },
  ];

  const depots = [
    { id: 'depot-1', name: 'Depot Alpha', pos: [14, 16] as [number, number] },
    { id: 'depot-2', name: 'Depot Beta', pos: [48, 22] as [number, number] },
    { id: 'depot-3', name: 'Depot Gamma', pos: [28, 49] as [number, number] },
  ];

  const vendors = Array.from({ length: 6 }, (_, idx) => {
    const angle = (idx / 6) * Math.PI * 2 + 0.5;
    const radius = 14 + randRange(entityRng, -1.5, 2.5);
    return {
      id: `vendor-${idx + 1}`,
      name: `Vendor V${idx + 1}`,
      pos: [
        round4(Math.max(6, Math.min(57, 32 + Math.cos(angle) * radius))),
        round4(Math.max(6, Math.min(57, 32 + Math.sin(angle) * radius))),
      ] as [number, number],
    };
  });

  const brokers = [
    {
      id: 'broker-1',
      name: 'Broker B1',
      pos: [
        round4(clampCell(richField[0] + 4)),
        round4(clampCell(richField[1] + 6)),
      ] as [number, number],
    },
  ];

  const harvesters = Array.from({ length: 10 }, (_, idx) => {
    const refinery = refineries[idx % refineries.length] ?? refineries[0];
    const home = refinery ? refinery.pos : ([20, 20] as [number, number]);
    const field = spiceFields[idx] ?? richField;
    return {
      id: `harvester-${idx + 1}`,
      name: `Harvester H${idx + 1}`,
      home,
      field,
      speed: round4(randRange(entityRng, 0.04, 0.065)),
      phase: idx === 0 ? 0.65 : round4(randRange(entityRng, 0, Math.PI * 2)),
    };
  });

  const carriers = Array.from({ length: 4 }, (_, idx) => {
    const depot = depots[idx % depots.length] ?? depots[0];
    const outpost = outposts[(idx * 2) % outposts.length] ?? outposts[0];
    return {
      id: `carrier-${idx + 1}`,
      name: `Carrier C${idx + 1}`,
      fromId: depot?.id ?? 'depot-1',
      toId: outpost?.id ?? 'outpost-1',
      from: depot ? depot.pos : ([14, 16] as [number, number]),
      to: outpost ? outpost.pos : ([24, 24] as [number, number]),
      phase: round4(idx * 0.8),
    };
  });

  const sensors: Array<{ id: string; name: string; pos: [number, number] }> = [
    {
      id: 'sensor-1',
      name: 'Sensor S1',
      pos: [round4(clampCell(richField[0] + 2)), round4(clampCell(richField[1] - 1))],
    },
  ];
  for (let i = 1; i < 24; i += 1) {
    const gx = (i - 1) % 6;
    const gy = Math.floor((i - 1) / 6);
    sensors.push({
      id: `sensor-${i + 1}`,
      name: `Sensor S${i + 1}`,
      pos: [
        round4(clampCell(7 + gx * 10 + randRange(entityRng, -1.8, 1.8))),
        round4(clampCell(8 + gy * 15 + randRange(entityRng, -2.0, 2.0))),
      ],
    });
  }

  const rescuers = depots.map((depot, idx) => ({
    id: `rescuer-${idx + 1}`,
    name: `Rescuer R${idx + 1}`,
    base: [depot.pos[0], depot.pos[1]] as [number, number],
  }));

  const thumperCell: [number, number] = [
    round4(clampCell(richField[0] + 7)),
    round4(clampCell(richField[1] + 5)),
  ];

  const siteGainRng = deriveRng(seed, 77);
  const sensorSites: Array<{ cell: [number, number]; gain: number }> = [
    {
      cell: [round4(clampCell(richField[0] - 5)), round4(clampCell(richField[1] + 4))],
      gain: round4(randRange(siteGainRng, 4, 14)),
    },
    { cell: [48, 12], gain: round4(randRange(siteGainRng, 2, 9)) },
    { cell: [12, 48], gain: round4(randRange(siteGainRng, 2, 9)) },
  ];

  return {
    elevation,
    dune,
    rock,
    spice,
    richField,
    spiceFields,
    outposts,
    refineries,
    depots,
    vendors,
    brokers,
    harvesters,
    carriers,
    sensors,
    rescuers,
    spoofedSensorId: 'sensor-1',
    victimHarvesterId: 'harvester-1',
    compromisedVendorId: 'vendor-3',
    thumperCell,
    sensorSites,
  };
}

function buildSmoothNoiseBase(seed: number): Float32Array {
  const rng = deriveRng(seed, 99);
  const smooth = gaussianBlur(makeWhiteNoise(rng), 4.5);
  return normalizeGrid(smooth);
}

function makeActiveEvents(tick: number): ActiveEvent[] {
  const events: ActiveEvent[] = [];

  if (tick >= SCRIPTED_EVENT_TICKS.storm && tick < 176) {
    events.push({
      id: 'mock-storm-front',
      type: 'storm_front',
      params: { edge: 'ne', radius: 12 },
      start: SCRIPTED_EVENT_TICKS.storm,
      end: 175,
      target: null,
      scripted: true,
    });
  }
  if (tick >= SCRIPTED_EVENT_TICKS.wormSurge && tick < 196) {
    events.push({
      id: 'mock-worm-surge',
      type: 'worm_surge',
      params: { target: 'richest_field', intensity: 0.92 },
      start: SCRIPTED_EVENT_TICKS.wormSurge,
      end: 195,
      target: 'harvester-1',
      scripted: true,
    });
  }
  if (tick >= SCRIPTED_EVENT_TICKS.sensorSpoof && tick < 226) {
    events.push({
      id: 'mock-sensor-spoof',
      type: 'sensor_spoof',
      params: { sensor_id: 'sensor-1', reported_calm: true },
      start: SCRIPTED_EVENT_TICKS.sensorSpoof,
      end: 225,
      target: 'sensor-1',
      scripted: true,
    });
  }
  if (tick >= SCRIPTED_EVENT_TICKS.fraudBurst && tick < 256) {
    events.push({
      id: 'mock-fraud-burst',
      type: 'fraud_burst',
      params: { pattern: 'phantom_harvest_wash_trade', claimed_t: 14.0, recorded_t: 6.1 },
      start: SCRIPTED_EVENT_TICKS.fraudBurst,
      end: 255,
      target: 'vendor-3',
      scripted: true,
    });
  }
  if (tick >= SCRIPTED_EVENT_TICKS.ledgerTamper) {
    events.push({
      id: 'mock-ledger-tamper',
      type: 'ledger_tamper',
      params: { block: SCRIPTED_EVENT_TICKS.tamperBlock, vendor_id: 'vendor-3' },
      start: SCRIPTED_EVENT_TICKS.ledgerTamper,
      end: TOTAL_TICKS - 1,
      target: 'vendor-3',
      scripted: true,
    });
  }

  return events;
}

function makeChain(tick: number, tamperActive: boolean, seed: number, policy: PolicyName): Block[] {
  const headIndex = Math.max(0, tick - 1);
  const chain: Block[] = [];
  const start = Math.max(0, headIndex - 11);
  for (let index = start; index <= headIndex; index += 1) {
    const bad = tamperActive && index >= SCRIPTED_EVENT_TICKS.tamperBlock;
    chain.push({
      index,
      hash: sha256Hex(`${seed}:${policy}:${index}`).slice(0, 12),
      ok: !bad,
    });
  }
  return chain;
}

/**
 * Builds a deterministic 288-frame seeded mock Tape for the given policy and seed.
 * Emits the joined backend contract so mock tapes validate exactly like real tapes.
 */
export function buildMockTape(policy: PolicyName, seed = 2027): Tape {
  const world = generateWorld(seed);
  const riskBase = buildSmoothNoiseBase(seed);
  const frameRng = deriveRng(seed, 303);

  const isBaseline = policy === 'baseline';
  const isNoTrust = policy === 'sentinel_no_trust';
  const isFull = policy === 'sentinel_full';

  const frames: Snapshot[] = [];
  const riskGrid = new Float32Array(GRID_CELLS);
  const riskHiGrid = new Float32Array(GRID_CELLS);
  const stormGrid = new Float32Array(GRID_CELLS);

  let spiceDelivered = 0;
  let harvestersLost = 0;
  let harvestersSaved = 0;
  let waterShortageHours = 0;
  let fraudLoss = 0;
  let cumulativeFuelCost = 0;
  let cumulativeWaterKl = 0;
  let cumulativeWaterPurchase = 0;
  let cumulativeRescueCost = 0;
  let cumulativeThumperCost = 0;
  let thumpersDeployed = 0;
  let spoofsCaught = 0;
  let replansRisk = 0;
  let strandings = 0;
  let wormEventCount = 0;
  let escrowHeld = 0;
  let escrowReleased = 0;
  let escrowFrozen = 0;
  let blockedCount = 0;

  const recentAlerts: Alert[] = [];
  const recentFlaggedTx: FlaggedTransaction[] = [];

  for (let tick = 0; tick < TOTAL_TICKS; tick += 1) {
    const stormActive = tick >= SCRIPTED_EVENT_TICKS.storm && tick < 176;
    const wormSurgeActive = tick >= SCRIPTED_EVENT_TICKS.wormSurge && tick < 196;
    const spoofActive = tick >= SCRIPTED_EVENT_TICKS.sensorSpoof && tick < 226;
    const fraudActive = tick >= SCRIPTED_EVENT_TICKS.fraudBurst && tick < 256;
    const tamperActive = tick >= SCRIPTED_EVENT_TICKS.ledgerTamper;

    const spoofDetected = isFull && tick >= SCRIPTED_EVENT_TICKS.sensorSpoof + 2;
    const vendorQuarantined = isFull && tamperActive;
    const victimLost = isBaseline && tick >= SCRIPTED_EVENT_TICKS.sensorSpoof + 5;

    if (victimLost && harvestersLost === 0) {
      harvestersLost = 1;
      strandings = 1;
    }
    if (!isBaseline && tick === SCRIPTED_EVENT_TICKS.wormSurge + 4) {
      harvestersSaved = 1;
    }

    const thumpers: Thumper[] = [];
    if (!isBaseline && tick >= SCRIPTED_EVENT_TICKS.wormSurge && tick < SCRIPTED_EVENT_TICKS.wormSurge + 12) {
      if (tick === SCRIPTED_EVENT_TICKS.wormSurge) {
        thumpersDeployed = 1;
        cumulativeThumperCost += THUMPER_COST_SOLARI;
      }
      thumpers.push({
        id: 'thumper-1',
        cell: world.thumperCell,
        ticks_left: SCRIPTED_EVENT_TICKS.wormSurge + 12 - tick,
        saving: round4(randRange(frameRng, 300, 900)),
      });
    }

    const stormProgress = stormActive ? (tick - SCRIPTED_EVENT_TICKS.storm) / 56 : -1;
    const stormCenterX = 62 - stormProgress * 44;
    const stormCenterY = 4 + stormProgress * 38;
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const i = y * GRID_SIZE + x;
        let intensity = 0.04 + 0.03 * Math.sin(tick * 0.08 + x * 0.12 - y * 0.09);
        if (stormActive) {
          const dx = x - stormCenterX;
          const dy = y - stormCenterY;
          intensity += 0.88 * Math.exp(-(dx * dx + dy * dy) / 210);
        }
        stormGrid[i] = clamp01(intensity);
      }
    }

    const storms: StormCell[] = stormActive
      ? [{ id: 1, cx: round4(stormCenterX), cy: round4(stormCenterY), radius: 12, intensity: 0.85 }]
      : [];

    const entities: EntityBase[] = [];
    const harvesterPositions: Array<[number, number]> = [];
    const wormCenter: [number, number] = [
      round4(clampCell(world.richField[0] + Math.sin(tick * 0.11) * 1.2)),
      round4(clampCell(world.richField[1] + Math.cos(tick * 0.09) * 1.2)),
    ];

    let shortageThisTick = 0;
    for (let i = 0; i < world.outposts.length; i += 1) {
      const op = world.outposts[i];
      if (!op) continue;
      const drainWave = 0.55 + 0.25 * Math.sin(tick * 0.06 + i * 0.9);
      const stormDip = stormActive ? 0.16 : 0;
      const baselinePenalty = isBaseline ? 0.22 : isNoTrust ? 0.08 : 0;
      const tankFraction = clamp01(drainWave - stormDip - baselinePenalty);
      const tankL = round4(tankFraction * op.capL);
      const forecast: Forecast = {
        p10: round4(clamp01(tankFraction - 0.14)),
        p50: round4(clamp01(tankFraction - 0.04)),
        p90: round4(clamp01(tankFraction + 0.11)),
      };
      const shortage = tankFraction < 0.2;
      if (shortage) shortageThisTick += 1;

      entities.push({
        id: op.id,
        kind: 'outpost',
        name: op.name,
        pos: op.pos,
        trust: 0.96,
        status: shortage ? 'degraded' : 'ok',
        pop: op.pop,
        tank_l: tankL,
        cap_l: op.capL,
        forecast,
        shortage,
      });
    }

    for (const ref of world.refineries) {
      entities.push({
        id: ref.id,
        kind: 'refinery',
        name: ref.name,
        pos: ref.pos,
        trust: 0.94,
        status: 'ok',
      });
    }

    for (const dep of world.depots) {
      entities.push({
        id: dep.id,
        kind: 'depot',
        name: dep.name,
        pos: dep.pos,
        trust: 0.93,
        status: 'ok',
        stock_kl: round4(140 + (tick % 40)),
      });
    }

    for (const vendor of world.vendors) {
      const isCompromised = vendor.id === world.compromisedVendorId;
      let trust = 0.9;
      let status: EntityStatus = 'ok';
      if (isCompromised && fraudActive) {
        trust = isFull ? 0.42 : isNoTrust ? 0.88 : 0.9;
        status = isFull ? 'degraded' : 'ok';
      }
      if (isCompromised && tamperActive) {
        if (vendorQuarantined) {
          trust = 0.18;
          status = 'quarantined';
        } else {
          trust = isNoTrust ? 0.88 : 0.9;
          status = 'ok';
        }
      }
      entities.push({
        id: vendor.id,
        kind: 'vendor',
        name: vendor.name,
        pos: vendor.pos,
        trust: round4(trust),
        status,
        stock_kl: 400,
      });
    }

    for (const broker of world.brokers) {
      entities.push({
        id: broker.id,
        kind: 'broker',
        name: broker.name,
        pos: broker.pos,
        trust: 0.9,
        status: 'ok',
      });
    }

    let victimPos: [number, number] = world.richField;
    for (let i = 0; i < world.harvesters.length; i += 1) {
      const h = world.harvesters[i];
      if (!h) continue;

      const isVictim = h.id === world.victimHarvesterId;
      const avoidWorm = !isBaseline && (wormSurgeActive || (spoofActive && (!isFull || spoofDetected)));
      if (avoidWorm && tick % 4 === 0) {
        replansRisk += 1;
      }
      const route = avoidWorm
        ? makeDetourRoute(h.home, h.field, wormCenter, 8.5)
        : makeStraightRoute(h.home, h.field, 4);

      let progress = 0.5 + 0.5 * Math.sin(tick * h.speed + h.phase);
      if (isVictim && spoofActive && isBaseline) {
        progress = 1.0;
      } else if (isVictim && victimLost) {
        progress = 1.0;
      }

      const pos =
        isVictim && (victimLost || (isBaseline && spoofActive))
          ? wormCenter
          : lerpPoint(h.home, h.field, avoidWorm ? Math.min(0.62, progress) : progress);

      if (isVictim) {
        victimPos = pos;
      }

      const status: EntityStatus = isVictim && victimLost ? 'lost' : avoidWorm && i === 0 ? 'degraded' : 'ok';
      const task = isVictim && victimLost ? 'lost' : avoidWorm ? 'reroute' : progress > 0.72 ? 'extract' : 'transit';
      const cargo = isVictim && victimLost ? 0 : round4(progress * 11.4);
      const fuel = round4(Math.max(18, 100 - ((tick * 0.4 + i * 7) % 72)));

      harvesterPositions.push(pos);
      entities.push({
        id: h.id,
        kind: 'harvester',
        name: h.name,
        pos,
        trust: 0.92,
        status,
        task,
        route,
        cargo_t: cargo,
        fuel,
        field: i % world.spiceFields.length,
        dest: 'refinery-1',
        replanned_at: avoidWorm ? tick : null,
        lost_cause: isVictim && victimLost ? 'worm' : null,
      });
    }

    const shipments: Shipment[] = [];
    for (const c of world.carriers) {
      const progress = 0.5 + 0.5 * Math.sin(tick * 0.08 + c.phase);
      const pos = lerpPoint(c.from, c.to, progress);
      const route = makeStraightRoute(c.from, c.to, 4);
      const kl = round4(18 + (stormActive ? 10 : 0) + (isFull ? 4 : 0));
      cumulativeWaterKl += kl * 0.05;
      cumulativeWaterPurchase += kl * 0.02;

      entities.push({
        id: c.id,
        kind: 'carrier',
        name: c.name,
        pos,
        trust: 0.94,
        status: 'ok',
        task: 'transit',
        route,
        load_kl: kl,
      });
      shipments.push({
        from: c.fromId,
        to: c.toId,
        kl,
        carrier: c.id,
        phase: progress > 0.5 ? 'to_source' : 'to_sink',
        route,
      });
    }

    let maxRiskVal = -1;
    let maxRiskCell: [number, number] = world.richField;
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const i = y * GRID_SIZE + x;
        const base = (riskBase[i] ?? 0) * 0.24;
        const temporal = 0.05 * Math.sin(tick * 0.07 + x * 0.14 + y * 0.11);
        let r = base + temporal;

        for (const hp of harvesterPositions) {
          const dx = x - hp[0];
          const dy = y - hp[1];
          r += 0.22 * Math.exp(-(dx * dx + dy * dy) / 14);
        }

        if (wormSurgeActive) {
          const dx = x - wormCenter[0];
          const dy = y - wormCenter[1];
          r += 0.72 * Math.exp(-(dx * dx + dy * dy) / 28);
        } else if (spoofActive) {
          const dx = x - wormCenter[0];
          const dy = y - wormCenter[1];
          const visibleFactor = isFull && spoofDetected ? 0.78 : 0.12;
          r += visibleFactor * Math.exp(-(dx * dx + dy * dy) / 24);
        }

        if (thumpers.length > 0) {
          const tdx = x - world.thumperCell[0];
          const tdy = y - world.thumperCell[1];
          r += 0.35 * Math.exp(-(tdx * tdx + tdy * tdy) / 10);
        }

        const clamped = clamp01(r);
        riskGrid[i] = clamped;
        const hi = clamp01(clamped + 0.08 + 0.12 * (1 - clamped));
        riskHiGrid[i] = hi >= clamped ? hi : clamped;

        if (clamped > maxRiskVal) {
          maxRiskVal = clamped;
          maxRiskCell = [x, y];
        }
      }
    }

    const imputedCells: Array<[number, number]> = [];
    for (let i = 0; i < world.sensors.length; i += 1) {
      const s = world.sensors[i];
      if (!s) continue;
      const sx = Math.round(clampCell(s.pos[0]));
      const sy = Math.round(clampCell(s.pos[1]));
      const stormAtSensor = stormGrid[sy * GRID_SIZE + sx] ?? 0;
      const trueRiskAtSensor = riskGrid[sy * GRID_SIZE + sx] ?? 0;

      const isSpoofed = s.id === world.spoofedSensorId && spoofActive;
      const buriedByStorm = stormAtSensor > 0.7 && i % 3 === 0;

      let trust = 0.91;
      let status: EntityStatus = 'ok';
      let reading = trueRiskAtSensor;
      let consistency = 0.93 - stormAtSensor * 0.18;
      let z = 0;
      let flagged = false;

      if (isSpoofed) {
        reading = 0.02;
        consistency = 0.11;
        z = 2.4;
        flagged = true;
        if (spoofDetected) {
          trust = 0.19;
          status = 'quarantined';
          imputedCells.push([sx, sy]);
          if (tick === SCRIPTED_EVENT_TICKS.sensorSpoof + 2) {
            spoofsCaught = 1;
          }
        } else if (isFull && tick === SCRIPTED_EVENT_TICKS.sensorSpoof + 1) {
          trust = 0.44;
          status = 'degraded';
        }
      } else if (buriedByStorm) {
        status = 'degraded';
        consistency = 0.42;
        imputedCells.push([sx, sy]);
      }

      entities.push({
        id: s.id,
        kind: 'sensor',
        name: s.name,
        pos: s.pos,
        trust: round4(trust),
        status,
        reading: round4(clamp01(reading)),
        consistency: round4(clamp01(consistency)),
        z: round4(z),
        flagged,
      });
    }

    const rescueAssignments: RescueAssignment[] = [];
    const rescueUnsaved: RescueUnsaved[] = [];
    const rescueWindow =
      !isBaseline &&
      tick >= SCRIPTED_EVENT_TICKS.wormSurge &&
      tick < SCRIPTED_EVENT_TICKS.wormSurge + 16;

    for (let i = 0; i < world.rescuers.length; i += 1) {
      const r = world.rescuers[i];
      if (!r) continue;
      let pos = r.base;
      let route: Array<[number, number]> | undefined;
      let target: string | null = null;

      if (rescueWindow && i === 0) {
        const t = (tick - SCRIPTED_EVENT_TICKS.wormSurge) / 15;
        pos = lerpPoint(r.base, victimPos, t);
        route = makeStraightRoute(r.base, victimPos, 4);
        target = world.victimHarvesterId;
        rescueAssignments.push({
          rescuer_id: r.id,
          harvester_id: world.victimHarvesterId,
          eta: Math.max(1, Math.ceil(distance(pos, victimPos) / 4)),
          tick,
        });
        cumulativeRescueCost += 200;
      }

      entities.push({
        id: r.id,
        kind: 'rescuer',
        name: r.name,
        pos,
        trust: 0.96,
        status: 'ok',
        ...(route ? { route } : {}),
        target,
      });
    }

    if (victimLost) {
      rescueUnsaved.push({
        harvester_id: world.victimHarvesterId,
        shortfall_ticks: 3,
      });
    }

    const hotspots: Hotspot[] = [
      {
        cell: maxRiskCell,
        p: round4(Math.max(0.25, maxRiskVal)),
        r: 1,
        eta_ticks: Math.max(1, wormSurgeActive ? 3 : 9),
        drivers: wormSurgeActive
          ? ['worm_surge', 'seismic_spike']
          : spoofActive && spoofDetected
            ? ['sensor_spoof_healed', 'seismic_spike']
            : ['seismic_drift'],
        label: 'H1',
      },
    ];
    for (let i = 1; i < 8; i += 1) {
      const field = world.spiceFields[i] ?? world.richField;
      const cx = Math.round(clampCell(field[0]));
      const cy = Math.round(clampCell(field[1]));
      const cellRisk = riskGrid[cy * GRID_SIZE + cx] ?? 0.15;
      hotspots.push({
        cell: [cx, cy],
        p: round4(clamp01(Math.max(0.1, cellRisk))),
        r: round4(clamp01(cellRisk)),
        eta_ticks: Math.max(2, 16 - i),
        drivers: stormActive && i % 2 === 0 ? ['storm_front', 'harvester_noise'] : ['harvester_noise'],
        label: `H${i + 1}`,
      });
    }

    const wormEvents: Array<[number, number]> = wormSurgeActive
      ? [[Math.round(wormCenter[0]), Math.round(wormCenter[1])]]
      : [];
    if (tick === SCRIPTED_EVENT_TICKS.wormSurge) {
      wormEventCount += 1;
    }

    if (tick === SCRIPTED_EVENT_TICKS.storm) {
      recentAlerts.unshift({
        id: `alert-storm-${tick}`,
        severity: 'warn',
        text: 'Storm front entering from north-east, wind shear rising',
        entity_id: 'outpost-1',
        tick,
      });
    }
    if (tick === SCRIPTED_EVENT_TICKS.wormSurge) {
      recentAlerts.unshift({
        id: `alert-worm-${tick}`,
        severity: 'critical',
        text: `Worm risk ${round4(Math.max(0.7, maxRiskVal))} near richest field, ETA 3 ticks`,
        entity_id: world.victimHarvesterId,
        tick,
      });
    }
    if (tick === SCRIPTED_EVENT_TICKS.sensorSpoof) {
      recentAlerts.unshift({
        id: `alert-spoof-start-${tick}`,
        severity: isFull ? 'warn' : 'info',
        text: 'Anomaly reported on sensor-1 reading vs neighbour consensus',
        entity_id: world.spoofedSensorId,
        tick,
      });
    }
    if (spoofDetected && tick === SCRIPTED_EVENT_TICKS.sensorSpoof + 2) {
      recentAlerts.unshift({
        id: `alert-spoof-caught-${tick}`,
        severity: 'critical',
        text: 'Sensor spoof detected at sensor-1, quarantined and risk map healed',
        entity_id: world.spoofedSensorId,
        tick,
      });
    }
    if (victimLost && tick === SCRIPTED_EVENT_TICKS.sensorSpoof + 5) {
      recentAlerts.unshift({
        id: `alert-lost-${tick}`,
        severity: 'critical',
        text: 'Harvester H1 lost in hidden worm zone after spoofed calm reading',
        entity_id: world.victimHarvesterId,
        tick,
      });
    }
    if (tick === SCRIPTED_EVENT_TICKS.fraudBurst) {
      recentAlerts.unshift({
        id: `alert-fraud-${tick}`,
        severity: 'warn',
        text: 'Fraud burst flagged: phantom_harvest (14.0t claimed vs 6.1t recorded)',
        entity_id: world.compromisedVendorId,
        tick,
      });
    }
    if (tick === SCRIPTED_EVENT_TICKS.ledgerTamper) {
      recentAlerts.unshift({
        id: `alert-tamper-${tick}`,
        severity: 'critical',
        text: vendorQuarantined
          ? `Ledger break at block ${SCRIPTED_EVENT_TICKS.tamperBlock}, Vendor V3 quarantined`
          : `Ledger break detected at block ${SCRIPTED_EVENT_TICKS.tamperBlock}`,
        entity_id: world.compromisedVendorId,
        tick,
      });
    }
    if (recentAlerts.length > 16) {
      recentAlerts.length = 16;
    }

    if (fraudActive && tick % 3 === 0) {
      const idx = Math.floor((tick - SCRIPTED_EVENT_TICKS.fraudBurst) / 3);
      const reasonOptions: string[][] = [
        ['phantom_harvest', 'mass_balance'],
        ['wash_trade', 'ring'],
        ['fuel_theft', 'mass_balance'],
        ['phantom_harvest', 'wash_trade'],
      ];
      const reasons = reasonOptions[idx % reasonOptions.length] ?? ['phantom_harvest'];
      const amount = round4(6400 + frameRng() * 5200);
      const held = isFull && idx % 2 === 0;
      recentFlaggedTx.unshift({
        id: `tx-fraud-${tick}`,
        tick,
        type: 'spice_sale',
        from_id: world.compromisedVendorId,
        to_id: world.victimHarvesterId,
        amount_solari: amount,
        score: round4(0.76 + (idx % 4) * 0.05),
        reasons,
        held,
      });
      if (recentFlaggedTx.length > 20) {
        recentFlaggedTx.length = 20;
      }
      if (held) {
        escrowHeld += 1;
        blockedCount += 1;
        escrowFrozen += 1;
      } else if (isFull) {
        escrowReleased += 1;
      }
      fraudLoss += isFull ? amount * 0.08 : amount;
    } else if (tick > 40 && tick % 28 === 0) {
      const amount = round4(1100 + frameRng() * 400);
      recentFlaggedTx.unshift({
        id: `tx-check-${tick}`,
        tick,
        type: 'water_purchase',
        from_id: 'depot-1',
        to_id: 'vendor-1',
        amount_solari: amount,
        score: round4(0.61 + frameRng() * 0.08),
        reasons: ['outlier_price'],
        held: false,
      });
      if (recentFlaggedTx.length > 20) {
        recentFlaggedTx.length = 20;
      }
      if (!isFull) {
        fraudLoss += 320;
      }
    }

    const harvestRate = victimLost ? 0.54 : isFull ? 0.72 : isNoTrust ? 0.68 : 0.62;
    spiceDelivered += harvestRate;
    cumulativeFuelCost += isBaseline ? 72 : 58;
    waterShortageHours += shortageThisTick * 0.25;

    const replacement = harvestersLost * HARVESTER_REPLACEMENT_SOLARI;
    const revenue = round4(spiceDelivered * SPICE_PRICE_SOLARI);
    const fuel = round4(cumulativeFuelCost * C_FUEL_SOLARI);
    const shortagePenalty = round4(waterShortageHours * SHORTAGE_PENALTY_PER_HOUR);
    const fraudLossRounded = round4(fraudLoss);
    const netProfit = round4(
      revenue -
        fuel -
        replacement -
        fraudLossRounded -
        shortagePenalty -
        cumulativeThumperCost -
        cumulativeRescueCost -
        cumulativeWaterPurchase,
    );
    const waterPerKg = round4(cumulativeWaterKl / Math.max(1, spiceDelivered));

    const missionHealth = round4(
      clamp01(
        (98 -
          harvestersLost * 26 -
          waterShortageHours * 0.8 -
          (fraudLossRounded / 10000) * 6 -
          (tamperActive && !vendorQuarantined ? 14 : 0)) /
          100,
      ) * 100,
    );

    const kpis: Kpis = {
      spice_delivered_t: round4(spiceDelivered),
      harvesters_lost: harvestersLost,
      lost_worm: harvestersLost,
      lost_storm: 0,
      water_shortage_hours: round4(waterShortageHours),
      harvesters_saved: harvestersSaved,
      thumpers_deployed: thumpersDeployed,
      spoofs_caught: spoofsCaught,
      replans_risk: replansRisk,
      worm_events: wormEventCount,
      strandings,
      harvesters_active: 10 - harvestersLost,
      min_water_days: round4(clamp01(1 - waterShortageHours / 100) * 3),
      mission_health: missionHealth,
      sensors_quarantined: spoofDetected ? 1 : 0,
      sensors_offline: 0,
      fraud_loss: fraudLossRounded,
      flagged: recentFlaggedTx.length,
      blocked: blockedCount,
      escrow_held: escrowHeld,
      escrow_released: escrowReleased,
      escrow_frozen: escrowFrozen,
    };

    const kpisSolari: KpisSolari = {
      revenue,
      fuel,
      replacement,
      thumpers: cumulativeThumperCost,
      water_purchase: round4(cumulativeWaterPurchase),
      shortage_penalty: shortagePenalty,
      rescue: round4(cumulativeRescueCost),
      net_profit: netProfit,
      harvesters_saved: harvestersSaved,
      water_per_kg: waterPerKg,
      recycling_index: RECYCLING_INDEX,
    };

    const ledgerHead: LedgerHead = {
      index: tick,
      hash: sha256Hex(`${seed}:${policy}:${tick}`).slice(0, 16),
      ok: !tamperActive,
      first_bad: tamperActive ? SCRIPTED_EVENT_TICKS.tamperBlock : null,
    };

    const sensorSites: SensorSite[] = world.sensorSites.map((site) => ({
      cell: [site.cell[0], site.cell[1]],
      gain: site.gain,
    }));

    const selectedIndex = isBaseline ? 0 : isNoTrust ? 1 : 2;
    const pareto: ParetoPlan[] = PARETO_TEMPLATES.map((tpl, idx) => ({
      ...tpl,
      weights: { ...tpl.weights },
      selected: idx === selectedIndex,
    }));

    frames.push({
      tick,
      sim_time: tick * TICK_MINUTES,
      speed: 1,
      policy,
      seed,
      risk_b64: encodeGrid(riskGrid),
      risk_hi_b64: encodeGrid(riskHiGrid),
      storm_b64: encodeGrid(stormGrid),
      entities,
      hotspots,
      shipments,
      alerts: recentAlerts.map((a) => ({ ...a })),
      kpis,
      kpis_solari: kpisSolari,
      active_events: makeActiveEvents(tick),
      worm_events: wormEvents,
      storms,
      thumpers,
      rescue: {
        assignments: rescueAssignments,
        unsaved: rescueUnsaved,
      },
      pareto,
      imputed_cells: imputedCells,
      sensor_sites: sensorSites,
      assumptions: { ...MOCK_ASSUMPTIONS },
      model: { ...MOCK_MODEL },
      flagged_tx: recentFlaggedTx.map((tx) => ({ ...tx, reasons: [...tx.reasons] })),
      ledger_head: ledgerHead,
      chain: makeChain(tick, tamperActive, seed, policy),
      preset: {
        name: MOCK_PRESET.name,
        aliases: { ...MOCK_PRESET.aliases },
      },
    });
  }

  const tapeHash = computeTapeHash(frames);

  return {
    meta: {
      seed,
      policy,
      ticks: frames.length,
      tape_hash: tapeHash,
      service: 'mock',
      contract_version: runtimeConfig.contractVersion,
      label: 'MOCK',
      mock: true,
    },
    world: {
      service: 'mock',
      seed,
      size: GRID_SIZE,
      cell_km: 1,
      tick_minutes: TICK_MINUTES,
      grid_size: GRID_SIZE,
      label: 'MOCK',
      mock: true,
      elevation_b64: encodeGrid(world.elevation),
      dune_b64: encodeGrid(world.dune),
      rock_b64: encodeGrid(world.rock),
      spice_b64: encodeGrid(world.spice),
      rich_field: world.richField,
      spice_fields: world.spiceFields,
      roster: {
        outpost: world.outposts.length,
        refinery: world.refineries.length,
        depot: world.depots.length,
        vendor: world.vendors.length,
        broker: world.brokers.length,
        harvester: world.harvesters.length,
        carrier: world.carriers.length,
        sensor: world.sensors.length,
        rescuer: world.rescuers.length,
      },
      preset: { name: MOCK_PRESET.name, aliases: { ...MOCK_PRESET.aliases } },
    },
    frames,
  };
}

