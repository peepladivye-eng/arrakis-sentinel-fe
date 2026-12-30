# Implementation Plan: backend-tapes-integration

## Overview

Replace the Arrakis Sentinel client's single-feed mock Snapshot contract with the
joined shape of the two real backend tape feeds (world + integrity). Work proceeds in
nine logical groups: (1) joined contract types, (2) shared frame validation core,
(3) tape-level validation and version rule, (4) dual-feed backend loader and joiner,
(5) TapeSource `resolveTape` hook, (6) runtime config and store wiring, (7) connect
consumer updates, (8) mock parity, and (9) tests and documentation. Every group
corresponds to a section of the design document; tasks within each group are ordered
so each step compiles and lints cleanly before the next begins.

## Tasks

- [ ] 1. Rewrite the joined Snapshot contract in `src/api/types.ts`
  - [ ] 1.1 Replace all existing types in `src/api/types.ts` with the full joined
    contract defined in Design Section 1
    - Export `PolicyName`, `POLICY_NAMES`, `EntityKind` (9 members including `broker`),
      `EntityStatus` (5 members including `offline`), `AlertSeverity`, `Forecast`,
      `EntityBase` (all per-kind optional fields as listed), `Hotspot`, `Shipment`,
      `Alert` (`entity_id: string | null`), `FlaggedTransaction`, `LedgerHead`, `Block`,
      `Kpis` (16 world fields + 6 integrity overlay fields), `KpisSolari` (11 fields),
      `ActiveEvent`, `WormEvent`, `StormCell`, `Thumper`, `RescueAssignment`,
      `RescueUnsaved`, `RescueState`, `ParetoPlan`, `SensorSite`, `Assumptions`,
      `ModelState`, `PresetInfo`, `Snapshot`, `TapeService`, `TapeMeta`, `Tape`
    - `sim_time` is `number` (integer minutes) on `Snapshot`
    - `risk_hi_b64` and `preset` stay optional; all other previously-optional
      terminal-scope array/object fields (`thumpers`, `rescue`, `pareto`, `kpis_solari`,
      `imputed_cells`, `sensor_sites`) become required
    - `Tape.world` typed as `Record<string, unknown>`
    - No `any`; strict mode must compile with `tsc --noEmit`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

  - [ ] 1.2 Write property test for the joined contract shape
    - **Property 1: Validated feeds produce valid joined tapes** — for any seeded
      world + integrity feed pair that passes validators, `joinBackendTapes` returns a
      Tape whose every frame passes `validateJoinedFrameAt`; tick coverage is exactly
      1..meta.ticks; `world` block equals the world feed's static block unchanged
    - **Property 7 (partial): sim-minute clock formatting is total** — for any
      non-negative integer minute count m, `formatSimMinutes(m)` matches
      `D<d> HH:MM`, `d >= 1`, zero-padded, `m mod 1440` decomposition consistent
    - Tag: `Feature: backend-tapes-integration, Property 1`, `Property 7`
    - **Validates: Requirements 1.1, 1.4, 1.5, 1.6, 2.1, 2.2, 2.5, 2.6, 7.3, 5.1**

- [ ] 2. Create the shared joined-frame validator `src/app/source/joinedFrame.ts`
  - [ ] 2.1 Create `src/app/source/joinedFrame.ts` with `validateJoinedFrameAt(raw, path)`
    - Pure structural validation of one joined Snapshot frame; no I/O
    - Validate required keys, `sim_time` integer >= 0, grid string lengths via the
      existing `assertValidGridBase64(..., runtimeConfig.gridSize)`, coordinate pairs
    - Check `EntityKind` / `EntityStatus` / `AlertSeverity` / policy enum membership;
      export `VALID_ENTITY_KINDS` (`ReadonlySet<EntityKind>`, 9 members) and
      `VALID_ENTITY_STATUSES` (`ReadonlySet<EntityStatus>`, 5 members)
    - Validate per-kind optional fields (see Design §2.2 per-kind table) including
      nullable `replanned_at`, `lost_cause`, `target`, `entity_id`
    - Validate exact world KPI key set (16 keys) and solari key set (11 keys)
    - Validate overlay shapes: `flagged_tx[]`, `ledger_head` (index integer, hash
      string, ok boolean, `first_bad` integer-or-null), `chain[]`
    - All raw values stay `unknown` until narrowed; no `any`
    - Throw `TapeValidationError` with offending `path` on any defect
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.7_

  - [ ] 2.2 Write property test for `validateJoinedFrameAt`
    - **Property 2: Injected defects are rejected with the offending path** — for any
      valid joined frame and any single-field mutation from a seeded defect generator
      (type swap, enum replacement, grid-length truncation, coordinate arity change,
      key deletion, ledger index off-by-one), validation throws `TapeValidationError`
      with `code === 'INVALID_SHAPE'` and `path` pointing at the mutated location;
      never returns a partially accepted tape
    - Tag: `Feature: backend-tapes-integration, Property 2`
    - **Validates: Requirements 1.2, 1.3, 2.1, 2.2, 2.7**

- [ ] 3. Update `src/app/source/validateTape.ts` with the revised version rule and
  world-static validation
  - [ ] 3.1 Extract `decodeTapeBytes(response, bytes)` from the existing
    gzip/content-encoding sniffing branch in `TapeSource.ts`/`validateTape.ts` and
    export it from `validateTape.ts`
    - `decodeTapeBytes` takes a fetch `Response` and `Uint8Array` bytes; returns
      decompressed `Uint8Array`; keeps the existing `decompressGzip` path
    - No change to external callers — existing tests must still pass
    - _Requirements: 3.1_

  - [ ] 3.2 Implement `checkContractVersion(meta, expectedVersion)` in `validateTape.ts`
    - If `meta.contract_version` present (non-empty string): parse with
      `parseSemver`; major mismatch against `runtimeConfig.contractVersion` throws
      `VERSION_MISMATCH` with `tapeVersion` set to the tape's string (or
      `'malformed'`), `expectedMajor` = client major, path `meta.contract_version`
    - If absent: require `meta.service` in `'world' | 'integrity' | 'mock'`; anything
      else throws `VERSION_MISMATCH` with `tapeVersion 'missing'`, path
      `meta.contract_version`
    - Export for reuse by `validateTape`, `validateWorldTape`, `validateIntegrityTape`
    - _Requirements: 2.3, 2.4_

  - [ ] 3.3 Rewrite `validateTape(raw, expectedVersion)` in `validateTape.ts` to use
    the new frame core
    - Meta validation and version rule via `checkContractVersion`
    - World-static validation: `size === runtimeConfig.gridSize`, `cell_km` finite
      positive, `tick_minutes === 15`, each of `elevation_b64 | dune_b64 | rock_b64 |
      spice_b64` base64 strings decoding to exactly `gridSize * gridSize` bytes,
      `roster` array with `{id, kind, name, cell}`, `fields` array, `preset` record
    - Tick coverage 1..`meta.ticks` contiguous; each frame validated via
      `validateJoinedFrameAt` from `joinedFrame.ts`
    - `validateSnapshotAt` moves into `joinedFrame.ts`; retain `isValidSnapshot` as
      thin try/catch wrapper for existing test compatibility
    - Existing `TapeValidationError`, `toSourceError`, `decompressGzip` exports stay
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [ ] 3.4 Write property test for the Contract Version Rule
    - **Property 3: Contract version rule is exhaustive over version/service
      combinations** — for any tape metadata with `contract_version` present and any
      semver value v and client version c, acceptance holds exactly when
      `major(v) === major(c)`; for absent `contract_version`, acceptance holds exactly
      when `meta.service` is `'world'`, `'integrity'`, or `'mock'`; otherwise
      `VERSION_MISMATCH` with correct `tapeVersion` and `expectedMajor`
    - Tag: `Feature: backend-tapes-integration, Property 3`
    - **Validates: Requirements 2.3, 2.4, 7.2**

- [ ] 4. Create `src/app/source/backendTapes.ts` — URL helpers, per-feed validators,
  joiner, and backend source factory
  - [ ] 4.1 Implement URL helpers in `src/app/source/backendTapes.ts`
    - `buildBackendWorldTapeUrl(policy)` returns
      `${runtimeConfig.tapesPath}/${policy}.json.gz`
    - `buildBackendIntegrityTapeUrl(policy)` returns
      `${runtimeConfig.tapesPath}/integrity-${policy}.json.gz`
    - Both assembled solely from `runtimeConfig` fields; no string literals beyond
      `/` and `-`
    - Export both functions
    - _Requirements: 3.2, 4.1_

  - [ ] 4.2 Write property test for URL helpers
    - **Property 12: Backend URL helpers match the vendored naming scheme for every
      policy** — for any p in `POLICY_NAMES`, `buildBackendWorldTapeUrl(p)` equals
      `/tapes/<p>.json.gz` and `buildBackendIntegrityTapeUrl(p)` equals
      `/tapes/integrity-<p>.json.gz`, both assembled from `runtimeConfig` fields only
    - Tag: `Feature: backend-tapes-integration, Property 12`
    - **Validates: Requirements 3.2, 3.3, 4.1**

  - [ ] 4.3 Implement `fetchAndParseTape(url, fetchImpl, signal)` in `backendTapes.ts`
    - Non-OK response throws `TapeValidationError` with code `FETCH_FAILED` and URL
    - Reads `arrayBuffer`, calls `decodeTapeBytes` (from `validateTape.ts`) for
      gzip/content-encoding handling, then `JSON.parse` (`PARSE_FAILED` on failure)
    - Returns `unknown`; no `any`
    - _Requirements: 2.1, 3.1_

  - [ ] 4.4 Implement `validateWorldTape(raw, expectedVersion)` in `backendTapes.ts`
    - Validates root record, `meta.service === 'world'`, calls `checkContractVersion`
    - Validates meta keys: `seed` integer, `policy` in `POLICY_NAMES`, `ticks`
      non-negative integer equal to `frames.length`, `tape_hash` non-empty string,
      optional `scenario`/`preset` strings
    - Validates world static block per Design §2.4 (size, cell_km, tick_minutes,
      four b64 grids at exact byte length, roster, fields, preset)
    - Validates every world frame with a world-frame checker: tick integer, `sim_time`
      integer minutes, `speed`/`seed` finite/integer, `policy` enum, `risk_b64` /
      `storm_b64` required grid strings, `risk_hi_b64` optional, all world-only fields
      (no overlay keys required); validates KPI key set against world-only 16 keys
    - Tick coverage exactly 1..`meta.ticks` contiguous (R2.6)
    - Returns typed `WorldBackendTape` (module-local interface)
    - All errors carry offending path
    - _Requirements: 2.1, 2.3, 2.4, 2.6, 2.7_

  - [ ] 4.5 Implement `validateIntegrityTape(raw, expectedVersion)` in `backendTapes.ts`
    - Validates `meta.service === 'integrity'`, `checkContractVersion`, meta keys
      (`seed`, `policy`, `ticks`, `tape_hash` optional but non-empty when present)
    - Per frame: `tick` integer; `entities[]` with `id`, finite `trust`, `status`
      restricted to `ok | degraded | quarantined` (world-owned `lost`/`offline` on
      integrity feed is shape error); `flagged_tx[]`, `alerts[]`, `ledger_head`,
      `chain[]` with strictly increasing indexes, `kpis` with exactly the six integrity
      keys — all finite; `ledger_head.index === tick - 1` enforced
    - Tick coverage 1..`meta.ticks` contiguous
    - Returns typed `IntegrityBackendTape` (module-local interface)
    - _Requirements: 2.2, 2.3, 2.4, 2.6, 2.7_

  - [ ] 4.6 Implement `joinBackendTapes(worldTape, integrityTape)` in `backendTapes.ts`
    - Cross-feed preconditions: policy equality, seed equality, ticks equality — all
      throw `INVALID_SHAPE` at the specific mismatched integrity meta path
    - Per tick: entity merge (integrity `trust`/`status` win except world `lost` /
      `offline`; integrity entities without world counterpart ignored; world order
      preserved), KPI overlay (spread world KPIs, overlay 6 integrity KPI fields),
      `kpis_solari` from world unchanged, overlay fields (`flagged_tx`, `ledger_head`,
      `chain`) from integrity, alert deduplication by `id` (integrity first), all
      remaining fields copied from world by explicit field listing (no raw spread)
    - Tape meta: `service: 'world'`, world `tape_hash`, world `scenario`/`preset`
    - `world`: world static block passed through by reference
    - Returns `Tape`; no `any`
    - _Requirements: 2.5, 2.6, 2.7_

  - [ ] 4.7 Write property tests for `joinBackendTapes`
    - **Property 4: Entity merge precedence preserves world loss and applies integrity
      trust** — for any joined tape frame, joined `status` equals integrity status when
      world status is not `lost`/`offline`, equals world status otherwise; joined
      `trust` follows the same rule; entity list contains exactly world frame's
      entities in world order
    - **Property 5: Integrity overlays and alert union are sourced from the integrity
      feed** — for any joined tape frame, `flagged_tx`, `ledger_head`, `chain` equal
      integrity frame values; `kpis` = world KPIs with six integrity fields overlaid;
      alerts = deduplicated union integrity-first; `sim_time` = world integer minutes;
      `kpis_solari` = world solari object
    - Tag: `Feature: backend-tapes-integration, Property 4`, `Property 5`
    - **Validates: Requirements 2.5, 7.3, 1.6, 5.5**

  - [ ] 4.8 Implement `createBackendTapeSource(policy, options)` in `backendTapes.ts`
    - Accepts `BackendTapeSourceOptions` (`initialTick?`, `fetchImpl?`,
      `baseTickIntervalMs?`)
    - Builds `resolveTape` async function: parallel fetch of world and integrity URLs
      via `fetchAndParseTape`, then `validateWorldTape` + `validateIntegrityTape` +
      `joinBackendTapes` returning a `Tape`; passes `signal` through
    - Constructs and returns `new TapeSource({ url: worldUrl, resolveTape, ... })`
    - Export `BackendTapeSourceOptions` interface and factory function
    - _Requirements: 3.1, 3.2_

- [ ] 5. Add the `resolveTape` hook to `TapeSource`
  - [ ] 5.1 Add `resolveTape` optional property to `TapeSourceOptions` in
    `src/app/source/TapeSource.ts` and `src/app/source/types.ts`
    - Signature: `resolveTape?: (ctx: { fetchImpl: typeof fetch; signal: AbortSignal }) => Promise<Tape>`
    - In `connect()`, when `resolveTape` is set, replace the existing
      fetch → `decodeTapeBytes` → `JSON.parse` → `validateTape` sequence with
      `await this.resolveTape(ctx)` wrapped in try/catch that calls `this.fail(toSourceError(err, 'INVALID_SHAPE'))`
    - Everything after acquisition (tick index rebuild, `initialTick`, status
      transitions, `emitCurrentFrame`, autoPlay, all `control()` cases, accessors) is
      unchanged
    - _Requirements: 3.1_

  - [ ] 5.2 Write property test for the `resolveTape` hook
    - **Property 13: Playback behaviour is independent of the tape resolution path** —
      for any resolved Tape T, a `TapeSource` constructed with a `resolveTape` hook
      yielding T and one fetching T over its URL produce identical frame sequences for
      identical control command sequences (play/pause/step/step_back/seek/scrub/speed/
      reset), identical bounds/meta/world accessors, and identical status transitions
    - Tag: `Feature: backend-tapes-integration, Property 13`
    - **Validates: Requirements 3.1, 3.4**

- [ ] 6. Update `runtime.config.ts` and store wiring
  - [ ] 6.1 Add `tickMinutes`, `backendTapeSuffix`, and `integrityTapePrefix` to
    `src/config/runtime.config.ts`
    - `tickMinutes: 15`, `backendTapeSuffix: '.json.gz'`,
      `integrityTapePrefix: 'integrity-'` added to `runtimeConfig` as `const` values
    - Existing fields (`tapesPath`, `snapshotRateHz`, `gridSize`, `contractVersion`,
      `mockTickIntervalMs`) stay unchanged
    - _Requirements: 5.1 (clock cadence), 3.2 (URL helpers)_

  - [ ] 6.2 Implement `formatSimMinutes(minutes, tickMinutes?)` in
    `src/app/store/createSentinelStore.ts`
    - Pure helper exported from the store module for use in tests
    - `total = Math.max(0, Math.trunc(minutes))`; `days = Math.floor(total / 1440) + 1`;
      `rem = total % 1440`; `hh` zero-padded; `mm` zero-padded
    - Returns `D${days} ${hh}:${mm}`
    - _Requirements: 5.1_

  - [ ] 6.3 Write property test for `formatSimMinutes`
    - **Property 7: Sim-minute clock formatting is total and cadence-consistent** —
      for any non-negative integer m: `formatSimMinutes(m)` matches `D<d> HH:MM` with
      `d >= 1`, zero-padded fields, `m mod 1440` decomposition consistent; for any
      tape frame whose `sim_time = tick * 15`, consecutive ticks advance the formatted
      clock by exactly 15 minutes across day boundaries; tick 1 → `D1 00:15`,
      tick 96 → `D2 00:00`
    - Tag: `Feature: backend-tapes-integration, Property 7`
    - **Validates: Requirements 5.1, 7.1**

  - [ ] 6.4 Update `flushClockFromCurrentFrame` in `createSentinelStore.ts` to call
    `formatSimMinutes(frame.sim_time)`
    - Replace the existing `simTime: frame.sim_time` (or equivalent string copy) with
      `simTime: formatSimMinutes(frame.sim_time)`
    - _Requirements: 5.1_

  - [ ] 6.5 Write property test for the store clock slice
    - **Property 14: Store clock reflects joined frames without fabricated state** —
      for any sequence of ingested validated joined frames, the store's clock tick
      equals `frame.tick`, `simTime` equals `formatSimMinutes(frame.sim_time)`, and no
      clock update occurs for a frame whose tick and formatted time both match the
      previously flushed values
    - Tag: `Feature: backend-tapes-integration, Property 14`
    - **Validates: Requirements 5.1, 5.6**

  - [ ] 6.6 Switch `defaultSourceFactory` in `createSentinelStore.ts` from mock-URL
    path to `createBackendTapeSource`
    - Import `createBackendTapeSource` from `src/app/source/backendTapes.ts`
    - Replace `new TapeSource({ url: \`${tapesPath}/...\` })` with
      `createBackendTapeSource(policy, { initialTick: targetTick })`
    - `sourceFactory` option, all clock/policy/seek logic, and existing tests remain
      unchanged
    - _Requirements: 3.3_

  - [ ] 6.7 Update `src/connect/runtime.ts` for backend URL default and mock-label rule
    - Keep `buildMockTapeUrl` exported verbatim
    - Add `buildBackendTapeUrls(policy)` delegating to the two backend URL helpers
    - Update `isActiveTapeMock` to: `meta.service === 'mock' || meta.label === 'MOCK' || meta.mock === true || frame?.preset?.name === 'MOCK'`; joined backend tapes (`service: 'world'`) always classify as measured data
    - `loadTapeUrl` / `?tape=` override path for single-URL mock tapes remains byte-
      for-byte unchanged (R3.4)
    - _Requirements: 3.3, 3.4, 3.5_

  - [ ] 6.8 Write property test for `isActiveTapeMock`
    - **Property 11: Mock-labelling is a total predicate over tape metadata** — for
      any tape metadata and frame preset combination, `isActiveTapeMock()` returns
      true exactly when `meta.service === 'mock'`, or `meta.label === 'MOCK'`, or
      `meta.mock === true`, or `frame.preset.name === 'MOCK'`; joined backend tapes
      (service `'world'`) always return false
    - Tag: `Feature: backend-tapes-integration, Property 11`
    - **Validates: Requirements 3.5, 5.5**

- [ ] 7. Update connect consumers — core mappers, extra mappers, and scene adapters
  - [ ] 7.1 Update `src/connect/panels/core/mappers.ts` for joined contract fields
    - Top bar: spice value reads `kpis.spice_delivered_t`; flagged count reads
      `kpis.flagged`; `flagged_tx` array used as detail-list source
    - Water panel rows: outpost forecasts read nested `entity.forecast?.p10/p50/p90`;
      `shortage` reads `entity.shortage ?? false`; depot/vendor stock reads
      `entity.stock_kl`
    - Threat panel: storm ETA reads `Math.max(0, (ev.end - frame.tick) * runtimeConfig.tickMinutes)` replacing `end_tick`
    - Timeline: `markerMeta[alert.id] = { tick, entityId: alert.entity_id }` with
      `entityId: string | null`; `focusEntity` call null-guarded
    - Integrity panel: blocks from `frame.chain.slice(-10)`; `firstBadIndex` from
      `ledger_head.first_bad`; flagged tx rows map `tx.tick`, `tx.amount_solari`,
      `tx.type`; entity labels resolve through `frame.entities` by
      `tx.from_id ?? tx.to_id`
    - _Requirements: 5.2_

  - [ ] 7.2 Write property test for core mappers
    - **Property 8: Core mappers derive their outputs from the joined fields** — for
      any validated joined frame, top-bar spice value formats `kpis.spice_delivered_t`;
      every water-panel outpost row takes `forecast.p10/p50/p90` and `shortage` from
      the entity; storm ETA derives from `event.end - frame.tick`; every timeline
      marker entity id equals the joined alert's nullable `entity_id` with `null`
      treated as non-navigable
    - Tag: `Feature: backend-tapes-integration, Property 8`
    - **Validates: Requirements 5.2, 5.5**

  - [ ] 7.3 Update `src/connect/panels/extra/mappers.ts` for joined contract fields
    - Impact panel: assumptions map from `frame.assumptions`
      (`spice_price`, `machine_value`, `c_fuel`, `recycling_index`,
      `shortage_penalty_per_hour`); fabricated counterfactual numeric constants
      (`* 0.68`, `* 4.2 + 48000`, etc.) removed; non-active policies render empty
      values (no invented numbers, F7/F11)
    - Ledger editor: blocks from `frame.chain.slice(-6)` mapped to
      `{ index, hash, prevHash, valid, edited }`; fallback to per-frame `ledger_head`
      history walk when `chain` is empty
    - Replay panel: sensor lookup `entities.find(e => e.id === sensorId) ?? entities.find(e => e.kind === 'sensor')`; harvester kind fallback kept; `replanned_at` check honoured
    - _Requirements: 5.3_

  - [ ] 7.4 Write property test for extra mappers
    - **Property 9: Extra mappers source assumptions, chain, and kind-based lookups**
      — for any validated joined frame, every impact assumption row's value equals the
      corresponding `frame.assumptions` field (no invented constants remain); every
      emitted ledger block corresponds one-to-one with `frame.chain` entry when
      `chain` is non-empty; replay panel resolves a sensor/harvester row whenever the
      frame contains at least one entity of that kind, regardless of entity ids
    - Tag: `Feature: backend-tapes-integration, Property 9`
    - **Validates: Requirements 5.3, 5.5**

  - [ ] 7.5 Update `src/connect/scene/adapters.ts` — worm-ripple placement
    - `mapWormRipplesToView`: when `frame.worm_events.length > 0`, emit one ripple per
      event cell (`id: \`worm-${tick}-${x}-${y}\``, `cell: [x, y]`, existing
      `maxRadius`); when empty, keep existing `active_events` worm-surge + `hotspots[0]`
      fallback
    - _Requirements: 5.4, 5.6_

  - [ ] 7.6 Update `src/connect/scene/worldAdapter.ts` — storm-disturbance placement
    - In `updateDisturbancesFromSnapshot`, before the existing active-storm-event
      branch, iterate `snapshot.storms`: for each storm, `cellToWorld(s.cx, s.cy)` and
      `pushDisturbance(buffer, \`storm-${s.id}\`, wx, wz, stormRadius * (0.6 + 0.8 * clamp01(s.intensity)), clamp01(s.intensity) * stormStrength, 'storm')`; early-return on buffer exhaustion
    - When `storms` is empty, existing storm-grid peak-cell branch runs unchanged
    - Draw-call budget unchanged for the common one-storm case
    - _Requirements: 5.4, 5.6_

  - [ ] 7.7 Write property test for scene adapters
    - **Property 10: Scene adapters place effects from worm events and storm centres
      with preserved fallbacks** — for any validated joined frame: when `worm_events`
      non-empty, emitted ripple cells equal `worm_events` cells exactly; when empty,
      emitted ripples equal existing `active_events`/`hotspots[0]` fallback; when
      `storms` non-empty, every pushed storm disturbance position derives from storm
      `cx`/`cy` with strength scaled by `intensity`; when empty, pushed disturbance
      equals existing storm-grid peak-cell placement; world storm-event detection from
      `active_events` unchanged
    - Tag: `Feature: backend-tapes-integration, Property 10`
    - **Validates: Requirements 5.4, 5.6**

- [ ] 8. Update mock generation for joined-contract parity
  - [ ] 8.1 Update `src/mock/seeded/buildMockTape.ts` frame emission to the joined
    contract
    - `sim_time: tick * TICK_MINUTES` (integer minutes)
    - `kpis`: world key set with backend names (`spice_delivered_t`, `lost_worm`,
      `lost_storm`, `harvesters_saved`, `thumpers_deployed`, `spoofs_caught`,
      `replans_risk`, `worm_events`, `strandings`, `harvesters_active`,
      `min_water_days`, `sensors_quarantined`, `sensors_offline`) + 6 integrity overlay
      fields synthesised from scripted fraud/tamper arcs
    - `kpis_solari`: backend names (`water_purchase`, `rescue`, `recycling_index`
      added; `fraud_loss` removed from solari)
    - Outpost entities: nested `forecast: {p10, p50, p90}` replacing flat
      `forecast_p10/50/90`
    - Add `broker` entity to roster and entity list; add alias to `MOCK_PRESET.aliases`
    - `storms` array populated around scripted storm window
    - `worm_events` cells emitted during worm-surge window
    - `assumptions` and `model` objects emitted per frame
    - `chain` array of ~12 recent blocks; `ok: false` across tamper window
    - `sensor_sites: [{cell, gain}]` replacing pair arrays
    - Thumper `saving` flags; rescue assignments with `tick`
    - Alert `entity_id` nullable
    - `ActiveEvent` with `id`/`start`/`end`/`target`/`scripted`
    - Shipments with `carrier`/`phase`
    - Hotspots with `r`/`label`
    - Tape meta: `service: 'mock'`, `label: 'MOCK'`, `mock: true`, existing
      `contract_version` retained
    - World block: add `size`, `cell_km`, `tick_minutes` to pass world-static
      validator
    - No `Math.random`; seeded Mulberry32 flow preserved
    - _Requirements: 6.1, 6.4_

  - [ ] 8.2 Update `scripts/fakeServer.ts` `makeMockTapeData` to emit joined frame
    shape
    - Same joined frame contract as `buildMockTape` at fixture scale (a handful of
      frames)
    - `meta.service: 'mock'` present
    - _Requirements: 6.2_

  - [ ] 8.3 Verify `scripts/build-mock-tapes.ts` produces valid archives
    - Script writes `public/tapes/mock-<policy>.json.gz` via `gzipSync`; only the
      emitted object changes; `computeTapeHash` unchanged; no `Math.random`
    - After running the script, every generated mock tape must pass `validateTape`
      end-to-end (call `validateTape` in the script's own output validation step or
      add it to `fe1a-decode-and-mock-tape.test.ts`)
    - _Requirements: 6.3, 6.4_

  - [ ] 8.4 Write property test for mock tape and live-payload parity
    - **Property 6: Mock tapes and live payloads validate under the shared core** —
      for any seeded policy and seed, the tape produced by `buildMockTape` passes
      `validateTape` (meta, world static, every frame via shared joined-frame
      validator); every snapshot payload produced by the mock server data builder
      passes the same joined-frame validator; both carry `meta.service === 'mock'`
    - Tag: `Feature: backend-tapes-integration, Property 6`
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4**

- [ ] 9. Vendor backend tapes, update all test suites, add integration suite, and
  rewrite documentation
  - [ ] 9.1 Copy the six backend tape archives into `public/tapes/`
    - `public/tapes/baseline.json.gz`
    - `public/tapes/sentinel_no_trust.json.gz`
    - `public/tapes/sentinel_full.json.gz`
    - `public/tapes/integrity-baseline.json.gz`
    - `public/tapes/integrity-sentinel_no_trust.json.gz`
    - `public/tapes/integrity-sentinel_full.json.gz`
    - Source: `..\_backend-ref` (read-only); keep existing `mock-*.json.gz` in place
    - _Requirements: 4.1, 4.2_

  - [ ] 9.2 Update `src/tests/fe1a-decode-and-mock-tape.test.ts`
    - Move all fixtures/assertions to joined field names: `sim_time` integer minutes,
      `spice_delivered_t`, nested `forecast`, `sensor_sites {cell,gain}`, solari and
      KPI key sets, `chain`, `storms`, `worm_events`, `assumptions`, `model`, broker
      kind
    - Add assertion that the built mock tape passes `validateTape` end-to-end
    - Add assertions: `formatSimMinutes(15)` → `D1 00:15`,
      `formatSimMinutes(1440)` → `D2 00:00`
    - _Requirements: 7.1_

  - [ ] 9.3 Update `src/tests/stream-a2-tape-source.test.tsx`
    - Swap fixtures to joined frames
    - Add case: `resolveTape`-provided Tape plays back identically to the same Tape
      fetched via URL (seek/step/speed equivalence)
    - Add case: resolution failure surfaces typed `SourceError` with status `error`
    - Keep all existing playback cases
    - _Requirements: 7.1_

  - [ ] 9.4 Update `src/tests/stream-a2-store.test.tsx`
    - Clock assertions switch to `formatSimMinutes(frame.sim_time)` outputs
    - Default factory test asserts the store builds a backend source (fetch stub
      observing both `/tapes/<policy>.json.gz` URLs)
    - `setPolicy` seek/speed-preservation cases unchanged
    - _Requirements: 7.1_

  - [ ] 9.5 Update `src/tests/stream-a2-live-source.test.ts`
    - Payload fixtures become joined frames
    - Add validation-parity case: server snapshot payloads pass the joined-frame core
    - _Requirements: 7.1_

  - [ ] 9.6 Update `src/tests/fe2-wiring.test.tsx`
    - Happy-path cases read the real vendored tapes from disk using `gunzipSync` +
      `diskFetch` mapping tape URLs to `public/tapes/` files
    - Resolve through `createBackendTapeSource(policy, { fetchImpl: diskFetch })`
    - _Requirements: 7.1_

  - [ ] 9.7 Update `src/tests/world-adapter.test.ts`
    - Fixture `sim_time` becomes integer minutes (tick 180 → 2700 → `D2 21:00`)
    - Disturbance fixtures gain `storms` arrays
    - Add worm-event ripple cases: non-empty `worm_events` → cells; empty →
      hotspot fallback
    - _Requirements: 7.1_

  - [ ] 9.8 Update `src/tests/extra-panels.test.tsx`
    - Mapper fixtures use `assumptions`/`chain`/`kpis_solari` backend names
    - Assert impact assumptions come from `frame.assumptions`, ledger blocks from
      `frame.chain`, replay sensor lookup by kind
    - _Requirements: 7.1_

  - [ ] 9.9 Add version-mismatch and rejection test coverage
    - Retain (or add) rejection cases: present-but-mismatched `contract_version` (e.g.
      `'0.9.3'`) throws `VERSION_MISMATCH` naming tape and client major; absent
      `contract_version` with `meta.service` stripped or set to `'telemetry'` throws
      `VERSION_MISMATCH` with `tapeVersion 'missing'`; integrity frame with
      `ledger_head.index = tick` throws `INVALID_SHAPE` at
      `frames[i].ledger_head.index`; world frame missing `kpis.worm_events` throws at
      `frames[i].kpis.worm_events`
    - These cases may live in the new `backend-tapes.test.ts` or the existing
      `stream-a2-tape-source` suite — place them where they are most coherent
    - _Requirements: 7.2_

  - [ ] 9.10 Create `src/tests/backend-tapes.test.ts` — real-tape integration suite
    - For all three real policies, `gunzipSync` world and integrity feeds from disk
    - `validateWorldTape` and `validateIntegrityTape` both succeed
    - `joinBackendTapes` returns `Tape` with `meta.service === 'world'`,
      `meta.policy` as expected, `meta.ticks === 288`
    - Bounded-for-all over every joined frame: ticks exactly 1..288 contiguous;
      `flagged_tx`, `ledger_head`, `chain`, `kpis.fraud_loss`, `storms`, `worm_events`,
      `assumptions`, `model`, outpost `forecast` objects all present;
      `ledger_head.index === tick - 1`
    - Across frames: at least one `broker` entity; world `lost`/`offline` statuses
      preserved; integrity `trust` values applied where world status is not
      `lost`/`offline`
    - Version-mismatch and shape-error rejection examples (see 9.9)
    - Report `meta.ticks` per policy in a `console.log` for the final check output
    - _Requirements: 7.3, 7.4_

  - [ ] 9.11 Record vendored tape gzip byte sizes in `docs/INTEGRATION-NOTES.md`
    - Create or update `docs/INTEGRATION-NOTES.md` with one row per archive showing
      filename and gzip byte size
    - Confirm each archive is at or under `tapeGzipMaxBytes` from
      `src/config/budgets.config.ts`
    - _Requirements: 4.3, 4.4_

  - [ ] 9.12 Rewrite `docs/CONTRACT.md`
    - Sections: world feed (meta + static world block + frame keys with per-kind entity
      fields), integrity feed (frame keys, status restriction to `ok|degraded|quarantined`,
      `ledger_head.index === tick - 1` invariant), joined Snapshot field table with
      overlay provenance column, grid encodings (4096-byte base64 uint8,
      `risk_hi_b64` optional), revised Contract Version Rule with both acceptance
      branches and the full error taxonomy
    - _Requirements: 8.1_

  - [ ] 9.13 Add resolved-conflict entry to `docs/BLOCKERS.md`
    - Record that the backend omits `meta.contract_version`, that PLAN.md assumed its
      presence, and the adopted resolution (service-based v1 recognition via
      `meta.service`)
    - _Requirements: 8.2_

  - [ ] 9.14 Document dual-feed design and integration outcome in
    `docs/INTEGRATION-NOTES.md`
    - Sections: dual-feed loading design (`resolveTape` hook, join algorithm, entity
      merge rules), validation parity result (shared `validateJoinedFrameAt` core),
      integration outcome summary (all three policies validated, tick counts, any
      notes)
    - Append to the file started in task 9.11
    - _Requirements: 8.3_

- [ ] 10. Final checkpoint — verify all gates pass
  - Run `npm run check` (`tsc --noEmit` + `eslint .` + `vitest run`); zero lint
    warnings; record passing test count.
  - Run `npm run bench:calls`; stay at or under 150 draw calls.
  - Run `npm run shots:world`; zero console errors, zero shader errors.
  - Run `npm run budgets`; every vendored tape within `tapeGzipMaxBytes`.
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

## Notes

- Tasks within each group are ordered so each step compiles and lints before the next.
  Complete `npm run check` after every task before committing (AGENTS.md F10).
- Property test tasks (sub-tasks ending with a **Property N** annotation) must use
  seeded generators only — no `Math.random` (AGENTS.md, R6.4). Run >= 100 iterations
  each.
- All tasks reference Design Sections 1–9 for exact field names, enum sets, and
  algorithmic details; the design is authoritative when task wording is ambiguous.
- Commit one concern per commit in Conventional Commits style (AGENTS.md F14).
- Copy files under `src/config/copy/` are never modified (R8.4).
- ui-lane files are never modified (AGENTS.md S1).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["1.2", "2.2", "3.2"] },
    { "id": 3, "tasks": ["3.3", "4.1"] },
    { "id": 4, "tasks": ["3.4", "4.2", "4.3", "4.4", "4.5", "6.1"] },
    { "id": 5, "tasks": ["4.6", "5.1"] },
    { "id": 6, "tasks": ["4.7", "4.8", "5.2"] },
    { "id": 7, "tasks": ["6.2", "6.6"] },
    { "id": 8, "tasks": ["6.3", "6.4", "6.7", "7.1", "7.3", "7.5", "7.6"] },
    { "id": 9, "tasks": ["6.5", "6.8", "7.2", "7.4", "7.7", "8.1"] },
    { "id": 10, "tasks": ["8.2", "8.3"] },
    { "id": 11, "tasks": ["8.4", "9.1"] },
    { "id": 12, "tasks": ["9.2", "9.3", "9.4", "9.5", "9.6", "9.7", "9.8", "9.9", "9.11", "9.12", "9.13"] },
    { "id": 13, "tasks": ["9.10", "9.14"] }
  ]
}
```
