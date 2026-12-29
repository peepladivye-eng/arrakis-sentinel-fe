# Design-A Notes: Unbound Fields

Fields where `snapshotPath` is `null` in `src/config/designBindings.config.ts` — no direct Snapshot field exists.

| Panel | Display Label | Reason | Suggested Action |
|---|---|---|---|
| layers-panel | Layer Visibility State | Layer toggles are pure UI state (not in Snapshot). | Add a `layers` section to world.config.ts or manage in zustand UI slice. |
| map-nav | Map Scale Label | Static display value; map scale is config-driven. | Add `mapScaleKm` to world.config.ts markers section. |
| map-nav | North Orientation | Fixed orientation label "N". | Static — no binding needed. |
| map-key | Map Key Items | Legend items are config-driven, not data-driven. | Move to commandCenter.en.ts (already done). |
| map-key | Sector Label | Active sector not currently in Snapshot root. | Could derive from `entities[].pos` centroid or add `active_sector` to Snapshot. |
| timeline | Total Tape Duration | Tape length is in `TapeMeta.ticks`, not in `Snapshot`. | Expose via `src/connect/runtime.ts` tape metadata hook. |

## Water Reserves Note
`water-reserves` panel derives from `entities[kind=outpost].tank_l` / `cap_l` — these fields exist in `EntityBase` but require aggregation across all outpost entities. No single top-level field. A connect hook should sum/filter outpost entities.

## Asset Integrity Note
`asset-integrity` overall % is approximated from `kpis.mission_health`. The actual per-entity integrity requires client-side aggregation of `entities[].trust` and `entities[].status`. A dedicated connect hook is needed.

## Solari Reserve Note
`kpis_solari` is optional (`kpis_solari?: KpisSolari`) — the panel must handle the undefined case and show `—` fallback when the tape does not include solari data.
