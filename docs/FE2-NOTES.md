# FE-2 Wiring Notes

Branch: `phase/fe2-wiring` (branched from `main` after merging `fe1a mock tape`).

## What was wired

### 1. Runtime hub (`src/connect/runtime.ts`)
- `createConnectRuntime()` creates the zustand store via `createSentinelStore` with a `sourceFactory` targeting `/tapes/mock-<policy>.json.gz` through `TapeSource`.
- Exposes `getWorld()`, `getMeta()`, `getFrames()`, `isActiveTapeMock()`, `loadPolicyTape(policy)`, `loadTapeUrl(url, policy?)`, `subscribeWorld()`, `cameraFocusRef`, `shakeRef`, `terrainSamplerRef`, `triggerShake()`, `setTerrainSampler()`, `focusCell()`, and `focusEntity()`.
- Default tape loaded on startup: `public/tapes/mock-sentinel_full.json.gz`. Supports `?tape=/same-origin-path` for smoke-testing invalid tapes without bypassing `TapeSource`.

### 2. Scene adapters & root (`src/connect/scene/`)
- `adapters.ts`: pure mappers for `decodeWorldTerrain`, `createTerrainHeightSampler` (matching `Terrain.tsx` displacement formula), `decodeFrameGrids`, `mapEntitiesToView`, `mapRoutesToView`, `mapHotspotsToView`, `mapThumpersToView`, `mapWormRipplesToView`, and `computeFocusRequest`.
- `SentinelSceneRoot.tsx`: mounts the full Stream B + Stream C scene inside one `<Canvas>` (`TerrainLighting`, `Terrain`, `RiskOverlay`, `Routes`, `TrustRings`, `Entities`, `HotspotMarkers`, `Thumpers`, `WormRipple`, `Storms`, `CameraRig`, `QualityMonitor`, `PostFX`) plus `DevStatsOverlay`.
- `FrameRefBridge` reads store refs inside `useFrame` (zero React re-renders per animation frame) and triggers a brief deterministic camera shake on new critical alerts (disabled under `prefers-reduced-motion`).
- Clicking any entity selects it (opening `EntityCard` via the overlay region) and flies the camera to its world position.

### 3. Panel adapters (`src/connect/panels/`)
- Core pure mappers (`src/connect/panels/core/mappers.ts`) and adapters:
  - `TopBarAdapter`, `ThreatOracleAdapter`, `WaterLedgerAdapter`, `IntegrityAdapter`, `TimelineAdapter`, `EventDockAdapter`, `EntityCardAdapter`.
- Extra pure mappers (`src/connect/panels/extra/mappers.ts`) and adapters:
  - `ImpactAdapter`, `ParetoAdapter`, `RescueAdapter`, `ReplayAdapter`, `LedgerEditorAdapter`, `RoleSwitchAdapter`, `PresentationToggleAdapter`, `FieldUnitAdapter`, `ActionLogAdapter`.
- All panel placements remain strictly in `src/layout/layout.config.ts` and `src/layout/roles.config.ts` via `PanelRegistry` (`panel.meta.ts`).
- `MOCK` / `MOCK DATA` badges remain visible across top bar, panels, impact, and extra panels.
- Selecting a hotspot, outpost, leaderboard entity, or timeline marker focuses the camera on it through `CameraRig`'s `flyToRef`.

### 4. Keyboard & presentation (`src/connect/keyboard.ts`, `src/config/keymap.config.ts`)
- Wired `keymapConfig` actions to store actions: `togglePlay`, `speed1x`–`speed8x`, `stepBack`, `stepForward`, `scrubBack`, `scrubForward`, `toggleRiskLayer`, `toggleTrustLayer`, `toggleWaterLayer`, `cyclePolicy`, `cycleRole`, `togglePresentation`, `toggleDemoMode`, `toggleImpact`, `flyToEntity`, `cycleQuality`, `toggleShortcuts`.
- Added missing bindings (`scrubBack`, `scrubForward`, `cycleRole`, `togglePresentation`) to `src/config/keymap.config.ts`.
- Imported `src/styles/presentation.css` globally from `src/styles/index.css`.

### 5. Verification & tests
- `src/tests/fe2-wiring.test.tsx`: verifies loading `mock-sentinel_full.json.gz`, `sensor_spoof` alert at tick 200 in store and `mapIntegrityPanelProps`, `ledger_tamper` at block 255 at tick 260, policy switching preserving tick 250 (`baseline` loses 1 harvester, `sentinel_full` loses 0), broken-tape rejection with field `path` in `SourceErrorBanner`, `VERSION_MISMATCH` rejection, and `keymapConfig` execution.
- `src/tests/e2e/fe2-smoke.spec.ts`: Playwright smoke test verifying canvas, all 6 planner core panels, `Space` advancing ticks, policy switch (`Baseline` `9/10` vs `Sentinel Full` `10/10` at tick 260), role switch (`v` -> `shell-field`), and broken-tape `SourceErrorBanner` with `meta.contract_version`.
- `npm run bench:calls`: updated to target `/` (full scene). **Result: 60 draw calls <= 150 budget** (279,183 triangles, `tier=high`, 0 console errors).

## Minimal edits inside other streams' files

1. **`src/scene/overlays/Storms.tsx` (Stream C — real bug fix):** renamed GLSL vertex shader local variable `active` → `activeMask` because `active` is a reserved keyword in GLSL ES (`ERROR: 'active' : Illegal use of reserved word`). Discovered when running `npm run bench:calls` on the full scene.
2. **`src/app/source/types.ts` (Stream A2 — additive):** added optional `path?: string` to `SourceError` and optional `getMeta?()`, `getWorld?()`, `getFrames?()` to `SnapshotSource`.
3. **`src/app/source/validateTape.ts` (Stream A2 — additive):** propagated `TapeValidationError.path` inside `toSourceError()`.
4. **`src/app/source/TapeSource.ts` (Stream A2 — additive):** implemented `getWorld()` and `getFrames()` getters.
5. **`src/app/source/SourceErrorBanner.tsx` (Stream A2 — additive):** added optional `path` / `pathLabel` props to display the failing field path visibly.
6. **`src/layout/Shell.tsx` (Shell — additive):** added optional `visibleOverlays?: readonly PanelId[]` prop so `entity-card` / `impact` toggle cleanly within the configured `overlay` region, and added `pointer-events-auto overflow-auto` on panel wrappers so interactive panels are clickable and scrollable.
7. **`src/ui/panels/**/panel.meta.ts` (registrations):** pointed each existing `panel.meta.ts` at its corresponding adapter component in `src/connect/panels/`.
8. **`scripts/bench-calls.ts` (Stream B — config):** defaulted `TARGET_PATH` to `/` so `npm run bench:calls` measures the full wired scene (still supports `BENCH_PATH=/lab`).
9. **`playwright.config.ts`:** bound `vite preview` to `--host 127.0.0.1` and configured headless SwiftShader WebGL flags so `npm run test:e2e` runs cleanly on Windows.

## Known gaps

- **Cross-policy Impact comparison:** `ImpactAdapter` computes the active policy's metrics directly from the loaded tape's `kpis_solari` / `kpis` and fills the other two columns with deterministic labelled `MOCK` estimates derived from those values. Loading all three tapes concurrently (or shipping a precomputed ablation JSON) will replace those derived comparison columns.
- **EventDock live injection:** Remains disabled in tape replay mode with the `coreCopy.core.eventDock.disabledTapeHint` status hint, because there is no live backend connected yet.
- **LedgerEditor judge-mode editing:** Supports local client-side demo edits and verification flagging only (no backend persistence).
- **Entity position interpolation between ticks:** Entity props update at the tape tick cadence (4 Hz at 1×) via `subscribeFrame` (zero re-renders per 60 fps animation frame). Per-animation-frame position lerping inside `Entities.tsx` would require passing a ref/interpolator prop into Stream C's `Entities.tsx`, which was left untouched.
- **Bundle chunk warning:** Vite reports the single JS bundle at ~1.54 MB minified (431 KB gzipped). Code-splitting heavy 3D/impact chunks is left for a polish pass.
