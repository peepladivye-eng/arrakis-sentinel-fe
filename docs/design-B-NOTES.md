# design-B-NOTES.md — Panel B Data Gaps

Fields shown in design pages 2 & 3 that have no current Snapshot backing.
Each panel renders these as `"—"` per `coreCopy.core.common.emDash`.
See `src/config/designBindings.config.ts` for the full binding map.

## TapeReplayPanel
| Design field | Rendered as | Reason |
|---|---|---|
| `entityCount` | `—` | No `entity_count` field in `Snapshot` |
| `alertCount` | `—` | No `alert_count` field in `Snapshot` |

## RescueDispatchPanel
| Design field | Rendered as | Reason |
|---|---|---|
| `crewCount` | `—` | No `crew_count` on `rescue_target` in `Snapshot` |
| `distanceKm` | `—` | No `distance_km` on `rescue_target` in `Snapshot` |

## WaterForecastPanel
| Design field | Rendered as | Reason |
|---|---|---|
| `forecastPoints` (time-series) | Single whisker bar | `Snapshot` exposes scalar `p10`/`p50`/`p90` per entity, not a time-series array. Chart shown with static fixture data until `Snapshot` adds the array field. |

## IntegrityPanel
| Design field | Rendered as | Reason |
|---|---|---|
| `monitoredCount` | Derived from `fraudPatterns` array | Not a direct Snapshot field; counted locally |
| Trust leaderboard | Removed | Removed per design page 2 layout. Data still available via `snapshot.entities[].trust`. Reinstate by adding a leaderboard section back when design reintroduces it. |

## EntityInspector
| Design field | Rendered as | Reason |
|---|---|---|
| `entityArtIcon` | `'layers'` icon fallback | Icon key derived from `entity.kind` via `src/config/entities.config.ts`; not in Snapshot |

## To resolve
Add the missing fields to `src/api/types.ts` Snapshot contract, update `designBindings.config.ts`, then remove the row here.
