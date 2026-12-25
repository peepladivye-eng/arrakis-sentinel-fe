# Stream C Notes — Entities and Overlays

## Owned Files
- `src/config/entities.config.ts` (geometry specs, scale, token colors, trust ring thresholds/shapes, route styles, overlay constants, status visuals, pure helpers)
- `src/scene/entities/` (`types.ts`, `coords.ts`, `rng.ts`, `geometries.ts`, `Entities.tsx`, `TrustRings.tsx`, `Routes.tsx`, `fixtures.ts`, `entities.lab.tsx`, `index.ts`)
- `src/scene/overlays/` (`RiskOverlay.tsx`, `Storms.tsx`, `HotspotMarkers.tsx`, `Thumpers.tsx`, `WormRipple.tsx`, `index.ts`)
- `src/tests/entities-overlays.test.ts`

## Note on `src/tests/registries.test.ts`
`src/config/index.ts` automatically glob-loads all `src/config/*.config.ts` modules. Adding the owned `src/config/entities.config.ts` caused the existing hard-coded assertion in `src/tests/registries.test.ts` (`['keymap', 'quality', 'runtime']`) to fail. Updated that assertion to compare `configModuleKeys` against the `*.config.ts` files on disk (matching the pattern used by the other tests in that file). No shared registry was edited.

## Integration Notes for `src/connect/`
Stream C components are strictly presentational and never import the store or `Snapshot` (S2):
- `<Entities entities={EntityView[]} gridSize?={64} sampleHeight? onSelectEntity? reducedMotion? />`
- `<TrustRings entities={EntityView[]} gridSize?={64} sampleHeight? visible? reducedMotion? />`
- `<Routes routes={RouteView[]} gridSize?={64} sampleHeight? visible? width? reducedMotion? />`
- `<RiskOverlay riskGrid={ScalarGrid} riskHiGrid?={ScalarGrid} showUpperBound? gridSize?={64} visible? opacity? reducedMotion? />`
- `<Storms stormGrid={ScalarGrid} qualityTier?={'high'|'medium'|'low'} gridSize?={64} seed? wind? visible? reducedMotion? />`
- `<HotspotMarkers hotspots={HotspotView[]} gridSize?={64} sampleHeight? visible? reducedMotion? />`
- `<Thumpers thumpers={ThumperView[]} gridSize?={64} sampleHeight? visible? reducedMotion? />`
- `<WormRipple events={WormRippleEvent[]} gridSize?={64} sampleHeight? visible? loop? reducedMotion? />`

## Lab Entry
`src/scene/entities/entities.lab.tsx` auto-registers in `/lab` with id `entities-and-overlays` and seed `2027`. It includes layer toggles, quality tier selector, and entity click inspection using deterministic seeded fixtures covering all 8 known entity kinds, 1 unknown fallback kind, all 4 statuses (`ok`, `degraded`, `quarantined`, `lost`), and all 3 trust tiers.
