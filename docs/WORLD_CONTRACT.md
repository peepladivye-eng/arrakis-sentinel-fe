# World Contract (`W0`)

Shared interfaces, tunables, color tokens, and lane ownership rules for the endless desert world.
Four parallel lanes (`W1`, `W2`, `W3`, `W4`) implement their subsystems inside these fixed contracts without editing each other's folders.

---

## 1. Lane Ownership & Hard Rule

**Rule: Lanes do not edit each other's folders.**
If a lane believes a shared interface, token, or `world.config.ts` field must change, record the request in `docs/BLOCKERS.md` instead of modifying another lane's directory or the contract files.

| Lane | Owns | May NOT edit |
| --- | --- | --- |
| **W1** | `src/scene/world/terrain/`, `src/scene/world/material/` | `sky/`, `atmosphere/`, `post/`, `sand/`, `entities/`, `overlays/`, `types.ts`, `World.tsx` |
| **W2** | `src/scene/world/sky/`, `src/scene/world/atmosphere/`, `src/scene/world/post/` | `terrain/`, `material/`, `sand/`, `entities/`, `overlays/`, `types.ts`, `World.tsx` |
| **W3** | `src/scene/world/sand/` | `terrain/`, `material/`, `sky/`, `atmosphere/`, `post/`, `entities/`, `overlays/`, `types.ts`, `World.tsx` |
| **W4** | `src/scene/entities/`, `src/scene/overlays/` (entities and markers) | `src/scene/world/**` |
| **Shared (W0)** | `src/scene/world/types.ts`, `src/scene/world/World.tsx`, `src/config/world.config.ts`, `src/connect/scene/worldAdapter.ts` | Owned by W0 contract; changes require cross-lane coordination |

Additional invariants (from `AGENTS.md`):
- Colors come **only** from `src/theme/tokens.json` (`theme.scene.*`). Zero hex/rgb/hsl literals outside `src/theme/` and generated `src/styles/tokens.css`.
- Tunables live in `src/config/world.config.ts`, keyed by existing `QualityTierName` (`'high' | 'medium' | 'low'`) from `src/config/quality.config.ts`. Do **not** edit `quality.config.ts`.
- Per-frame data flows through refs inside `useFrame` with **zero** React re-renders per frame (F9).
- No `Math.random()`. Use deterministic seeded RNGs.
- Presentational scene files under `src/scene/` never import the store or `Snapshot` (S2). Only `src/connect/` may.
- Keep the legacy terrain (`src/scene/terrain/`) working as fallback; do not delete or rewrite it.

---

## 2. Scene Color Tokens (`src/theme/tokens.json`)

Generated into `src/theme/theme.ts` (`theme.scene.*`) and `src/styles/tokens.css` (`--scene-<group>-<token>` and `--scene-<group>-<token>-rgb`) via `npm run tokens`:

- **`scene.sand`**: `base`, `crest`, `trough`, `slope`, `rock`, `rockHighlight`
- **`scene.sky`**: `zenith`, `horizon`, `sun`, `ground`, `ambient`
- **`scene.fog`**: `clear`, `storm`, `horizon`
- **`scene.rim`**: `warm`, `cool`, `dust`

---

## 3. Core Data Contract (`src/scene/world/types.ts`)

### `WorldEnv`
Shared per-frame environment snapshot read inside `useFrame` via `WorldEnvRef` (`{ current: WorldEnv }`):

```ts
export interface WorldSunEnv {
  dir: [number, number, number]; // Normalized vector pointing toward the sun
  colorToken: keyof typeof theme.scene.sky;
  intensity: number;
}

export interface WorldWindEnv {
  dir: [number, number]; // Normalized XZ wind direction
  speed: number;         // m/s
}

export interface WorldWeatherEnv {
  stormField: Float32Array | null; // 64x64 decoded from snapshot.storm_b64 in [0, 1]
  density01: number;               // Aggregate atmospheric density in [0, 1]
  visibilityM: number;             // Horizontal visibility in meters
}

export interface WorldEnv {
  sun: WorldSunEnv;
  wind: WorldWindEnv;
  weather: WorldWeatherEnv;
  timeSec: number;
}
```

### `DisturbanceSource` & `DisturbanceBuffer`
Fixed-capacity pre-allocated buffer mutated in place (zero per-frame heap allocations) and read via `DisturbanceRef` (`{ current: DisturbanceBuffer }`):

```ts
export type DisturbanceKind = 'worm' | 'thumper' | 'vehicle' | 'storm';

export interface DisturbanceSource {
  id: string;
  x: number;        // Centered world X coordinate
  z: number;        // Centered world Z coordinate
  radius: number;   // World units
  strength: number; // Normalized intensity [0, 1]
  kind: DisturbanceKind;
}

export interface DisturbanceBuffer {
  readonly items: DisturbanceSource[];
  readonly maxCount: number; // From worldConfig.disturbance.maxSources (default 32)
  count: number;             // Active entries written in [0, maxCount]
}
```

Helpers exported from `src/scene/world/types.ts`:
- `createDefaultWorldEnv(): WorldEnv`
- `createDisturbanceBuffer(maxCount?: number): DisturbanceBuffer`
- `pushDisturbance(buffer, id, x, z, radius, strength, kind): boolean`

---

## 4. Connect Adapter (`src/connect/scene/worldAdapter.ts`)

`SentinelSceneRoot` owns `worldEnvRef` and `disturbanceRef` and updates them inside `FrameRefBridge`'s `useFrame` loop:

- `createWorldStormCache(): WorldStormCache` — caches the last decoded `storm_b64` grid per tick so base64 decoding never repeats across animation frames.
- `updateWorldEnvFromSnapshot(envRef, snapshot, timeSec, cache): void`
  - Sets `sun` and `wind` from `worldConfig`.
  - Sets `weather.stormField` from `snapshot.storm_b64`.
  - Computes `weather.density01` from storm field mean/peak plus `worldConfig.weather.stormEventBoost` when any `active_events` entry matches `'storm'`.
  - Interpolates `weather.visibilityM` between `clearVisibilityM` and `stormMinVisibilityM`.
- `updateDisturbancesFromSnapshot(disturbanceRef, snapshot, cache?): number`
  - Resets `buffer.count = 0` and writes entries in priority order up to `buffer.maxCount`:
    1. Worm hotspots (`snapshot.hotspots`, `kind: 'worm'`)
    2. Active thumpers (`snapshot.thumpers` with `ticks_left > 0`, `kind: 'thumper'`)
    3. Active storm fronts (`active_events` containing `'storm'`, `kind: 'storm'`)
    4. Moving non-lost vehicles (`harvester`, `carrier`, `rescuer`, `kind: 'vehicle'`)
  - Converts cell coordinates to centered world XZ via `cellToWorld`.

---

## 5. Configuration (`src/config/world.config.ts`)

Keyed by existing `QualityTierName` (`high`, `medium`, `low`). Validated by `src/tests/world-config.test.ts`:

- **Feature flags**: `enabled` (default `true`), `useLegacyTerrain` (default `false`).
- **`region`**: `size: 64`, `unitMeters: 1000`, `worldUnitsPerCell: 1`, `heightScale: 7.2`, `duneReliefScale: 0.38`.
- **`dunes`**: `wavelength: 42`, `amplitude: 1.4`, `windAnisotropy: 2.6`, `domainWarp: 0.38`, `secondaryWavelength: 14.5`, `secondaryAmplitude: 0.32`, `ridgeSharpness: 1.75`.
- **`detailAmp`**: `0.28` (capped at `<= dunes.amplitude`).
- **`sun`**: low golden-afternoon angle (`~14 deg` elevation), unit `dir`, `colorToken: 'sun'`, `intensity: 3.1`.
- **`wind`**: unit XZ `dir`, `speed: 6.5`.
- **`weather`**: `clearVisibilityM: 25000`, `stormMinVisibilityM: 450`, `baseDensity: 0.08`, `stormEventBoost: 0.55`.
- **`disturbance`**: `maxSources: 32`, per-kind default radius and strength.
- **`camera`** (propagated through `src/scene/camera/cameraPaths.config.ts` to `CameraRig`):
  - `minHeightAboveGround: 1.8`
  - `minDistance: 6`
  - `maxDistance: 384` (`6 * region.size`)
  - `minPolarAngleRad: 0.18`
  - `maxPolarAngleRad: 1.54` (allows low horizon view near `pi / 2`)
  - `near: 0.5`, `far: 2400`, `fov: 38`, `panLimit: 96`
- **`markers`**: `minPixelSize: 6`, `fadeStartDistance: 120`, `fadeEndDistance: 340`.
- **`exposure`**: `1.05`.
- **`tiers`** (`high` / `medium` / `low`):
  - `clipmap`: `{ ringCount, baseSize, segments, ringScale }` (`6/64`, `5/48`, `4/32`)
  - `softShadowSteps`: `16 / 8 / 2`
  - `ssao`: `true / false / false`
  - `godrays`: `true / false / false`
  - `fogQuality`: `'high' / 'medium' / 'low'`
  - `particleCount`: mirrored from `qualityConfig[tier].particles` (`4000 / 1500 / 400`)
  - `skySegments`: `48 / 32 / 20`
  - `envMapSize`: `256 / 128 / 64`

---

## 6. Stub Helper Signatures

Each stub lives in its own file with its **final signature** and a no-op body:

| Owner | File | Exported Signature |
| --- | --- | --- |
| **W2** | `src/scene/world/sky/SkyDome.tsx` | `SkyDome({ envRef, qualityTier, radius?, reducedMotion? })` |
| **W2** | `src/scene/world/sky/createEnvironmentMap.ts` | `createEnvironmentMap({ renderer, env, qualityTier, resolution? }) => { texture, dispose }` |
| **W2** | `src/scene/world/atmosphere/applyWorldFog.ts` | `applyWorldFog({ scene, envRef, qualityTier, material? }) => { update(env), dispose }` |
| **W2** | `src/scene/world/post/WorldPost.tsx` | `WorldPost({ envRef, qualityTier, bloomEnabled?, reducedMotion? })` |
| **W3** | `src/scene/world/sand/applySandDisturbance.ts` | `applySandDisturbance({ material, disturbanceRef, envRef?, qualityTier? }) => { update(disturbances, timeSec), dispose }` |
| **W1** | `src/scene/world/material/applyRimFresnel.ts` | `applyRimFresnel({ material, envRef, intensity?, power?, qualityTier? }) => { update(env), dispose }` |
| **W1** | `src/scene/world/terrain/WorldTerrain.tsx` | `WorldTerrain({ grids, envRef, disturbanceRef, qualityTier, seed?, receiveShadow?, castShadow?, reducedMotion?, onHeightSamplerReady? })` + `export const WORLD_TERRAIN_IS_STUB = true` |

### Legacy Terrain Fallback
`World.tsx` exports `shouldRenderLegacyTerrain(useLegacyTerrain)`. While `worldConfig.useLegacyTerrain` is `true` **or** `WORLD_TERRAIN_IS_STUB` is `true`, `SentinelSceneRoot` and `world.lab.tsx` keep rendering `<TerrainLighting>` and `<Terrain>` so the viewport is never blank. When W1 finishes `WorldTerrain.tsx`, W1 flips `WORLD_TERRAIN_IS_STUB = false`.

---

## 7. World Lab & Screenshot Verification

- Lab entry: `src/scene/world/world.lab.tsx` (auto-registered in `/lab` as id `world`).
- Query params: `/lab?lab=world&preset=<name>&tier=<high|medium|low>&tick=<int>`
- Fixed presets (`worldConfig.presets`):
  - `overview` (default tick 0)
  - `mid` (default tick 48)
  - `low-horizon` (default tick 64)
  - `far-out` (default tick 0)
  - `storm` (default tick 120)
  - `worm` (default tick 150)
- Run `npm run shots:world` (`scripts/world-shots.ts`) to capture all 6 presets into `docs/shots/<name>.png` and assert zero console/page errors.
