# W3-mount Integration Notes

Connects the previously unmounted event FX (`src/scene/fx`), camera director (`src/scene/camera/director`), guided demo tour (`src/tour` + `TourBar`), and verification scripts into the running app.

## What was mounted

### 1. Event FX adapter (`src/connect/fx/`)
- `mapFxFromSnapshot.ts`: pure snapshot-to-FX mapper with zero state kept between frames so scrubbing backwards and forwards stays exact.
  - **Tick 150 (`worm_surge` / `rescue.assignments`)**: mounts `RescueBeacon` between assigned rescuer and harvester using `worm_surge` event tick age (with `eta` fallback).
  - **Tick 200 (`sensor_spoof`)**: mounts `SpoofGlitch` on flagged sensors (event target `params.sensor_id`, `status === 'quarantined'`, or low consistency `< 0.3`).
  - **Tick 230 (`fraud_burst`)**: mounts `QuarantineDome` and `FraudRingLinks` on flagged vendors (degraded/quarantined vendors plus vendors targeted by active fraud/tamper events or fraud alerts). When only one vendor is flagged, links connect it deterministically to up to 3 nearest peer vendors.
  - **Tick 260 (`ledger_tamper`)**: mounts `LedgerTamperPulse` at the tampered vendor's world position (or map center fallback) derived from `ledger_tamper` event tick age (or `ledger_head.first_bad` when `ledger_head.ok === false`).
  - Progress uses open-interval normalization `(age + 0.5) / (duration + 1)` clamped to `[0.02, 0.98]` so effects are immediately visible on their exact `start_tick` (e.g., ticks 150, 200, 230, 260) and vanish outside their window (e.g., tick 100).
- `ConnectedFx.tsx`: mounts the five presentational FX components inside `<Canvas>` in `SentinelSceneRoot.tsx`.
- **Ground height helper**: `docs/WORLD_CONTRACT.md` does not yet define a standalone ground-height helper and `src/scene/world/terrain/WorldTerrain.tsx` is still a stub (`WORLD_TERRAIN_IS_STUB = true`). All FX positions use the existing CPU grid sampler `createTerrainHeightSampler` (matching `src/scene/terrain/Terrain.tsx`) via `cellToWorld`.

### 2. Camera director adapter (`src/connect/camera/`)
- `cameraDirectorAdapter.ts`: pure priority resolver driven in order:
  1. Active tour step (`source: 'tour'`)
  2. Selected alert or timeline event (`source: 'event'`)
  3. Free camera (`source: 'free'`, director disabled)
- `ConnectedCameraDirector.tsx`: runs `stepDirectorFrame` inside `useFrame` through refs (`directorStateRef` + `cameraFocusRef`) with zero React re-renders per frame (F9). Releasing control sets `enabled = false` without snapping so `OrbitControls` stays smooth.
- **Camera path ID bridge**: `src/config/tour.config.ts` references legacy `cameraPathsConfig` IDs (`establishingOrbit`, `riskReveal`, `harvesterChase`, `ledgerShock`), while `src/config/camera.paths.config.ts` defines `DirectorPathId` values (`overview`, `storm_front`, `worm_surge`, `sensor_spoof`, `ledger_tamper`, `rescue_close`). `resolveDirectorPathId` maps:
  - `establishingOrbit` -> `overview`
  - `riskReveal` -> `worm_surge`
  - `harvesterChase` -> `sensor_spoof`
  - `ledgerShock` -> `ledger_tamper`
  - Alert/event types (`storm`, `worm`, `spoof`, `fraud`, `tamper`, `rescue`) -> corresponding `DirectorPathId`.
- Wired `TimelineAdapter` marker clicks and `IntegrityAdapter` bad-block clicks to `runtime.playEventCamera(...)`.
- Wired `CameraRig`'s `onUserInteract` callback in `SentinelSceneRoot.tsx` to pause an active tour and clear camera overrides on manual orbit/zoom/pan.

### 3. Guided tour adapter (`src/connect/tour/`)
- `tourController.ts`: wraps pure `createTourEngine(tourConfig, { clock, callbacks })` inside `createConnectRuntime` with injectable `tourClock`.
  - `jumpTo` / `onStep` seeks the target tick, switches policy if needed (with token guard so stale async loads cannot overwrite a newer step), updates the camera director path, focuses `step.focusPanel`, and opens the `impact` overlay when `focusPanel === 'impact'`.
  - `tick()` updates the camera progress ref in place every frame and throttles React UI notifications (~120 ms, or immediately on step/state transitions).
  - Step labels, captions, chapter labels, policy labels, and UI text all come from `src/config/copy/tour.en.ts` via `resolveCopyKey`.
- `TourBarAdapter.tsx`: mounts presentational `TourBar` from `src/ui/tour`.
- `SentinelApp.tsx`: renders `TourBarAdapter` when presentation mode is active or the tour is open, sized from `layoutConfig.regions.overlay.panels` (`id: 'tour-bar'`). Applies a `data-tour-focus="true"` attribute and token ring (`ring-2 ring-spice`) to the active step's focused panel without editing `src/ui/**`.
- `keyboard.ts`: handles `toggleTour` (`T`) to start/stop the tour.

### 4. Verification & scripts
- Added `"verify": "npm run check && npm run build && npm run budgets && npm run bench:calls"` to `package.json`. `"check"` was not modified.
- `design:tokens`, `design:icons`, and `budgets` scripts are already wired in `package.json` and remain intact.

## Edits inside other lanes' / shared files
1. **`src/layout/layout.config.ts` (data-only edit, task exception):** added `'tour-bar'` to `PanelId` union and `{ id: 'tour-bar', order: 2, widthPx: 560 }` to `regions.overlay.panels`.
2. **`src/config/keymap.config.ts` (data-only edit, task exception):** added `{ key: 'T', action: 'toggleTour', description: 'Start or stop guided tour' }`.
3. **`package.json` (shared file, additive script):** added `"verify"` script line only.
4. No edits were made to `src/scene/fx/*`, `src/scene/camera/director/*`, `src/scene/camera/CameraRig.tsx`, `src/tour/*`, `src/ui/*`, or `src/scene/world/*`.

## Known gaps
- **`PanelRegistry` auto-discovery for `TourBar`:** `PanelRegistry.ts` only globs `src/ui/panels/**/panel.meta.ts` while `TourBar` lives in `src/ui/tour/` (which cannot be edited in this lane). `TourBarAdapter` is therefore mounted directly by `SentinelApp.tsx` using the placement entry (`widthPx`) from `src/layout/layout.config.ts` instead of through `Shell`'s `panelRegistry`.
- **Two camera path config files:** `src/config/tour.config.ts` still references IDs from `src/scene/camera/cameraPaths.config.ts` (tested by `src/tests/tour-engine.test.ts`). `src/connect/camera/cameraDirectorAdapter.ts` bridges those IDs onto `src/config/camera.paths.config.ts` without modifying either config.
- **No `WorldTerrain` ground height helper yet:** `src/scene/world/terrain/WorldTerrain.tsx` is still a stub (`WORLD_TERRAIN_IS_STUB = true`). Once W1 implements it and exports a world-space height helper per `docs/WORLD_CONTRACT.md`, `ConnectedFx` can switch to that sampler via `runtime.terrainSamplerRef` / `sampleHeight`.
- **Design-sync pipeline:** `npm run design:tokens` and `npm run design:icons` remain CLI tools for syncing Figma exports into `src/theme/tokens.json` and `src/icons/svg/` — they are not invoked at app runtime (consistent with F15 and offline standalone builds).
