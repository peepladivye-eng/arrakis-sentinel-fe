# Arrakis Sentinel Client Data Contract

Plain reference for the data shape consumed by the standalone `arrakis-sentinel-fe` client. Source of truth: `docs/PLAN.md` sections 5 and 5.1.

## 1. Snapshot Fields

### Core Snapshot Fields (`docs/PLAN.md` section 5)

The `Snapshot` model carries everything one frame needs.

| Field | Content |
| --- | --- |
| `tick`, `sim_time`, `speed`, `policy` | Clock and active policy: `baseline`, `sentinel_no_trust`, `sentinel_full` |
| `risk_b64`, `storm_b64` | Worm risk and storm intensity grids |
| `entities[]` | Every outpost, refinery, depot, vendor, harvester, carrier and sensor with `id`, `kind`, `name`, `pos`, `trust`, `status` (`ok`, `degraded`, `quarantined`, `lost`) |
| Per-kind fields | Harvester: `task`, `route[]`, `cargo_t`, `fuel`. Outpost: `pop`, `tank_l`, `cap_l`, forecast `p10/p50/p90` at +24 ticks, `shortage`. Sensor: `reading`, `consistency` |
| `hotspots[]` | Top 8 risk cells: `cell`, `p`, `eta_ticks`, `drivers[]` |
| `shipments[]` | Active water flows: `from`, `to`, `kl`, `route[]` |
| `alerts[]` | `id`, `severity` (`info`, `warn`, `critical`), `text`, `entity_id`, `tick` |
| `flagged_tx[]` | Last 20 flagged transactions with `score`, `reasons[]` |
| `ledger_head` | `index`, `hash`, `ok`, `first_bad` |
| `kpis` | Spice delivered, harvesters lost, water-shortage hours, fraud loss, mission health 0 to 100 |
| `active_events[]` | Injected events still in effect |

### Final-Scope Snapshot Additions (`docs/PLAN.md` section 5.1)

New snapshot fields default to empty so tapes recorded before a feature lands remain valid.

| Field | Content |
| --- | --- |
| `risk_hi_b64` | The R_hi grid, uint8, same encoding as `risk_b64` |
| `thumpers[]` | `id`, `cell`, `ticks_left` |
| `rescue` | `assignments[]` (`rescuer_id`, `harvester_id`, `eta`) and `unsaved[]` (`harvester_id`, `shortfall_ticks`) |
| `pareto[]` | Non-dominated plans: `weights`, `exp_tonnes`, `exp_loss`, `water_use`, `selected` |
| `kpis_solari` | `revenue`, `fuel`, `replacement`, `fraud_loss`, `shortage_penalty`, `net_profit`, `harvesters_saved`, `water_per_kg` |
| `imputed_cells[]` | Cells filled from neighbours, and `sensor_sites[]` recommendations |
| `preset` | Name of the active preset and its entity aliases |

## 2. Grid Encoding

- **Dimensions:** `64 x 64` cells (`runtimeConfig.gridSize = 64`).
- **Representation:** base64-encoded flat `uint8` byte array of length `4096` (`64 * 64`).
- **Dequantization:** `value = byte / 255` (yielding a float in `[0, 1]`).
- **Encoding (producer):** `byte = round(value * 255)`.
- **Memory layout:** row-major order, `index = y * 64 + x`.
- **Coordinates:** float cell coordinates, origin top-left, `+x` right, `+y` down.

## 3. Tape Format

A recorded tape is a gzipped JSON file with the following top-level shape:

```json
{
  "meta": {
    "seed": 2027,
    "policy": "sentinel_full",
    "ticks": 288,
    "tape_hash": "<sha256-of-canonical-frames>",
    "contract_version": "1.0.0"
  },
  "world": {},
  "frames": []
}
```

- `meta.seed`: integer world seed.
- `meta.policy`: one of `baseline`, `sentinel_no_trust`, `sentinel_full`.
- `meta.ticks`: total frame count in `frames`.
- `meta.tape_hash`: SHA-256 of canonical JSON of `frames` (sorted keys, floats rounded to 4 decimals), never of the gzip bytes.
- `meta.contract_version`: semantic version string (`MAJOR.MINOR.PATCH`).
- `world`: static layers and entity roster for the recorded run.
- `frames`: ordered `Snapshot[]` array matching the schema in section 1.

## 4. `contract_version` Rule

The client declares its supported contract version in `src/config/runtime.config.ts` (`contractVersion`).

- **Compatible:** Same **major** version (`tapeMajor === clientMajor`). Minor and patch differences are accepted; unknown optional fields are ignored and missing optional fields default to empty.
- **Incompatible:** Different **major** version (`tapeMajor !== clientMajor`), or a missing/malformed `contract_version` string. **The client must refuse to load the tape and display a visible error** identifying both the tape version and the expected client major version. It must never silently coerce or partially render an incompatible tape.
