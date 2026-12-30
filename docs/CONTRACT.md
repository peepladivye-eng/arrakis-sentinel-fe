# Arrakis Sentinel Client Data Contract

Reference for the data consumed by the standalone `arrakis-sentinel-fe` client.
Source of truth: the backend feeds themselves â€”
`world-service/artifacts/schema/{snapshot,world,tape_meta}.json`,
`integrity-service/sentinel_integrity/schemas.py`, and
`world-service/docs/WORLD_API.md`.

## 1. Two feeds per policy

Each policy (`baseline`, `sentinel_no_trust`, `sentinel_full`) is recorded as two
gzipped JSON tapes joined by `tick`:

| Feed | Shape | Vendored as |
| --- | --- | --- |
| World | `{meta, world, frames}` | `public/tapes/world-<policy>.json.gz` |
| Integrity | `{meta, frames}` (no world block) | `public/tapes/integrity-<policy>.json.gz` |

Both feeds carry 288 frames with ticks `1..288` (1-based), seed 2027, and a
15-minute tick cadence. The client loads both feeds, validates each against its
own schema, and joins them per tick into one internal `Snapshot` stream.

## 2. World feed

### 2.1 `meta` (world)

`seed` (int), `policy`, `ticks` (int, equals `frames.length`), `tape_hash`
(SHA-256 of the canonical JSON of the frames, floats rounded to 4 decimals),
`service: "world"`, plus optional `scenario` and `preset` strings.
`contract_version` is NOT emitted by the backend (see section 6).

### 2.2 Static `world` block

`service`, `seed`, `size: 64`, `cell_km: 1.0`, `tick_minutes: 15`,
`elevation_b64`, `dune_b64`, `rock_b64`, `spice_b64` (4096-byte uint8 grids),
`fields[14]` of `{index, cell, stock_t, spice}`, `roster[60]` of
`{id, kind, name, cell}`, and `preset {name, aliases, hazard, resource, currency}`.

### 2.3 World frame keys

`service, tick, sim_time, speed, policy, seed, preset, risk_b64, risk_hi_b64,
storm_b64, entities, hotspots, shipments, alerts, kpis, kpis_solari,
active_events, worm_events, storms, thumpers, rescue, pareto, imputed_cells,
sensor_sites, assumptions, model`.

- `sim_time` is an INTEGER minute count (tick * 15). The client formats it onto
  the `D<d> HH:MM` clock string in the store.
- `entities[]`: `id, kind, name, pos [x,y] (float cells), trust, status` plus
  per-kind optional fields â€” outpost: `pop, tank_l, cap_l, forecast {p10,p50,p90},
  shortage`; depot/vendor: `stock_kl`; harvester: `task, route, cargo_t, fuel,
  field, dest, replanned_at, lost_cause`; carrier: `task, route, load_kl`;
  sensor: `reading, consistency, z, flagged`; rescuer: `task, target`.
  `kind` includes `broker`; `status` may additionally be `offline`.
- `hotspots[]`: `{cell, p, r, eta_ticks, drivers, label}` (top 8 risk cells).
- `shipments[]`: `{from, to, kl, carrier, phase, route}`.
- `alerts[]`: `{id, severity, text, entity_id (nullable), tick}`.
- `kpis`: `spice_delivered_t, harvesters_lost, lost_worm, lost_storm,
  water_shortage_hours, harvesters_saved, thumpers_deployed, spoofs_caught,
  replans_risk, worm_events, strandings, harvesters_active, min_water_days,
  mission_health, sensors_quarantined, sensors_offline`.
- `kpis_solari`: `revenue, fuel, replacement, thumpers, water_purchase,
  shortage_penalty, rescue, net_profit, harvesters_saved, water_per_kg,
  recycling_index`.
- `active_events[]`: `{id, type, params, start, end, target, scripted}`.
- `worm_events[]`: `[x, y]` cell pairs with a worm event this tick.
- `storms[]`: `{id, cx, cy, radius, intensity}` storm centres.
- `thumpers[]`: `{id, cell, ticks_left, saving}`.
- `rescue`: `{assignments: [{rescuer_id, harvester_id, eta, tick}], unsaved:
  [{harvester_id, shortfall_ticks}]}`.
- `pareto[]`: `{weights: {beta, profit}, exp_tonnes, exp_loss, water_use, selected}`.
- `imputed_cells[]`: `[x, y]` pairs; `sensor_sites[]`: `{cell, gain}` objects.
- `assumptions`: `{spice_price, machine_value, gamma, c_fuel, recycling_index,
  thumper_cost, shortage_penalty_per_hour}`.
- `model`: `{risk, water}` naming the loaded models.

## 3. Integrity feed

`meta`: `service: "integrity"`, `seed`, `policy`, `ticks`, optional `tape_hash`.
Frames: `service, tick, seed, policy, entities[{id, trust, status
(ok|degraded|quarantined)}], flagged_tx[{id, tick, type, from_id, to_id,
amount_solari, score, reasons, held}], alerts[{id, tick, severity, text,
entity_id (nullable)}], ledger_head{index, hash, ok, first_bad},
chain[{index, hash, ok}] (recent blocks, strictly increasing indexes),
kpis{fraud_loss, flagged, blocked, escrow_held, escrow_released, escrow_frozen}`.

Invariant: `ledger_head.index === tick - 1`.

## 4. Joined Snapshot (`src/api/types.ts`)

One internal frame per shared tick. Provenance rules:

| Field | Source |
| --- | --- |
| All world frame fields | world feed (verbatim, `sim_time` stays integer minutes) |
| `entities[].trust`, `entities[].status` | integrity overlay wins, except world `lost` / `offline` statuses always win |
| `flagged_tx`, `ledger_head`, `chain` | integrity feed |
| `kpis.fraud_loss, flagged, blocked, escrow_*` | integrity feed overlaid onto world kpis |
| `alerts` | integrity alerts first, then world alerts, deduplicated by id |

Grids: base64 uint8 arrays of exactly `size * size` (4096) bytes; value
dequantization `byte / 255`; row-major `index = y * 64 + x`; float cell
coordinates with origin top-left, `+x` right, `+y` down.

Mock tapes (`public/tapes/mock-<policy>.json.gz`) are single-file tapes whose
frames emit exactly this joined contract with `meta.service: "mock"`, so mock
and real tapes validate through one shared joined-frame validator.

## 5. Loading

- Default policy resolution: dual-feed backend loader
  (`world-<policy>.json.gz` + `integrity-<policy>.json.gz`) through the shared
  `TapeSource` playback engine (`resolveTape` hook).
- Dev fallback: `backendConfig.tapeMode = 'mock'` in `src/config/backend.config.ts`
  plus the existing `?tape=` same-origin override loads single-file mock tapes.
- Mock/real labelling (`isActiveTapeMock`) is derived from tape metadata
  (`service`, `label`, `mock`, preset name) so real tapes render as measured data.

## 6. `contract_version` rule

The client declares `contractVersion` in `src/config/runtime.config.ts`
(currently `1.0.0`).

- **Compatible:** `meta.contract_version` present with the same major version
  (minor/patch differences accepted), OR `meta.contract_version` absent while
  `meta.service` is one of `world`, `integrity`, `mock` â€” the validated backend
  v1 schema is the compatibility proof.
- **Incompatible:** present-but-mismatched major, malformed, or absent with an
  unrecognized `meta.service`. The client refuses the tape and shows a visible
  `[CONTRACT_VERSION]` error naming the tape version and the expected client
  major version. No silent coercion, no partial rendering.

