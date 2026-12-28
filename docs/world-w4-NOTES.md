# World W4 Notes — Entities & Legible Markers (`entities` lane)

## Scope & Owned Files Changed
- `src/config/world.config.ts` — additive `shadowCascade` section (single shadow-map cascade settings over the play region).
- `src/config/entities.config.ts` — `worldConfig.region.unitMeters`-based physical meter sizes (`entityScaleConfig`, `metersToWorldUnits`, `metersToRenderScale`), PBR material defaults (`emissiveIntensity: 0` on hulls), `entityMaterialConfig` (status light beacon, grounding detailAmp cap, contact shadow decal, vehicle dust trail), `markerLegibilityConfig` (min-pixel clamp, distance fade, LOD thresholds), thin decal constants.
- `src/scene/entities/grounding.ts` — `computeGroundedY`, `sampleGroundedY`, `computeMinPixelWorldSize`, `computeClampedMarkerScale`, `computeMarkerDistanceFade`, `clusterMarkersForLod`, `getShadowCascadeSettings`.
- `src/scene/entities/terrainDrape.ts` — `subdivideRoutePoints`, `estimateTerrainNormal`, `alignQuaternionToTerrain`, `createDrapedGridGeometry`.
- `src/scene/entities/ContactShadows.tsx` — single-draw-call instanced soft Gaussian blob contact shadows seated under entities.
- `src/scene/entities/EntityDustTrails.tsx` — single-draw-call subtle dust trails driven by `disturbanceRef` entries where `kind === 'vehicle'`.
- `src/scene/entities/EntityShadowCascade.tsx` — single shadow-map cascade directional light driven by `worldConfig.shadowCascade` and `worldConfig.sun`.
- `src/scene/entities/Entities.tsx` — PBR `MeshStandardMaterial` hulls (zero emissive on bodies), shared `applyRimFresnel` and `applyWorldFog` helper calls, single-draw-call instanced emissive status beacon lights, grounding via `sampleHeight + bounded detailAmp`, optional `disturbanceRef` dust trails.
- `src/scene/entities/TrustRings.tsx` — terrain-aligned thin SDF ring decals with `polygonOffset`, min-pixel clamp, distance fade, and LOD collapse into fewer instanced dots beyond `trustCollapseDistance`.
- `src/scene/entities/Routes.tsx` — subdivided terrain-draped thin animated dashed ribbons with `polygonOffset` and distance fade.
- `src/scene/entities/entities.lab.tsx` — uses `EntityShadowCascade`, `disturbanceRef` vehicle dust trails, and `detailAmp={0}` on flat ground plane.
- `src/scene/entities/index.ts` — exports new helpers and components.
- `src/scene/overlays/HotspotMarkers.tsx` — terrain-aligned thin ring decals, restrained pins, min-pixel clamp, distance fade, and LOD collapse into instanced dots beyond `hotspotCollapseDistance`.
- `src/scene/overlays/RiskOverlay.tsx` — draped grid geometry matching terrain heightfield (`sampleHeight`), `polygonOffset`, thin isolines, distance fade.
- `src/scene/overlays/Thumpers.tsx` — grounded stakes (matte PBR, no emissive glow) and terrain-aligned thin pulsing ring decals with `polygonOffset` and distance fade.
- `src/scene/overlays/WormRipple.tsx` — terrain-aligned thin shockwave decals with `polygonOffset`, distance fade, and grounded deterministic dust burst.
- `src/tests/world-w4-entities.test.ts` — unit tests for metric scale config, PBR/emissive discipline, shadow cascade config, grounding tolerance, terrain draping, min-pixel clamp math, distance fade, marker LOD thresholds/clustering, and no-color-literal scan.

`src/scene/overlays/Storms.tsx` and all other lanes' directories were left untouched.

## Realistic Scale Summary (`worldConfig.region.unitMeters = 1000`, `visualScaleMultiplier = 28`)
| Kind | Physical Size (m) | Render Scale (wu) |
| --- | --- | --- |
| `harvester` | 12 × 10 × 14 | 0.336 × 0.280 × 0.392 |
| `carrier` | 10 × 9 × 11 | 0.280 × 0.252 × 0.308 |
| `outpost` | 28 × 18 × 28 | 0.784 × 0.504 × 0.784 |
| `refinery` | 24 × 30 × 24 | 0.672 × 0.840 × 0.672 |
| `depot` | 22 × 16 × 22 | 0.616 × 0.448 × 0.616 |
| `vendor` | 16 × 12 × 16 | 0.448 × 0.336 × 0.448 |
| `sensor` | 7 × 16 × 7 | 0.196 × 0.448 × 0.196 |
| `rescuer` | 14 × 9 × 14 (24 m hover) | 0.392 × 0.252 × 0.392 |

## W4 Lane Draw-Call Cost
Measured per component (instanced):
- **Entity meshes**: 1 draw call per active entity kind present (up to 8 known + 1 generic = **9 max**).
- **Contact shadow decals (`ContactShadows`)**: **1** draw call (all entities instanced).
- **Status beacon lights (`EntityStatusLights`)**: **1** draw call (all entities instanced).
- **Vehicle dust trails (`EntityDustTrails`)**: **1** draw call (only when `disturbanceRef` is provided; single `Points` buffer).
- **Trust rings (`TrustRings`)**:
  - Near (`< 155 wu`): **1** ring decal call + up to **3** glyph calls = **4 max**.
  - Far (`>= 155 wu`, LOD collapsed): **1** instanced dot call (replaces rings + glyphs).
- **Routes (`Routes`)**: 1 draw call per active route (typically **3–6**).
- **Risk heatmap (`RiskOverlay`)**: **1** draw call (draped mesh).
- **Hotspots (`HotspotMarkers`)**:
  - Near (`< 145 wu`): **1** pin call + **1** ring call = **2**.
  - Far (`>= 145 wu`, LOD collapsed): **1** instanced dot call.
- **Thumpers (`Thumpers`)**: **1** stake call + **1** ring call = **2** (when present).
- **Worm ripples (`WormRipple`)**: up to **3** ring calls + **1** dust burst per active event (typically **0–4**).

**Total W4 lane contribution**: typically **19–26 draw calls** near, **15–20 draw calls** far (LOD collapsed), well within the **150** global budget.

## Cross-Lane Integration Notes
- `WorldTerrain` (W1) / `SentinelSceneRoot` / `world.lab.tsx` can pass `envRef`, `disturbanceRef`, `qualityTier`, and `detailAmp={0}` (when using legacy terrain) or default `detailAmp` (when using `WorldTerrain`) into `<Entities>`, and `sampleHeight` into `<RiskOverlay>`.
- When legacy `<TerrainLighting>` is turned off, mount `<EntityShadowCascade />` once at scene root for the single play-region shadow-map cascade configured in `worldConfig.shadowCascade`.
- `applyRimFresnel` (W1) and `applyWorldFog` (W2) are already invoked on every entity `MeshStandardMaterial` and updated inside `useFrame` through refs; once W1/W2 replace the stubs, entities pick up Fresnel rims and aerial haze automatically with zero edits in this lane.
