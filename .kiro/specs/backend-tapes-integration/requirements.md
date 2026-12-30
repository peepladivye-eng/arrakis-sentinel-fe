# Requirements Document

## Introduction

The Arrakis Sentinel frontend currently replays seeded mock tapes that follow an old, single-feed Snapshot contract. The real backend produces two gzipped JSON tape feeds per policy — a world feed (`{meta, world, frames}`) and an integrity feed (`{meta, frames}`) — whose shapes differ from the client contract in field names, enums, nested structures, and metadata keys. This feature replaces the client's data boundary so the twin runs on the real backend tapes: the internal Snapshot contract is rewritten to the joined backend shape, dual-feed loading and validation is introduced at the source boundary, the real tapes are vendored into `public/tapes/`, every consumer (store clock, panel mappers, scene adapters) is updated to the new field names, mock generation is brought to parity so mocks and real tapes validate identically, tests are updated and extended with a real-tape integration suite, and the documentation contract is rewritten. Project rules (AGENTS.md F1–F15, S1–S5) and the app-lane ownership boundaries apply throughout.

## Glossary

- **Client**: the Arrakis Sentinel frontend application running in the browser, excluding backend services.
- **World Feed**: the backend world-service tape, a gzipped JSON object `{meta, world, frames}` where `meta.service === 'world'`, containing static world layers (grids, roster, fields, preset) and per-tick world frames.
- **Integrity Feed**: the backend integrity-service tape, a gzipped JSON object `{meta, frames}` where `meta.service === 'integrity'`, containing per-tick trust, transaction, alert, ledger, and integrity KPI frames.
- **Backend Tape**: one of the six real `.json.gz` tape archives produced by the reference backend: world and integrity feeds for each of the policies `baseline`, `sentinel_no_trust`, `sentinel_full`.
- **Joined Snapshot**: the single internal frame object produced by joining one world frame and one integrity frame at the same tick, defined in `src/api/types.ts`.
- **Internal Tape**: the replayable object consumed by `TapeSource` and the store, consisting of joined frames plus the world static block and tape metadata.
- **TapeSource**: the playback component under `src/app/source` that fetches, decompresses, validates, and replays frames with play/pause/step/seek/speed control.
- **resolveTape Hook**: an optional injectable function on `TapeSource` that turns a tape URL into a validated internal Tape, allowing the default single-feed path and the dual-feed backend path to share playback logic.
- **Mock Tape**: a seeded, generated tape produced by `src/mock/seeded/buildMockTape.ts` and `scripts/fakeServer.ts`, written under `public/tapes/mock-*.json.gz`.
- **Integrity Overlay**: the joined-Snapshot fields sourced from the integrity feed: `flagged_tx`, `ledger_head`, `chain`, entity `trust`/`status`, integrity alerts, and the integrity KPI fields (`fraud_loss`, `flagged`, `blocked`, `escrow_held`, `escrow_released`, `escrow_frozen`).
- **Contract Version Rule**: the compatibility rule for tape metadata — when `meta.contract_version` is present its major version shall match `runtimeConfig.contractVersion`; when absent, the feed shall be recognized as a validated backend v1 schema via `meta.service`.
- **Panel Mapper**: a function under `src/connect/panels` that maps a joined Snapshot into typed presentational panel props.
- **Scene Adapter**: a module under `src/connect/scene` that derives scene-layer inputs (for example worm ripples, storm disturbances) from a joined Snapshot.
- **Sim Minutes**: the integer minute count carried in a backend frame's `sim_time` field; one tick equals 15 sim minutes.
- **Budgets**: the size and performance thresholds enforced by `scripts/check-budgets.ts` from `src/config/budgets.config.ts`.

## Requirements

### Requirement 1: Joined Snapshot Contract

**User Story:** As a frontend developer, I want one internal Snapshot type in `src/api/types.ts` that matches the real backend feeds with integrity overlays merged in, so that every consumer reads a single verified shape instead of the old mock contract.

#### Acceptance Criteria

1. THE Client SHALL define the joined Snapshot contract in `src/api/types.ts` covering, for every frame: `tick`, `sim_time` (integer minutes), `speed`, `policy`, `seed`, `risk_b64`, `risk_hi_b64`, `storm_b64`, `entities`, `hotspots`, `shipments`, `alerts`, `kpis`, `kpis_solari`, `active_events`, `worm_events`, `storms`, `thumpers`, `rescue`, `pareto`, `imputed_cells`, `sensor_sites`, `assumptions`, `model`, `flagged_tx`, `ledger_head`, and `chain`.
2. THE Client SHALL define `EntityKind` as the union `outpost | refinery | depot | vendor | broker | harvester | carrier | sensor | rescuer` and `EntityStatus` as the union `ok | degraded | quarantined | lost | offline`.
3. THE Client SHALL type entity per-kind optional fields as: `stock_kl` (depot, vendor), nested `forecast: {p10, p50, p90}` plus `shortage` (outpost), `task`, `route`, `cargo_t`, `fuel`, `field`, `dest`, `replanned_at`, `lost_cause` (harvester), `load_kl` (carrier), `target` (rescuer), and `reading`, `consistency`, `z`, `flagged` (sensor).
4. THE Client SHALL type `Hotspot` with `cell`, `p`, `r`, `eta_ticks`, `drivers`, `label`; `Shipment` with `from`, `to`, `kl`, `carrier`, `phase`, `route`; `Alert` with `entity_id: string | null`; `ActiveEvent` with `id`, `type`, `params`, `start`, `end`, `target`, `scripted`.
5. THE Client SHALL type `FlaggedTransaction` with `id`, `tick`, `type`, `from_id`, `to_id`, `amount_solari`, `score`, `reasons`, `held`; `SensorSite` with `cell` and `gain`; `Thumper` with `ticks_left` and `saving`; rescue assignments with `tick`; `StormCell` with `id`, `cx`, `cy`, `radius`, `intensity`; `Block` with `index`, `hash`, `ok`.
6. THE Client SHALL type joined `kpis` as the union of the backend world KPI names (`spice_delivered_t`, `harvesters_lost`, `lost_worm`, `lost_storm`, `water_shortage_hours`, `harvesters_saved`, `thumpers_deployed`, `spoofs_caught`, `replans_risk`, `worm_events`, `strandings`, `harvesters_active`, `min_water_days`, `mission_health`, `sensors_quarantined`, `sensors_offline`) plus the integrity overlay fields (`fraud_loss`, `flagged`, `blocked`, `escrow_held`, `escrow_released`, `escrow_frozen`), and `kpis_solari` as the backend names (`revenue`, `fuel`, `replacement`, `thumpers`, `water_purchase`, `shortage_penalty`, `rescue`, `net_profit`, `harvesters_saved`, `water_per_kg`, `recycling_index`).
7. THE Client SHALL keep the Snapshot type importable only from `src/api/types.ts`, with no consumer declaring a duplicate frame type (AGENTS.md F8).
8. WHEN the joined Snapshot contract is compiled, THE Client SHALL pass `tsc --noEmit` under TypeScript strict mode with no `any`.

### Requirement 2: Dual-Feed Validation and Joining

**User Story:** As a frontend developer, I want path-precise validators for the world feed and the integrity feed plus a tick-joining overlay step at the source boundary, so that malformed backend data is rejected loudly and the two feeds become one internal Tape.

#### Acceptance Criteria

1. THE Client SHALL provide, under `src/app/source`, a world-feed validator that checks `meta.service === 'world'`, meta keys (`seed`, `policy`, `ticks`, `tape_hash`, `scenario`, `preset`), the static world block (4096-byte base64 uint8 grids for `elevation_b64`, `dune_b64`, `rock_b64`, `spice_b64`; `size`; `cell_km`; `tick_minutes`; roster; fields; preset), and every world frame's required keys, grid string lengths, coordinate pairs, and enum values (`EntityKind`, `EntityStatus`, `AlertSeverity`, policy names).
2. THE Client SHALL provide an integrity-feed validator that checks `meta.service === 'integrity'` and every integrity frame's `entities` (with statuses restricted to `ok | degraded | quarantined`), `flagged_tx`, `alerts`, `ledger_head`, `chain`, and `kpis` shapes, rejecting any frame whose `ledger_head.index` deviates from `tick - 1`.
3. WHERE a tape declares `meta.contract_version`, THE Client SHALL enforce a major-version match against `runtimeConfig.contractVersion` and surface a visible `VERSION_MISMATCH` error naming the tape version and the expected client major version.
4. WHERE a tape omits `meta.contract_version`, THE Client SHALL require `meta.service` to be `'world'` or `'integrity'` and treat the validated backend v1 schema as compatible, and otherwise surface a visible `VERSION_MISMATCH` error; THE Client SHALL perform no silent coercion or partial rendering of an incompatible tape.
5. WHEN a world feed and an integrity feed for the same policy are both validated, THE Client SHALL join them per tick into an internal Tape whose frames: merge entities by `id` so integrity `trust` and `status` win except where the world status is `lost` or `offline`; apply the integrity overlays (`flagged_tx`, `ledger_head`, `chain`, integrity KPI fields); combine alerts from both feeds; preserve `sim_time` as integer minutes; and pass the world static block through unchanged.
6. WHEN the world feed and integrity feed cover different tick sets, THE Client SHALL emit frames only for ticks present in both feeds and SHALL fail validation with a path-precise error if either feed's tick coverage is not 1..`ticks` with no gaps.
7. IF any validator or the joiner encounters an out-of-shape value, THEN THE Client SHALL raise a typed validation error carrying an error code, a message, and the offending path, and SHALL render a visible error instead of a partial frame.

### Requirement 3: Dual-Feed Loading in TapeSource and Runtime Wiring

**User Story:** As an operator of the twin, I want the app to load both backend feeds per policy through the same playback engine, so that real tapes replay with full seek/step/speed control while mock tapes and existing tests keep working.

#### Acceptance Criteria

1. THE Client SHALL extend `TapeSource` with an optional `resolveTape` hook that defaults to the existing fetch, gzip-decompress (reusing `decompressGzip`), and validate path, so that all playback, seek, scrub, step, speed, and status logic is shared between single-feed and dual-feed resolution.
2. THE Client SHALL provide a backend source factory under `src/app/source` that resolves both `/tapes/<policy>.json.gz` (world feed) and `/tapes/integrity-<policy>.json.gz` (integrity feed), validates both feeds, and returns the joined internal Tape.
3. WHEN the connect runtime boots, THE Client SHALL default policy tape resolution to the dual backend feeds through the store's source factory, replacing the `/tapes/mock-<policy>.json.gz` default.
4. THE Client SHALL keep mock tape URLs reachable through the existing `?tape=` override mechanism, test harnesses, and generation scripts, so mock tapes continue to load through `TapeSource`.
5. THE Client SHALL keep `isActiveTapeMock()` driven by tape metadata (service, label, mock flags, preset name) so that real backend tapes render as measured, non-mock data everywhere in the UI (AGENTS.md F11).

### Requirement 4: Vendoring the Real Tapes

**User Story:** As an operator, I want the six real backend tape archives vendored into `public/tapes/` under stable names, so that the app and tests load real data without any backend at runtime.

#### Acceptance Criteria

1. THE Client SHALL vendor the backend world tapes into `public/tapes/baseline.json.gz`, `public/tapes/sentinel_no_trust.json.gz`, and `public/tapes/sentinel_full.json.gz`, and the integrity tapes into `public/tapes/integrity-baseline.json.gz`, `public/tapes/integrity-sentinel_no_trust.json.gz`, and `public/tapes/integrity-sentinel_full.json.gz`.
2. THE Client SHALL keep the existing mock tape archives on disk alongside the vendored backend tapes.
3. WHILE the vendored tapes are present, THE Client SHALL keep every vendored archive at or under `tapeGzipMaxBytes` in `src/config/budgets.config.ts`, verified by `npm run budgets`.
4. WHEN the vendored tapes are committed, THE Client SHALL record each archive's gzip size in `docs/INTEGRATION-NOTES.md`.

### Requirement 5: Consumer Updates Across Store, Mappers, and Scene Adapters

**User Story:** As a viewer of the twin, I want every panel, the clock, and the scene layers to read the joined contract fields correctly, so that real tape data renders with no missing or fabricated values.

#### Acceptance Criteria

1. WHEN a joined frame arrives whose `sim_time` is an integer minute count, THE store clock SHALL format those minutes into the existing `D1 00:00`-style sim time string without treating `sim_time` as a preformatted string.
2. THE core panel mappers SHALL read `kpis.spice_delivered_t`, outpost forecasts from the nested `forecast` object, active-event end times from the event `end` field, and timeline marker entity ids as nullable values (AGENTS.md F5 labels still come from preset aliases).
3. THE extra panel mappers SHALL source impact assumptions from `frame.assumptions`, derive ledger editor blocks from `frame.chain` when present, and locate replay sensor/harvester entities by entity kind instead of a hard-coded entity id.
4. THE scene adapters SHALL derive worm ripple placement from `frame.worm_events` cells and storm disturbance placement from `frame.storms` centres, keeping the existing peak-cell fallback when those arrays are empty, with world-adapter storm detection unchanged.
5. WHILE a real backend tape is the active source, THE Client SHALL render all panels from joined Snapshot values only, with no client-side business logic recomputing backend results (AGENTS.md F7).
6. THE Client SHALL keep per-frame scene updates ref-driven inside `useFrame`, producing zero React re-renders per frame (AGENTS.md F9).

### Requirement 6: Mock Parity With the Joined Contract

**User Story:** As a frontend developer, I want mock tape generation to emit the joined contract exactly, so that mocks and real backend tapes validate identically and every fixture stays meaningful.

#### Acceptance Criteria

1. THE mock tape builder SHALL emit frames matching the joined Snapshot contract, including `sim_time` as integer minutes, `kpis.spice_delivered_t`, nested outpost forecasts, backend KPI names with integrity overlays, `kpis_solari` backend names, `broker` entities, `storms`, `worm_events`, `assumptions`, `model`, `chain`, sensor sites as `{cell, gain}`, thumper `saving`, rescue assignment `tick`, and nullable alert `entity_id`.
2. THE mock server data builder SHALL emit the same joined contract shape as the tape builder, so streamed mock data and recorded mock tapes validate identically.
3. WHERE a mock tape is regenerated, THE Client SHALL pass the same validators over mock tapes as over backend tapes, with zero validation differences beyond seeded values.
4. THE mock generation path SHALL continue to use seeded random number generation only, with no `Math.random`.

### Requirement 7: Test Suite Updates and Real-Tape Integration Coverage

**User Story:** As a frontend developer, I want the affected suites updated to the joined contract and a new integration test over all three real policies, so that the dual-feed path is continuously verified.

#### Acceptance Criteria

1. THE Client SHALL update the contract-shape suites (`fe1a-decode-and-mock-tape`, `stream-a2-tape-source`, `stream-a2-store`, `stream-a2-live-source`), the wiring suite (whose happy-path cases SHALL read the real tapes vendored under `public/tapes/`), the world-adapter fixture, and any extra-panel fixtures using old field names, so that every assertion targets the joined contract.
2. THE Client SHALL retain rejection and version-mismatch coverage that remains meaningful under the revised Contract Version Rule, covering a present-but-mismatched `contract_version` and an absent `contract_version` on a feed lacking a valid `meta.service`.
3. THE Client SHALL add an integration test that loads all three real policies from `public/tapes/` through the dual-feed joiner and asserts: tick coverage 1..288 with no gaps; integrity overlays present (`flagged_tx`, `ledger_head`, `chain`, `kpis.fraud_loss`); `broker` entities present; `storms`, `worm_events`, `assumptions`, and `model` present on frames; outpost forecast objects present; and entity trust/status merged with integrity values applied while world `lost`/`offline` statuses are preserved.
4. WHEN the full test suite runs, THE Client SHALL report the total passing test count alongside the `npm run check` result.

### Requirement 8: Documentation Updates

**User Story:** As a future maintainer, I want the data contract, blockers, and integration notes rewritten for the two-feed backend, so that the documented contract matches the implemented one.

#### Acceptance Criteria

1. THE Client SHALL rewrite `docs/CONTRACT.md` to describe the world feed, the integrity feed, the joined Snapshot fields, the static world block, grid encodings, and the revised Contract Version Rule.
2. THE Client SHALL record the backend's omission of `meta.contract_version` as a resolved conflict entry in `docs/BLOCKERS.md`.
3. THE Client SHALL document the vendored tape sizes, the dual-feed loading design, and the integration outcome in `docs/INTEGRATION-NOTES.md`.
4. THE Client SHALL leave copy files owned by the ui lane unmodified.

### Requirement 9: Global Quality Gates

**User Story:** As the lane owner, I want the project-wide gates to stay green after the integration, so that the change lands without regressing lint, performance, or render health.

#### Acceptance Criteria

1. WHEN `npm run check` runs, THE Client SHALL pass `tsc --noEmit`, `eslint .`, and `vitest run` with zero lint warnings and a stated test count.
2. WHEN `npm run bench:calls` runs, THE Client SHALL stay at or under 150 draw calls.
3. WHEN `npm run shots:world` runs, THE Client SHALL render all shots with zero console errors and zero shader errors.
4. WHEN `npm run budgets` runs, THE Client SHALL report every vendored tape within `tapeGzipMaxBytes`.
