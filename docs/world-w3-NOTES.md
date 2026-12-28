# W3 Notes — Sand Dynamics for Worms and Impacts

Branch: `sand_dynamics_worms_impacts`  
Owned folders: `src/scene/world/sand`, `src/scene/fx`, `src/tests/sand-dynamics.test.ts`, additive sections `worldConfig.sand` (`src/config/world.config.ts`) and `fxConfig.sandFx` (`src/config/fx.config.ts`).

## What Landed
1. **`applySandDisturbance` (`src/scene/world/sand/applySandDisturbance.ts`)**
   - Chains cleanly onto any existing `material.onBeforeCompile` / `customProgramCacheKey` hook (so W1's `WorldTerrain` can attach it without overwriting its own shader).
   - Shared GLSL chunk `SAND_DISTURBANCE_GLSL_CHUNK` displaces vertex height along world `+Y` and perturbs fragment normals via finite differences (`worldConfig.sand.normalEpsilon`).
   - Uniform array size is fixed at `worldConfig.disturbance.maxSources` (`32`), loop count is strictly bounded by `MAX_SAND_DISTURBANCES` with per-source distance early-out (`distSq >= posRad.w`).
   - Soft-clamped height (`sandSoftClamp`) guarantees aggregate height stays strictly inside `(-maxHeight, +maxHeight)` with zero spikes.
   - Kind behaviors:
     - `worm` (code 0): travelling mound ridge + flowing crater ring + cascading side waves.
     - `thumper` (code 1): concentric damped radial ripple rings.
     - `vehicle` (code 2): faint dual-track wake groove behind tracked heading.
     - `storm` (code 3): none (skipped during packing and early-returned in GLSL).
   - Zero per-frame heap allocations in `update()` via pre-allocated `Vector4[]` arrays and `SandHeadingTracker`.

2. **`SandGrains` (`src/scene/world/sand/SandGrains.tsx`)**
   - GPU-instanced ballistic particles (`OctahedronGeometry`, **1 draw call**; 0 when no worm/thumper sources active).
   - Vertex shader computes positions purely from per-instance `aSeed`, `aOrigin`, `aSpawn`, `uGravity`, `uWindDir`, `uWindSpeed`, and config speeds/sizes.
   - Counts per tier mirrored from `qualityConfig[tier].particles` via `worldConfig.sand.tiers[tier].grainCount` (`4000 / 1500 / 400`).

3. **`DustPlume` (`src/scene/world/sand/DustPlume.tsx`)**
   - GPU-instanced camera-facing soft noise sprites (`PlaneGeometry`, **1 draw call**; 0 when inactive).
   - Lit by sun direction/intensity (`theme.scene.sky.*`, `theme.scene.rim.dust`) and faded by atmospheric fog (`theme.scene.fog.*`, `env.weather.density01`, `env.weather.visibilityM`).
   - Calls W2's `applyWorldFog({ scene, envRef, qualityTier, material })` hook; keeps a local shader fog fallback until W2 replaces the stub (marked with `TODO(W2)`).

4. **`TremorRidge` (`src/scene/world/sand/TremorRidge.tsx`)**
   - GPU-instanced moving mound + animated chevron crest streaks (**1 draw call** for up to `worldConfig.sand.maxRidges` worms; 0 when no worm sources active).
   - Driven solely by `kind === 'worm'` sources in `disturbanceRef`.

5. **Lab Page (`src/scene/world/sand/sand.lab.tsx`)**
   - Auto-registered in `/lab?lab=sand`.
   - Seeded worm path, pulsing thumpers, vehicle wake, and storm entry (showing storm = none).
   - Includes progress slider, Play/Pause, Reset, Reduced Motion, Quality Tier toggles, live draw-call readout, and `window.__ARRAKIS_SAND_LAB__` readiness state.

6. **FX Integration**
   - Reuses `createFxSeededRng` from `src/scene/fx/rng.ts` for all deterministic seeds and fixtures (zero duplicated PRNG code).
   - Reuses `countThreeDrawCalls` and `disposeObject3DTree` from `src/scene/fx/fxBuilders.ts` in tests.
   - Reuses `fxCopy` strings in `sand.lab.tsx` (no edits to `src/config/copy/`).
   - Added `fxConfig.sandFx` section documenting the separate 3-draw-call sand FX budget without touching existing Lane H FX effects.

## Cross-Lane Integration Notes
- **W1 (`terrain`)**: call `applySandDisturbance({ material, disturbanceRef, envRef, qualityTier })` on the terrain material and invoke `handle.update(disturbanceRef.current, env.timeSec)` inside `useFrame`. No edits needed in `src/scene/world/sand/`.
- **W2 (`atmosphere`)**: once `applyWorldFog` injects GLSL fog into custom `ShaderMaterial`s, remove the local fog mix in `DustPlume`/`TremorRidge` (`TODO(W2)` comment marks the exact spot).
- **W0 / `World.tsx`**: when ready to mount live sand dynamics into the main scene, add `<TremorRidge />`, `<SandGrains />`, and `<DustPlume />` inside `World.tsx` passing `disturbanceRef`, `envRef`, `qualityTier`, and optional `sampleWorldHeight`. Total added cost is `<= 3` draw calls (0 when idle).
