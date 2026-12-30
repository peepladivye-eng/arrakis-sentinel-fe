# Design Document — backend-tapes-integration

## Introduction

This design replaces the Arrakis Sentinel client's single-feed mock Snapshot contract with the joined shape of the two real backend tape feeds (world + integrity), vendored read-only archives under `public/tapes/`. It specifies: the new `src/api/types.ts` contract; a path-precise dual-feed validation core and tick-joining overlay at the source boundary (`src/app/source`); a `resolveTape` hook on `TapeSource` so single-feed mock playback and dual-feed backend playback share one playback engine; runtime/store wiring defaults; consumer updates across the store clock, panel mappers, and scene adapters; mock parity so mock tapes and backend tapes validate identically; the test design including a real-tape integration suite; and the ops/documentation steps. All work stays inside app-lane owned folders; ui-lane copy files are untouched.

Design values, layout, copy, and icons are not changed by this feature; panels are only re-fed by updated mappers. Project rules F1–F15 and S1–S5 apply (notably F7 no business logic, F8 single Snapshot import site, F9 zero re-renders per frame, F11 mock labelling, F12 no new dependencies).

## Goals

- One joined Snapshot type, one validation core, one playback engine for mock and real tapes.
- Loud, path-precise rejection of malformed or version-incompatible feeds; no partial rendering.
- Real backend tapes replay through the existing seek/step/speed clock UX unchanged.
- Mock generation emits the joined contract so fixtures remain meaningful and validation parity is provable.
- Global gates (`npm run check`, `bench:calls`, `shots:world`, `budgets`) stay green.

## Non-goals

- No backend changes, no runtime network calls to any backend (F15; tapes are vendored static assets).
- No new panels, primitives, tokens, or copy entries (ui lane owns those files).
- No LiveSource protocol change beyond emitting the joined frame shape from mock server data.

## Architecture Overview

```mermaid
flowchart LR
  subgraph Public["public/tapes/"]
    WT["<policy>.json.gz (world feed)"]
    IT["integrity-<policy>.json.gz (integrity feed)"]
    MT["mock-<policy>.json.gz (joined mock tape)"]
  end
  subgraph Source["src/app/source"]
    BTS["backendTapes.ts: URL helpers + fetch + decompress + validate + join"]
    VAL["validation core: validateJoinedFrame / validateWorldTape / validateIntegrityTape / validateTape"]
    TS["TapeSource (resolveTape hook)"]
  end
  subgraph Store["src/app/store"]
    ST["createSentinelStore (default sourceFactory -> createBackendTapeSource)"]
  end
  subgraph Connect["src/connect"]
    RT["runtime.ts (backend URL default, ?tape= override, isActiveTapeMock)"]
    MAP["panel mappers (core + extra)"]
    SCN["scene adapters + worldAdapter"]
  end
  WT --> BTS
  IT --> BTS
  BTS -->|"joined Tape"| TS
  MT -->|"fetch/decompress/validate (single tape, same frame core)"| TS
  TS --> ST
  ST --> RT
  RT --> MAP
  RT --> SCN
```

The join happens once, at the source boundary. Everything downstream of `TapeSource` sees exactly one frame type, so the store, mappers, and scene adapters never learn that two feeds existed.

### Module responsibilities

| Module | Change |
| --- | --- |
| `src/api/types.ts` | Rewritten joined contract (R1) |
| `src/app/source/joinedFrame.ts` (new) | Shared joined-frame structural validation used by all tape paths |
| `src/app/source/validateTape.ts` | Becomes meta + world-static validation, joined-frame delegation, version rule, `decompressGzip`, `TapeValidationError` stays |
| `src/app/source/backendTapes.ts` (new) | URL helpers, dual-feed fetch/decompress/parse, `validateWorldTape`, `validateIntegrityTape`, `joinBackendTapes`, `createBackendTapeSource` |
| `src/app/source/TapeSource.ts` | Optional `resolveTape` hook in `connect()` only |
| `src/app/source/types.ts` | Unchanged interface surface |
| `src/app/store/createSentinelStore.ts` | `formatSimMinutes` + default factory switch |
| `src/connect/runtime.ts` | Backend URL default, mock URL helper retained, `isActiveTapeMock` rule |
| `src/connect/panels/core/mappers.ts`, `.../extra/mappers.ts` | Field-source swaps (R5.2–R5.3) |
| `src/connect/scene/adapters.ts`, `.../worldAdapter.ts` | `worm_events` / `storms` driven placement with existing fallbacks (R5.4) |
| `src/mock/seeded/buildMockTape.ts`, `scripts/fakeServer.ts`, `scripts/build-mock-tapes.ts` | Joined-contract emission (R6) |
| `src/tests/*` | Suite updates + new `backend-tapes.test.ts` (R7) |
| `docs/CONTRACT.md`, `docs/BLOCKERS.md`, `docs/INTEGRATION-NOTES.md` | Documentation rewrite (R8) |
| `public/tapes/*.json.gz` | Six vendored backend archives (R4) |

## Section 1: Joined Data Contract (`src/api/types.ts`)

The whole file is rewritten. `POLICY_NAMES` stays exported. Every consumer continues to import the Snapshot type only from here (F8); no duplicate frame type is declared anywhere else.

```ts
export type PolicyName = 'baseline' | 'sentinel_no_trust' | 'sentinel_full';
export const POLICY_NAMES: readonly PolicyName[] = ['baseline', 'sentinel_no_trust', 'sentinel_full'] as const;

export type EntityKind =
  | 'outpost' | 'refinery' | 'depot' | 'vendor' | 'broker'
  | 'harvester' | 'carrier' | 'sensor' | 'rescuer';

export type EntityStatus = 'ok' | 'degraded' | 'quarantined' | 'lost' | 'offline';

export type AlertSeverity = 'info' | 'warn' | 'critical';

export interface Forecast { p10: number; p50: number; p90: number; }

export interface EntityBase {
  id: string;
  kind: EntityKind;
  name: string;
  pos: [number, number];
  trust: number;          // world value; integrity value wins in the join
  status: EntityStatus;    // world value; integrity wins unless world is lost/offline
  pop?: number;
  // depot, vendor
  stock_kl?: number;
  // outpost
  forecast?: Forecast;
  shortage?: boolean;
  tank_l?: number;         // retained for outpost water rows (world roster-derived)
  cap_l?: number;
  // harvester
  task?: string;
  route?: Array<[number, number]>;
  cargo_t?: number;
  fuel?: number;
  field?: [number, number];
  dest?: [number, number];
  replanned_at?: number | null;
  lost_cause?: string | null;
  // carrier
  load_kl?: number;
  // rescuer
  target?: string | null;
  // sensor
  reading?: number;
  consistency?: number;
  z?: number;
  flagged?: boolean;
}

export interface Hotspot { cell: [number, number]; p: number; r: number; eta_ticks: number; drivers: string[]; label: string; }

export interface Shipment { from: string; to: string; kl: number; carrier: string | null; phase: string; route: Array<[number, number]>; }

export interface Alert { id: string; severity: AlertSeverity; text: string; entity_id: string | null; tick: number; }

export interface FlaggedTransaction {
  id: string; tick: number; type: string;
  from_id: string | null; to_id: string | null;
  amount_solari: number; score: number; reasons: string[]; held: boolean;
}

export interface LedgerHead { index: number; hash: string; ok: boolean; first_bad: number | null; }
export interface Block { index: number; hash: string; ok: boolean; }

export interface Kpis {
  // world feed
  spice_delivered_t: number; harvesters_lost: number; lost_worm: number; lost_storm: number;
  water_shortage_hours: number; harvesters_saved: number; thumpers_deployed: number;
  spoofs_caught: number; replans_risk: number; worm_events: number; strandings: number;
  harvesters_active: number; min_water_days: number; mission_health: number;
  sensors_quarantined: number; sensors_offline: number;
  // integrity overlay (join)
  fraud_loss: number; flagged: number; blocked: number;
  escrow_held: number; escrow_released: number; escrow_frozen: number;
}

export interface KpisSolari {
  revenue: number; fuel: number; replacement: number; thumpers: number;
  water_purchase: number; shortage_penalty: number; rescue: number;
  net_profit: number; harvesters_saved: number; water_per_kg: number; recycling_index: number;
}

export interface ActiveEvent {
  id: string; type: string;
  params: Record<string, string | number | boolean>;
  start: number; end: number; target: string | null; scripted: boolean;
}

export interface WormEvent { cell: [number, number]; }
export interface StormCell { id: string; cx: number; cy: number; radius: number; intensity: number; }
export interface Thumper { id: string; cell: [number, number]; ticks_left: number; saving: boolean; }
export interface RescueAssignment { rescuer_id: string; harvester_id: string; eta: number; tick: number; }
export interface RescueUnsaved { harvester_id: string; shortfall_ticks: number; }
export interface RescueState { assignments: RescueAssignment[]; unsaved: RescueUnsaved[]; }
export interface ParetoPlan { weights: { beta: number; profit: number }; exp_tonnes: number; exp_loss: number; water_use: number; selected: boolean; }
export interface SensorSite { cell: [number, number]; gain: number; }
export interface Assumptions {
  spice_price: number; machine_value: number; gamma: number; c_fuel: number;
  recycling_index: number; thumper_cost: number; shortage_penalty_per_hour: number;
}
export interface ModelState { risk: number; water: number; }

export interface PresetInfo { name: string; aliases: Record<string, string>; hazard?: string; currency?: string; }

export interface Snapshot {
  tick: number;
  sim_time: number;          // integer sim minutes; tick_minutes = 15
  speed: number;
  policy: PolicyName;
  seed: number;
  risk_b64: string;
  risk_hi_b64?: string;
  storm_b64: string;
  entities: EntityBase[];
  hotspots: Hotspot[];
  shipments: Shipment[];
  alerts: Alert[];
  kpis: Kpis;
  kpis_solari: KpisSolari;
  active_events: ActiveEvent[];
  worm_events: WormEvent[];
  storms: StormCell[];
  thumpers: Thumper[];
  rescue: RescueState;
  pareto: ParetoPlan[];
  imputed_cells: Array<[number, number]>;
  sensor_sites: SensorSite[];
  assumptions: Assumptions;
  model: ModelState;
  // integrity overlay (join)
  flagged_tx: FlaggedTransaction[];
  ledger_head: LedgerHead;
  chain: Block[];
  preset?: PresetInfo;       // carried on frames for alias lookup (F5); optional for live payloads
}

export type TapeService = 'world' | 'integrity' | 'mock';

export interface TapeMeta {
  seed: number;
  policy: PolicyName;
  ticks: number;
  tape_hash: string;
  service: TapeService;
  scenario?: string;
  preset?: string;
  contract_version?: string;   // absent on backend v1 feeds; present on mock tapes
  label?: string;
  mock?: boolean;
}

export interface Tape {
  meta: TapeMeta;
  world: Record<string, unknown>;   // backend world static block, passed through unchanged
  frames: Snapshot[];               // joined frames
}
```

Notes:

- `sim_time` becomes `number` (integer minutes). The clock formatting moves to the store (Section 6.1), so the `ClockSlice.simTime` string UX is preserved.
- `risk_hi_b64`, `preset` stay optional; every other previously-optional final-scope field (`thumpers`, `rescue`, `pareto`, `kpis_solari`, `imputed_cells`, `sensor_sites`) becomes required because the backend emits them on every frame and mock parity guarantees them.
- World-static typed accessors (`size`, `cell_km`, `tick_minutes`, grid b64 strings, roster, fields, preset) stay behind `Record<string, unknown>` on `Tape.world`; the world validator checks them structurally (Section 2.2) and `decodeWorldTerrain` keeps its defensive string checks. A small `src/app/source/worldStatic.ts` typed reader may be added if mappers need `tick_minutes`; default 15 comes from `runtimeConfig` (see Section 5.1) instead, so no new typed world surface is required.

## Section 2: Validation Core (`src/app/source`)

### 2.1 Error channel (unchanged shape, reused everywhere)

`TapeValidationError { code, message, path?, tapeVersion?, expectedMajor? }` with codes `INVALID_SHAPE | VERSION_MISMATCH | EMPTY_TAPE | PARSE_FAILED | DECOMPRESS_FAILED | FETCH_FAILED | CLOSED`, plus `toSourceError`/`toSourceError(err, fallback)` mapping. Every failure below throws this type or surfaces it through `SourceError`; the store sets `clock.error` and panels render the existing error surface. No silent coercion, no partial frames (R2.7).

### 2.2 File split and responsibilities

- `src/app/source/joinedFrame.ts` (new): `validateJoinedFrameAt(raw, path)` — pure structural validation of one joined frame: required keys, `sim_time` integer >= 0, grid string length checks via the existing `assertValidGridBase64(..., runtimeConfig.gridSize)`, coordinate pairs, `EntityKind`/`EntityStatus`/`AlertSeverity`/policy enum membership, per-kind optional field typing (including nullable `replanned_at`/`lost_cause`/`target`/`entity_id`), exact KPI and solari key sets, and overlay shapes (`flagged_tx`, `ledger_head`, `chain`). This is the single validation core shared by backend and mock paths.
- `validateTape.ts` (rewritten, same exports where possible): `parseSemver`, `decompressGzip`, `TapeValidationError`, `toSourceError` stay; `validateTape(raw, expectedVersion)` becomes the single-tape path (mock tapes and any future joined single-file tape): meta validation + version rule (Section 2.3) + world-static validation (Section 2.4) + tick coverage over `frames` using `validateJoinedFrameAt`. `validateSnapshotAt` moves into `joinedFrame.ts`; `isValidSnapshot` is retained as a thin try/catch wrapper for tests.
- `backendTapes.ts` (new): `validateWorldTape`, `validateIntegrityTape`, `joinBackendTapes`, URL helpers, and `createBackendTapeSource` (Sections 2.4–2.5, 3).

Enum sets (`VALID_ENTITY_KINDS` now including `broker`, `VALID_ENTITY_STATUSES` now including `offline`) live in `joinedFrame.ts` beside the per-kind field tables, typed as `ReadonlySet<EntityKind>` etc. No `any`; raw values stay `unknown` until narrowed.

### 2.3 Contract Version Rule (R2.3–R2.4)

One shared function `checkContractVersion(meta, expectedVersion)`:

1. If `meta.contract_version` is present (non-empty string): parse with `parseSemver`; malformed or major mismatch against `runtimeConfig.contractVersion` throws `VERSION_MISMATCH` with `tapeVersion` set to the tape's string (or `'malformed'`) and `expectedMajor` set to the client major, path `meta.contract_version`.
2. If absent: require `meta.service === 'world' | 'integrity' | 'mock'`; anything else throws `VERSION_MISMATCH` with `tapeVersion 'missing'`, path `meta.contract_version`. A recognized `service` plus a body that passes the corresponding structural validator is the accepted backend v1 schema.

Both single-tape and dual-feed paths call this first, so a version failure is identical regardless of entry point, and the error names both versions in its message (e.g. `tape "0.9.3" vs client major 1`, or `missing contract_version and unknown meta.service "telemetry"`).

### 2.4 World-feed validation (`validateWorldTape(raw, expectedVersion)`)

- Root is a record; `meta` is a record; `meta.service === 'world'` (else `INVALID_SHAPE` at `meta.service`); `checkContractVersion`.
- Meta keys: `seed` integer, `policy` in `POLICY_NAMES`, `ticks` non-negative integer equal to `frames.length` (else `INVALID_SHAPE` at `meta.ticks`), `tape_hash` non-empty string, optional `scenario`/`preset` strings.
- World static block (`world`): `size === runtimeConfig.gridSize`, `cell_km` finite positive, `tick_minutes === 15`, each of `elevation_b64 | dune_b64 | rock_b64 | spice_b64` a string decoding to exactly `gridSize * gridSize` bytes (4096) through the existing base64 grid length assertion, `roster` an array of `{ id, kind (EntityKind), name, cell: [x, y] }` records (at least one entry), `fields` an array of `{ index, cell, stock_t, spice }` records, `preset` a record `{ name, aliases, hazard?, currency? }` with string aliases. All errors carry the offending path (e.g. `world.roster[7].kind`).
- Frames: every world frame validated with a world-specific checker that enforces the world frame key set — `tick` integer, `sim_time` integer minutes, `speed`/`seed` finite/integer, `policy` enum, `preset` name string, `risk_b64`/`risk_hi_b64`/`storm_b64` grid strings (risk/storm required, hi optional), `entities` (id/kind/name/pos/trust/status plus per-kind optionals), `hotspots` (`cell`, finite `p`/`r`/`eta_ticks`, string `drivers[]`, string `label`), `shipments` (`from`/`to`/`kl`/nullable `carrier`/string `phase`/`route` coords), `alerts` (`id`, severity enum, `text`, `entity_id` string-or-null, integer `tick`), `kpis` exactly the world key set, `kpis_solari` exactly the solari key set, `active_events` (`id`, non-empty `type`, scalar `params`, finite `start`/`end`, nullable `target`, boolean `scripted`), `worm_events` coord pairs, `storms` (`id`, finite `cx`/`cy`/`radius`/`intensity`), `thumpers` (`id`, `cell`, `ticks_left`, boolean `saving`), `rescue` (`assignments` with `rescuer_id`/`harvester_id`/`eta`/`tick`, `unsaved` with `harvester_id`/`shortfall_ticks`), `pareto` (`weights.beta`/`weights.profit`, `exp_tonnes`/`exp_loss`/`water_use` finite, boolean `selected`), `imputed_cells` coord pairs, `sensor_sites` (`cell` pair, finite `gain`), `assumptions` (seven finite numeric keys), `model` (`risk`, `water` finite). Absence of any required key fails at `frames[i].<key>`.
- Coverage: ticks strictly increasing, exactly `1..meta.ticks` (R2.6); deviations fail at `frames[i].tick` naming the expected value.

Output type: `WorldBackendTape` (module-local interface mirroring the feed: `meta`, `world`, `frames: WorldFrame[]` where `WorldFrame` is the world-frame subset of `Snapshot` minus overlay fields).

### 2.5 Integrity-feed validation (`validateIntegrityTape(raw, expectedVersion)`)

- `meta.service === 'integrity'`; `checkContractVersion`; `meta.seed` integer, `meta.policy` enum, `meta.ticks` non-negative integer equal to `frames.length`; `tape_hash` when present must be a non-empty string (the integrity feed may omit it; omission is tolerated because the joined tape's hash comes from the world feed).
- Per frame: `tick` integer; `entities[]` with `id`, finite `trust`, and `status` restricted to `ok | degraded | quarantined` (a `lost`/`offline` value on the integrity feed is an integrity-side shape error — those statuses are world-owned); `flagged_tx[]` with `id`, integer `tick`, non-empty `type`, nullable `from_id`/`to_id`, finite `amount_solari`/`score`, string `reasons[]`, boolean `held`; `alerts[]` same alert shape; `ledger_head` with integer `index`, string `hash`, boolean `ok`, `first_bad` integer-or-null and, critically, `index === tick - 1` (else `INVALID_SHAPE` at `frames[i].ledger_head.index` with the expected value in the message); `chain[]` of `{ index, hash, ok }` with strictly increasing indexes; `kpis` with exactly the six integrity keys (`fraud_loss`, `flagged`, `blocked`, `escrow_held`, `escrow_released`, `escrow_frozen`), all finite.
- Coverage identical to the world feed: ticks `1..meta.ticks` contiguous.

Output type: `IntegrityBackendTape` (`meta`, `frames: IntegrityFrame[]`).

## Section 3: Joining and Backend Loading (`src/app/source/backendTapes.ts`)

### 3.1 URL helpers

```ts
export function buildBackendWorldTapeUrl(policy: PolicyName): string {
  return `${runtimeConfig.tapesPath}/${policy}.json.gz`;
}
export function buildBackendIntegrityTapeUrl(policy: PolicyName): string {
  return `${runtimeConfig.tapesPath}/integrity-${policy}.json.gz`;
}
```

`runtimeConfig` keeps `tapesPath: '/tapes'` and adds `backendTapeSuffix: '.json.gz'` and `integrityTapePrefix: 'integrity-'` so both helpers are pure string assembly over config (F4-adjacent: tunable strings stay in config). Mock URL construction stays `buildMockTapeUrl(policy)` in `src/connect/runtime.ts` using the existing `mock-<policy>.json.gz` naming.

### 3.2 Fetch + decode of one feed

`fetchAndParseTape(url, fetchImpl, signal)` — shared by both feeds: `fetch` (non-OK response fails `FETCH_FAILED` with the URL, mirroring TapeSource's message format), read `arrayBuffer`, reuse `TapeSource`'s gzip/content-encoding handling by extracting the existing sniffing branch into `decodeTapeBytes(response, bytes)` exported from `validateTape.ts` (decompress via `decompressGzip` unless the transport already decoded it), `JSON.parse` (`PARSE_FAILED`). Returns `unknown`.

### 3.3 `joinBackendTapes(worldTape, integrityTape): Tape`

Preconditions: both feeds validated. Cross-feed checks first:

- `worldTape.meta.policy === integrityTape.meta.policy` and `meta.seed` equality — mismatch throws `INVALID_SHAPE` at `integrity.meta.policy` / `integrity.meta.seed`.
- `worldTape.meta.ticks === integrityTape.meta.ticks` — mismatch throws `INVALID_SHAPE` at `integrity.meta.ticks` (each feed already proved contiguous `1..ticks`, so equal counts imply identical tick sets; R2.6's shared-tick rule degenerates to full coverage, and any divergence is caught here or during per-feed coverage).

Per tick `t` from 1 to `ticks`, with `wf = worldTape.frames[t-1]` and `inf = integrityTape.frames[t-1]`:

1. Entities: start from `wf.entities`. Build `Map<string, IntegrityEntity>` from `inf.entities`. For each world entity `e`: if a matching integrity entity exists, set `trust` and `status` from integrity, except when `e.status === 'lost' || e.status === 'offline'`, where the world status (and world trust) are preserved — loss is a world simulation fact the integrity service cannot observe. Integrity entities with no world counterpart are ignored (the world roster is authoritative for existence; the integrity feed's entity set is a status overlay). Result order preserves world-frame order for stable rendering.
2. KPIs: spread `{...wf.kpis}` then overlay the six integrity fields from `inf.kpis`.
3. `kpis_solari`: from `wf.kpis_solari` unchanged.
4. `flagged_tx`, `ledger_head`, `chain`: from `inf` (overlay fields).
5. `alerts`: `[...inf.alerts, ...wf.alerts]`, deduplicated by `id` (integrity first so integrity wording wins on collision).
6. Everything else (`tick`, `sim_time` copied as the integer, `speed`, `policy`, `seed`, grids, `hotspots`, `shipments`, `kpis` world part, `active_events`, `worm_events`, `storms`, `thumpers`, `rescue`, `pareto`, `imputed_cells`, `sensor_sites`, `assumptions`, `model`, `preset`) copied from `wf` by explicit field listing (no spread of the raw record, so nothing unvalidated leaks through).
7. Frame appended to `frames`.

Tape meta: `{ seed, policy, ticks, tape_hash: worldTape.meta.tape_hash, service: 'world' }` plus `scenario`/`preset` passthrough from the world feed — note the joined tape declares `service: 'world'` deliberately: it is a world-service-shaped tape with overlays applied, and the version rule accepts it. `world`: `worldTape.world` passed through by reference, unchanged (R2.5).

Complexity is `O(ticks * entities)` with two map lookups per entity; 288 frames * 60 entities is trivial and runs once per tape load.

### 3.4 `createBackendTapeSource(policy, options)`

```ts
export interface BackendTapeSourceOptions {
  initialTick?: number;
  fetchImpl?: typeof fetch;
  baseTickIntervalMs?: number;
}

export function createBackendTapeSource(policy: PolicyName, options: BackendTapeSourceOptions = {}): TapeSource {
  const worldUrl = buildBackendWorldTapeUrl(policy);
  const integrityUrl = buildBackendIntegrityTapeUrl(policy);
  const resolveTape = async (ctx: { fetchImpl: typeof fetch; signal: AbortSignal }): Promise<Tape> => {
    const [worldRaw, integrityRaw] = await Promise.all([
      fetchAndParseTape(worldUrl, ctx.fetchImpl, ctx.signal),
      fetchAndParseTape(integrityUrl, ctx.fetchImpl, ctx.signal),
    ]);
    return joinBackendTapes(validateWorldTape(worldRaw, runtimeConfig.contractVersion),
                            validateIntegrityTape(integrityRaw, runtimeConfig.contractVersion));
  };
  return new TapeSource({ url: worldUrl, resolveTape, initialTick: options.initialTick, ... });
}
```

Parallel fetch of both feeds; validation order is world-then-integrity inside `joinBackendTapes`'s argument evaluation so the first reported defect is deterministic. The `url` option remains the world URL for error messages and logging.

## Section 4: `TapeSource` `resolveTape` Hook

`TapeSourceOptions` gains `resolveTape?: (context: { fetchImpl: typeof fetch; signal: AbortSignal }) => Promise<Tape>`. `connect()` changes only in its data-acquisition step:

```ts
let validated: Tape;
if (this.resolveTape) {
  try { validated = await this.resolveTape({ fetchImpl: this.fetchImpl, signal: this.abortController.signal }); }
  catch (err) { this.fail(toSourceError(err, 'INVALID_SHAPE')); throw err; }
} else {
  // existing fetch -> decodeTapeBytes -> JSON.parse -> validateTape chain, unchanged
}
```

Everything after acquisition — `tickToIndex` rebuild, `initialTick` nearest-tick resolve, status transitions, `emitCurrentFrame`, autoPlay, all `control()` cases, `getBounds/getMeta/getWorld/getFrames/getFrame` — is untouched, which is exactly what lets mock tapes, `?tape=` overrides, and the existing `stream-a2-tape-source` suite keep passing with only fixture updates (R3.1, R3.4).

## Section 5: Runtime and Store Wiring

### 5.1 `runtime.config.ts`

```ts
export const runtimeConfig = {
  tapesPath: '/tapes',
  backendTapeSuffix: '.json.gz',
  integrityTapePrefix: 'integrity-',
  snapshotRateHz: 8,
  gridSize: 64,
  contractVersion: '1.0.0',
  mockTickIntervalMs: 250,
  tickMinutes: 15,          // matches backend world.tick_minutes / one tick = 15 sim minutes
} as const;
```

`tickMinutes` lives here (config, not a magic number in the store), and the world validator additionally asserts the tape's `world.tick_minutes === runtimeConfig.tickMinutes` so a backend change to cadence fails loudly rather than silently mis-formatting the clock.

### 5.2 Store (`createSentinelStore.ts`)

- Add pure helper (exported for tests) next to the clock slice logic:

```ts
export function formatSimMinutes(minutes: number, tickMinutes: number = runtimeConfig.tickMinutes): string {
  const total = Math.max(0, Math.trunc(minutes));
  const days = Math.floor(total / 1440) + 1;
  const rem = total % 1440;
  const hh = String(Math.floor(rem / 60)).padStart(2, '0');
  const mm = String(rem % 60).padStart(2, '0');
  return `D${days} ${hh}:${mm}`;
}
```

- `flushClockFromCurrentFrame` sets `simTime: formatSimMinutes(frame.sim_time)` instead of copying `frame.sim_time` (R5.1). Day index derives from total minutes (288 ticks * 15 min = 4320 min = D4 exactly), matching the existing `D1 00:00` origin at minute 0.
- `defaultSourceFactory` switches from `new TapeSource({ url: \`${tapesPath}/${policy}.tape.gz\` })` (a URL that no longer resolves to anything real) to `createBackendTapeSource(policy, { initialTick: targetTick })`. The `sourceFactory` option and all clock/policy/seek logic stay unchanged.

### 5.3 Connect runtime (`src/connect/runtime.ts`)

- Keep `buildMockTapeUrl` exported verbatim (tests and generation scripts import it).
- Add `export function buildBackendTapeUrls(policy: PolicyName): { worldUrl: string; integrityUrl: string }` delegating to the two backend URL helpers, and use it as the default policy resolution: `options.getTapeUrl` remains as the mock/override injection point for tests, but the store's `sourceFactory` (5.2) is now the real default path; the runtime's own `makeTapeSource` remains solely for `loadTapeUrl` (`?tape=` single-URL override, mock tapes) so that behaviour is byte-for-byte preserved (R3.3, R3.4).
- `isActiveTapeMock` becomes a pure predicate over metadata: mock iff `meta.service === 'mock' || meta.label === 'MOCK' || meta.mock === true || frame?.preset?.name === 'MOCK'`; anything else — including the joined backend tapes whose meta declares `service: 'world'` — renders as measured data everywhere (R3.5, F11).

## Section 6: Consumer Updates

### 6.1 Core mappers (`src/connect/panels/core/mappers.ts`)

- Top bar: spice KPI value becomes `` `${frame.kpis.spice_delivered_t.toFixed(1)}${coreCopy.core.common.tonnesSuffix}` ``; flagged count becomes `frame.kpis.flagged` (integrity overlay) with `frame.flagged_tx.length` retained as the detail-list source; water-min and harvester counts unchanged (they already read entity fields present in the joined contract; outpost rows now derive tank/cap from the world block roster if per-entity `tank_l`/`cap_l` are absent — see 6.2).
- Water panel rows: forecasts read `entity.forecast?.p10 ?? 0.5` etc.; `shortage` stays `entity.shortage ?? false`; tank/capacities fall back to `entity.tank_l ?? entity.stock_kl` style only where the kind provides the field — outposts keep `tank_l`/`cap_l` because the mock builder and the joined contract retain them for outposts; depot/vendor stock panels (if any read them) move to `stock_kl`.
- Threat panel: storm ETA reads `event.end` (`Math.max(0, (ev.end - frame.tick) * runtimeConfig.tickMinutes)`), replacing `end_tick`; hotspot ETA keeps `eta_ticks * tickMinutes`; heading keeps `params.origin` when present.
- Timeline: `markerMeta[alert.id] = { tick, entityId: alert.entity_id }` where the meta type's `entityId` becomes `string | null`; the adapter (SentinelApp/marker click handler) null-guards before calling `focusEntity`.
- Integrity panel: blocks prefer `frame.chain` when non-empty — `blocks = frame.chain.slice(-10).map(b => ({ index: b.index, hash: b.hash }))` — falling back to the existing per-frame `ledger_head` history walk when `chain` is empty (mock parity guarantees non-empty, but the fallback keeps live/edge fixtures safe). `firstBadIndex` stays `ledger_head.first_bad`. Flagged transaction rows map the extended fields (`tx.tick`, `tx.amount_solari`, `tx.type`) and entity labels resolve through `frame.entities` by `tx.from_id ?? tx.to_id` instead of the hard-coded `'sensor-1'`/`'vendor-3'` strings. Trust leaderboard unchanged (kinds now include `broker` candidates naturally).
- Entity card: telemetry reads nested `forecast`/`reading`/`consistency` where shown; reason-code scanning keeps operating on joined `alerts`/`flagged_tx`.

### 6.2 Extra mappers (`src/connect/panels/extra/mappers.ts`)

- Impact panel: assumptions map from `finalFrame.assumptions` — `{ id: 'spice-price', value: assumptions.spice_price }`, `machine_value`, `c_fuel`, `recycling_index`, `shortage_penalty_per_hour` (gamma/thumper_cost map onto remaining copy-labelled rows by fixed table) — retaining the existing copy labels (F5, ui copy untouched). The fabricated counterfactual branch (`net * 0.68`, `* 4.2 + 48000`, etc.) is removed: metrics for the active policy read the tape's `kpis_solari`/`kpis` values, and non-active policies render from their own loaded tapes only if already resident in the runtime (the mapper takes `framesByPolicy` optionally); otherwise they render empty values labelled by their policy — never invented numbers (F7, F11, R5.5).
- Ledger editor: blocks prefer `frame.chain` — `blocks = chain.slice(-6).map(b => ({ index: b.index, hash: b.hash, prevHash: <previous chain entry hash or '0'.repeat(16)>, valid: b.ok && !(firstBad !== null && b.index >= firstBad), edited: editedBlocks[b.index] }))` — with the existing per-frame history walk as fallback when `chain` is empty. Owner/payload summaries keep copy strings.
- Replay panel: sensor lookup becomes `f.entities.find(e => e.id === sensorId) ?? f.entities.find(e => e.kind === 'sensor')` where `sensorId` is an optional new parameter threaded from selection state (nullable, kind fallback otherwise); harvester lookup already has the kind fallback and keeps it; `routeReplanned` may now additionally honor `entity.replanned_at === f.tick` when present, keeping the route-diff heuristic as fallback.

### 6.3 Scene adapters

- `mapWormRipplesToView`: when `frame.worm_events.length > 0`, emit one ripple per event cell (`id: \`worm-${tick}-${x}-${y}\``, `cell: [x, y]`, existing `maxRadius`); when empty, keep the current `active_events` `worm_surge` + `hotspots[0]` fallback (R5.4).
- `updateDisturbancesFromSnapshot` (worldAdapter): before the existing active-storm-event branch, iterate `snapshot.storms`: for each storm, `cellToWorld(s.cx, s.cy)` and `pushDisturbance(buffer, \`storm-${s.id}\`, wx, wz, stormRadius * (0.6 + 0.8 * clamp01(s.intensity)), clamp01(s.intensity) * stormStrength, 'storm')`, early-returning on buffer exhaustion exactly like the other sources; when `storms` is empty, the existing storm-grid peak-cell branch (from the decoded `storm_b64` cache) runs unchanged. Worm hotspot disturbances keep their hotspot-priority slot; the new storm cells slot into the same storm budget the old single front used, so disturbance counts and draw calls do not grow for the common one-storm case (R9.2).
- `mapEntitiesToView`, `mapRoutesToView`, `mapThumpersToView`, `decodeFrameGrids`, `decodeWorldTerrain`, `updateWorldEnvFromSnapshot` storm-event detection: unchanged field semantics; `EntityStatus`/`EntityKind` widenings are type-level only. SentinelSceneRoot's ref bridge needs no change (R5.6).

## Section 7: Mock Parity (`src/mock/seeded/buildMockTape.ts`, `scripts/fakeServer.ts`, `scripts/build-mock-tapes.ts`)

Decision (explicit): mock tapes remain single-file tapes consumed through `TapeSource`'s default fetch/decompress/validate path, but their frames are validated by the same `validateJoinedFrameAt` core the backend feeds use. `validateTape` therefore has exactly one frame validator; there is no mock-only validator and no backend-only validator (R6.3's "zero validation differences" is structural: one code path).

`buildMockTape` changes:

- Frames: `sim_time: tick * TICK_MINUTES` (integer), `kpis.spice_delivered_t` replacing `spice_delivered`, full world KPI name set (lost_worm/lost_storm/harvesters_saved/thumpers_deployed/spoofs_caught/replans_risk/worm_events/strandings/harvesters_active/min_water_days/sensors_quarantined/sensors_offline emitted from the existing scripted arcs), integrity KPI fields synthesised from the scripted fraud/tamper arcs (`flagged` = flagged_tx count, `blocked` = held count, `fraud_loss` from the fraud arc total, escrow fields from held/released/frozen counters), full solari name set (`water_purchase`, `rescue`, `recycling_index` added; `fraud_loss` removed from solari — it lives in `kpis`), nested `forecast` objects on outposts replacing flat `forecast_p10/50/90`, `broker` entity added to the roster and entity list (alias added to `MOCK_PRESET.aliases` so F5 label lookup stays total), `storms` array populated around the scripted storm window (centre, radius, intensity consistent with the existing seeded storm grid), `worm_events` cells emitted during the worm-surge window (the same cells the surge hotspot uses), `assumptions` and `model` objects emitted per frame, `chain` array of ~12 recent `{index, hash, ok}` blocks with `ok: false` exactly across the tamper window (`ledger_head.index - first_bad .. head`), `sensor_sites: [{ cell, gain }]` replacing pair arrays, thumper `saving` flags, rescue assignments carrying `tick`, alerts with nullable `entity_id`, `ActiveEvent` gaining `id`/`start`/`end`/`target`/`scripted` (replacing `start_tick`/`end_tick`), shipments gaining `carrier`/`phase`, hotspots gaining `r`/`label`.
- Meta: gains `service: 'mock'` alongside `label: 'MOCK'`, `mock: true`, and the existing `contract_version` — accepted by the version rule on both branches.
- World block keeps the existing seeded grids/roster/fields and adds `size`, `cell_km`, `tick_minutes` so the world-static validator passes identically.

`scripts/fakeServer.ts`: `makeMockTapeData` emits the same joined frame shape at fixture scale (a handful of frames), so LiveSource snapshot payloads and recorded mock tapes validate under the same core (R6.2). `scripts/build-mock-tapes.ts` keeps writing `public/tapes/mock-<policy>.json.gz` via `gzipSync`; only the emitted object changes. Seeded Mulberry32 flow and `computeTapeHash` stay — no `Math.random` anywhere (R6.4).

## Section 8: Test Design

Vitest stays the runner; no new dependencies. Node-side gzip reads use `node:zlib gunzipSync` on `fs.readFileSync` buffers of `public/tapes/*.json.gz` (already the pattern in `fe2-wiring`).

Per-suite edits:

| Suite | Changes |
| --- | --- |
| `src/tests/fe1a-decode-and-mock-tape.test.ts` | Fixtures/assertions move to joined field names (`sim_time` minutes, `spice_delivered_t`, nested `forecast`, `sensor_sites {cell,gain}`, solari/KPI key sets, `chain`, `storms`, `worm_events`, `assumptions`, `model`, broker kind); add assertions that the built mock tape passes `validateTape` end-to-end and that `formatSimMinutes` maps tick 1 -> `D1 00:15`, tick 96 -> `D2 00:00`. |
| `src/tests/stream-a2-tape-source.test.tsx` | Keep every playback case; swap fixtures to joined frames; add cases: `resolveTape`-provided Tape plays back identically to the same Tape fetched via URL (seek/step/speed equivalence), and resolution failure surfaces the typed `SourceError` with status `error`. |
| `src/tests/stream-a2-store.test.tsx` | Clock assertions switch to `formatSimMinutes(frame.sim_time)` outputs; default factory test asserts the store builds a backend source (fetch stub observing both `/tapes/<policy>.json.gz` URLs); `setPolicy` seek/speed-preservation cases unchanged. |
| `src/tests/stream-a2-live-source.test.ts` | Payload fixtures become joined frames; validation-parity case: server snapshot payloads pass the joined-frame core. |
| `src/tests/fe2-wiring.test.tsx` | Happy-path cases read the real vendored tapes from disk, resolving them through `createBackendTapeSource(policy, { fetchImpl: diskFetch })` where `diskFetch` maps tape URLs to `public/tapes` files (decompress via the existing transport-sniffing path). |
| `src/tests/world-adapter.test.ts` | Fixture `sim_time` becomes minutes (e.g. tick 180 -> 2700 -> `D2 21:00`), disturbances fixtures gain `storms` arrays; add worm-event ripple cases (non-empty `worm_events` -> cells; empty -> hotspot fallback). |
| `src/tests/extra-panels.test.tsx` | Mapper fixtures use `assumptions`/`chain`/`kpis_solari` backend names; assert impact assumptions come from `frame.assumptions`, ledger blocks from `frame.chain`, replay sensor lookup by kind. |

New suite `src/tests/backend-tapes.test.ts` (integration over the three real policies), using `gunzipSync`:

- URL helper outputs for all three policies (`/tapes/baseline.json.gz`, `/tapes/integrity-sentinel_full.json.gz`, ...).
- Per policy: `validateWorldTape` and `validateIntegrityTape` both succeed on the raw decoded feeds; `joinBackendTapes` returns a Tape with `meta.service === 'world'`, `meta.policy` as expected, `meta.ticks === 288`.
- Bounded-for-all assertions over every joined frame: ticks are exactly 1..288 contiguous; `flagged_tx`, `ledger_head`, `chain`, `kpis.fraud_loss`, `storms`, `worm_events`, `assumptions`, `model`, nested outpost `forecast` objects all present; `ledger_head.index === tick - 1`.
- Across frames: at least one `broker` entity occurs; where a world-frame entity status is `lost` or `offline`, the joined frame preserves it; where the integrity frame carries a different `trust`, the joined trust equals the integrity value.
- Rejection cases pinned as examples: present-but-mismatched `contract_version` (e.g. `'0.9.3'`) throws `VERSION_MISMATCH` naming tape and client major; absent `contract_version` with `meta.service` stripped or set to `'telemetry'` throws `VERSION_MISMATCH` with `tapeVersion 'missing'`; an integrity frame with `ledger_head.index = tick` throws `INVALID_SHAPE` at `frames[i].ledger_head.index`; a world frame missing `kpis.worm_events` throws at `frames[i].kpis.worm_events`.

Property-based tests (vitest, seeded generators — deterministic arrays built from the seeded RNG helper already used by fixtures, no `Math.random`) run >= 100 iterations each and tag `**Feature: backend-tapes-integration, Property N: <text>**`; they exercise the pure surfaces (`formatSimMinutes`, validators, joiner, mappers, adapters, URL helpers, mock parity) while disk/network-bound flows stay example/integration (see Correctness Properties).

## Section 9: Ops, Vendoring, and Documentation

- Vendoring: copy read-only from `..\_backend-ref` the six archives into `public/tapes/` as `baseline.json.gz`, `sentinel_no_trust.json.gz`, `sentinel_full.json.gz`, `integrity-baseline.json.gz`, `integrity-sentinel_no_trust.json.gz`, `integrity-sentinel_full.json.gz`; keep `mock-*.json.gz` in place (R4.1–R4.2). Record each archive's gzip byte size in `docs/INTEGRATION-NOTES.md` (R4.4).
- Budgets: `src/config/budgets.config.ts` unchanged (`tapeGzipMaxBytes` 10,000,000 covers every vendored archive); `scripts/check-budgets.ts` already enumerates `public/tapes`, so `npm run budgets` verifies R4.3 with no script change.
- `docs/CONTRACT.md`: rewritten with sections for the world feed (meta + static world block + frame keys with per-kind entity fields), the integrity feed (frame keys, status restriction, ledger invariant), the joined Snapshot field table marking overlay provenance, grid encodings (4096-byte base64 uint8, `risk_hi_b64` optional), and the revised Contract Version Rule with both acceptance branches and the error taxonomy (R8.1).
- `docs/BLOCKERS.md`: resolved-conflict entry recording that the backend omits `meta.contract_version`, that PLAN.md assumed its presence, and the adopted resolution (service-based v1 recognition) (R8.2).
- `docs/INTEGRATION-NOTES.md`: vendored tape sizes, dual-feed loading design (resolveTape hook, join algorithm), validation parity result, and integration outcome summary (R8.3).
- Copy files under `src/config/copy/` are not modified (R8.4).

Commit plan (Conventional Commits, one concern each): `feat(api): joined backend snapshot contract`, `feat(source): dual-feed validation and joining`, `feat(source): resolveTape hook on TapeSource`, `feat(store): backend default source and sim-minute clock`, `feat(connect): joined-contract mappers and scene adapters`, `feat(mock): joined-contract mock parity`, `test: real-tape integration suite and suite updates`, `chore(assets): vendor backend tapes`, `docs: two-feed contract and integration notes`.

## Error Handling

- Every failure path throws `TapeValidationError` (or maps to `SourceError` via `toSourceError`) with `code`, human message, and offending `path`; version failures additionally carry `tapeVersion`/`expectedMajor`. The store renders the existing error surface and emits no frame, so no panel ever sees a partial frame (R2.7).
- Fetch failures (`FETCH_FAILED` with URL and HTTP status), gzip failures (`DECOMPRESS_FAILED`), and JSON failures (`PARSE_FAILED`) reuse the existing TapeSource error branches; `resolveTape` failures propagate through the same `fail()` path, so backend dual-feed errors are indistinguishable in UX from single-tape errors.
- Cross-feed mismatches (policy/seed/ticks) and coverage gaps fail before any frame is emitted; the joiner never emits a partial tape.

## Risks and Alternatives

- Join at the source boundary vs. rewriting every consumer against raw feeds: chosen join-at-boundary because it yields one contract, one validation core, one playback engine, and provable mock parity; the alternative multiplies field-name knowledge across store, ten-plus mappers, and scene adapters and makes mock/real divergence permanent.
- Tape-local joined contract vs. server-joined single feed: rejected — it would require backend changes (out of scope) and lose the ability to validate each feed's invariants (e.g. `ledger_head.index === tick - 1`) independently.
- Dropping fabricated counterfactuals in the impact mapper: metrics for policies other than the loaded one render empty rather than invented numbers; this is required by F7/F11 and surfaced in the panel via existing data-source labelling.
- Mock path kept as a single-file tape (not a dual mock feed pair) so `?tape=` overrides, generation scripts, and LiveSource fixtures keep their shape; parity is guaranteed by the shared frame validator, not by duplicating the join.
- Widening `EntityStatus` with `offline` and `EntityKind` with `broker` touches enum sets in one module (`joinedFrame.ts`) plus consumers' union handling; status-gated rendering branches (`routes dimmed`, disturbance filters) already key off specific statuses and remain correct for the new values.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Validated feeds produce valid joined tapes

*For any* world feed and integrity feed that pass `validateWorldTape` and `validateIntegrityTape` (real vendored tapes and seeded generator-built feeds alike), `joinBackendTapes` returns a Tape whose every frame passes the shared joined-frame validator, whose frames cover ticks exactly 1..meta.ticks contiguously, and whose `world` block is the world feed's static block unchanged.

**Validates: Requirements 1.1, 1.4, 1.5, 1.6, 2.1, 2.2, 2.5, 2.6, 7.3**

### Property 2: Injected defects are rejected with the offending path

*For any* valid joined frame, world feed, or integrity feed, and *for any* single-field mutation drawn from a seeded defect generator (type swap, enum replacement, grid-length truncation, coordinate arity change, key deletion, ledger index off-by-one), validation throws a `TapeValidationError` whose `code` is `INVALID_SHAPE` (or `VERSION_MISMATCH` for version-field mutations) and whose `path` points at the mutated location; validation never returns a partially accepted tape.

**Validates: Requirements 1.2, 1.3, 2.1, 2.2, 2.7**

### Property 3: Contract version rule is exhaustive over version/service combinations

*For any* tape metadata with `contract_version` present and any semver value v and client version c, acceptance holds exactly when `major(v) === major(c)`; and *for any* tape metadata with `contract_version` absent, acceptance holds exactly when `meta.service` is `'world'`, `'integrity'`, or `'mock'` — otherwise the error code is `VERSION_MISMATCH`, `tapeVersion` is `'missing'` or the offending string, and `expectedMajor` is the client major.

**Validates: Requirements 2.3, 2.4, 7.2**

### Property 4: Entity merge precedence preserves world loss and applies integrity trust

*For any* joined tape frame, for each entity id present in the corresponding world frame: the joined `status` equals the integrity status whenever the world status is neither `lost` nor `offline`, equals the world status otherwise; the joined `trust` equals the integrity trust whenever an integrity entity with that id exists and the world status is neither `lost` nor `offline`, and equals the world trust otherwise; and the joined entity list contains exactly the world frame's entities in world order.

**Validates: Requirements 2.5, 7.3**

### Property 5: Integrity overlays and alert union are sourced from the integrity feed

*For any* joined tape frame, `flagged_tx`, `ledger_head`, and `chain` equal the integrity feed frame's values at that tick; `kpis` equals the world frame's KPI object with the six integrity fields overlaid from the integrity KPI object; the joined alerts are exactly the deduplicated union of integrity and world alerts at that tick with integrity entries first; `sim_time` equals the world frame's integer minute value; `kpis_solari` equals the world frame's solari object.

**Validates: Requirements 1.6, 2.5, 5.5**

### Property 6: Mock tapes and live payloads validate under the shared core

*For any* seeded policy and seed, the tape produced by `buildMockTape` passes `validateTape` (meta, world static, and every frame through the shared joined-frame validator), and every snapshot payload produced by the mock server data builder passes the same joined-frame validator; both carry `meta.service === 'mock'` alongside their existing mock markers.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4**

### Property 7: Sim-minute clock formatting is total and cadence-consistent

*For any* non-negative integer minute count m, `formatSimMinutes(m)` matches the pattern `D<d> HH:MM` with `d >= 1`, zero-padded two-digit hours and minutes, hour/minute decomposition consistent with `m mod 1440`, and `formatSimMinutes(m) === formatSimMinutes(m)` on repeated application; and *for any* tape frame whose `sim_time` derives from tick t under 15-minute cadence, applying `formatSimMinutes` to consecutive ticks advances the formatted clock by exactly 15 minutes across day boundaries.

**Validates: Requirements 5.1, 7.1**

### Property 8: Core mappers derive their outputs from the joined fields

*For any* validated joined frame: the top-bar spice value formats `kpis.spice_delivered_t`; every water-panel outpost row takes `forecast.p10/p50/p90` and `shortage` from the corresponding entity; the storm ETA derives from the matching active event's `end` field minus the frame tick; and every timeline marker's recorded entity id equals the joined alert's nullable `entity_id`, with marker handlers treating `null` as non-navigable.

**Validates: Requirements 5.2, 5.5**

### Property 9: Extra mappers source assumptions, chain, and kind-based lookups

*For any* validated joined frame: every impact assumption row's value equals the corresponding `frame.assumptions` field when the frame carries one (no invented numeric constants remain in the mapper), every emitted ledger block corresponds one-to-one with an entry of `frame.chain` when `chain` is non-empty (falling back to per-frame `ledger_head` history only when `chain` is empty), and the replay panel resolves a sensor/harvester row whenever the frame contains at least one entity of that kind, regardless of entity ids.

**Validates: Requirements 5.3, 5.5**

### Property 10: Scene adapters place effects from worm events and storm centres with preserved fallbacks

*For any* validated joined frame: when `worm_events` is non-empty, the emitted worm ripple cells equal the `worm_events` cells and only those; when it is empty, the emitted ripples equal the existing `active_events`/`hotspots[0]` fallback output (empty when no worm event is active); when `storms` is non-empty, every pushed storm disturbance's world position derives from a storm's `cx`/`cy` with strength scaled by its `intensity`; when `storms` is empty, the pushed storm disturbance equals the existing storm-grid peak-cell placement; and world storm-event detection from `active_events` is unchanged.

**Validates: Requirements 5.4, 5.6**

### Property 11: Mock-labelling is a total predicate over tape metadata

*For any* tape metadata and frame preset combination, `isActiveTapeMock()` returns true exactly when `meta.service === 'mock'`, or `meta.label === 'MOCK'`, or `meta.mock === true`, or the frame's `preset.name === 'MOCK'`; joined backend tapes (whose meta carries `service: 'world'` and no mock markers) always classify as measured data.

**Validates: Requirements 3.5, 5.5**

### Property 12: Backend URL helpers match the vendored naming scheme for every policy

*For any* policy name p in `POLICY_NAMES`, `buildBackendWorldTapeUrl(p)` equals `/tapes/<p>.json.gz` and `buildBackendIntegrityTapeUrl(p)` equals `/tapes/integrity-<p>.json.gz`, both assembled from `runtimeConfig.tapesPath`, the backend tape suffix, and the integrity tape prefix, with no other string sources.

**Validates: Requirements 3.2, 3.3, 4.1**

### Property 13: Playback behaviour is independent of the tape resolution path

*For any* resolved Tape T (joined backend tape or mock tape), a `TapeSource` constructed with a `resolveTape` hook yielding T and a `TapeSource` fetching T over its URL produce identical frame sequences for identical control command sequences (play/pause/step/step_back/seek/scrub/speed/reset), identical bounds/meta/world accessors, and identical status transitions — the hook changes only how bytes become a Tape.

**Validates: Requirements 3.1, 3.4**

### Property 14: Store clock reflects joined frames without fabricated state

*For any* sequence of ingested validated joined frames, the store's clock slice tick equals the current frame's tick, `simTime` equals `formatSimMinutes(frame.sim_time)`, and no clock update occurs for a frame whose tick and formatted time both match the previously flushed values.

**Validates: Requirements 5.1, 5.6**

### Testing strategy notes

- Property tests target the pure surfaces above with seeded generators (>= 100 iterations each) and carry the tag `**Feature: backend-tapes-integration, Property N: <text>**` referencing this section.
- Example/edge-case unit tests pin the rejection scenarios (version mismatch present/absent, ledger index off-by-one, missing KPI key) and cadence boundaries (minute 0, 1439/1440, tick 288).
- Integration tests cover the three real vendored policies end-to-end (disk gunzip, dual-feed validate, join assertions) and the wiring suite's real-tape happy path; smoke gates cover `npm run check`, `bench:calls`, `shots:world`, and `budgets` with reported counts and sizes.
