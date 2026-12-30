# Integration Notes â€” real backend tapes

## Contract mismatches fixed by this integration

| Area | Old client contract | Real backend shape | Resolution |
| --- | --- | --- | --- |
| Feeds | one tape per policy | world + integrity tapes per policy, joined by `tick` | dual-feed loader joins per tick into one joined Snapshot |
| `sim_time` | preformatted string (`D2 06:00`) | integer minute count (tick * 15) | store formats minutes onto the `D<d> HH:MM` clock string |
| KPI names | `kpis.spice_delivered`, `fraud_loss` only | `spice_delivered_t` plus 15 further world KPIs | joined `Kpis` uses backend names; integrity overlays add `fraud_loss, flagged, blocked, escrow_*` |
| Solari KPIs | included `fraud_loss` | `fraud_loss` lives in integrity kpis; solari adds `thumpers, water_purchase, rescue, recycling_index` | `KpisSolari` matches backend names; fraud is read from `kpis.fraud_loss` |
| Outpost forecast | flat `forecast_p10/p50/p90` entity fields | nested `forecast {p10, p50, p90}` object | typed nested `Forecast` on `EntityBase` |
| Entity kinds/statuses | 8 kinds, 4 statuses | adds `broker` kind and `offline` status | unions widened; lookups stay kind-driven |
| `sensor_sites` | `[x, y]` pairs | `{cell, gain}` objects | typed `SensorSite` |
| Active events | `start_tick`/`end_tick` | `id, start, end, target, scripted` | typed `ActiveEvent`; mappers read `end` |
| Ledger | per-frame `ledger_head` history only | integrity `chain` (recent blocks with `ok` flags) | `Block[]` + `chain` on Snapshot; ledger editor prefers `frame.chain` |
| Worm/storm effects | inferred from events + grids | explicit `worm_events[]` cell pairs and `storms[]` centres | scene adapters read them with the previous behaviour as fallback |
| Flagged transactions | `score/reasons` only | `id, tick, type, from_id, to_id, amount_solari, score, reasons, held` | typed `FlaggedTransaction` |
| Alerts | `entity_id` always a string | `entity_id` may be `null` | typed nullable; timeline marker navigation null-guards |
| Impact assumptions | invented copy constants | `assumptions` object per frame | mapper reads `frame.assumptions` |
| Tape meta | required `contract_version` | backend omits it; carries `service` | revised version rule (docs/CONTRACT.md section 6, docs/BLOCKERS.md) |

## Fields with no real backend source

- `layers-panel` visibility state â€” UI store state only.
- `map-nav` scale label and north orientation â€” static presentation values.
- `map-key` items and sector label â€” presentation-layer data.
- `timeline` total tape duration â€” derived from bounds at render time.
- `threat-oracle` sector threat index â€” rendered from `kpis.mission_health` as a
  proxy; no dedicated sector-risk KPI exists in the feeds.
- `asset-integrity` overall integrity percent â€” also the `mission_health` proxy.
- `sim_time` â€” exists as integer minutes; the `D<d> HH:MM` string is formatted
  client-side by the store, not carried by the feeds.

## Dual-feed loading design

- `src/app/source/backendTapes.ts` validates each feed against its own schema,
  then joins per tick: entity `trust`/`status` come from the integrity overlay
  except world `lost`/`offline`; `flagged_tx`, `ledger_head`, `chain`, and the
  six integrity KPI fields are overlaid; alerts are the deduplicated union
  (integrity first); `sim_time` stays integer minutes; the world static block is
  passed through unchanged.
- `TapeSource` gained a `resolveTape` hook so the dual-feed path and the
  single-tape mock path share one playback engine (seek/scrub/step/speed).
- Mock tapes emit the joined contract with `meta.service: "mock"`, so mocks and
  real tapes validate through the same joined-frame validator.

## Vendored tape sizes

Populate by running `npm run tapes:backend` (sizes in gzip bytes; budget
`tapeGzipMaxBytes` = 10,000,000 per archive, `src/config/budgets.config.ts`):

| Archive | Bytes |
| --- | --- |
| world-baseline.json.gz | 704128 |
| world-sentinel_no_trust.json.gz | 1979259 |
| world-sentinel_full.json.gz | 2388547 |
| integrity-baseline.json.gz | 19536 |
| integrity-sentinel_no_trust.json.gz | 21339 |
| integrity-sentinel_full.json.gz | 39389 |


