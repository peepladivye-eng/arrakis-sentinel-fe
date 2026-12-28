# W2 Atmosphere Lane Notes

## Draw-call budget

| Component | Draw calls |
|---|---|
| SkyDome mesh | 1 |
| Sun proxy mesh | 1 |
| WeatherDust InstancedMesh (active storm only) | 1 |
| WorldPost EffectComposer passes | ≤ 2 (varies by tier) |
| **W2 total** | **3–4** |

Measured against the bench:calls budget of 150 draw calls. W2 contributes at most 4 calls, well within budget headroom for W1 terrain and W3/W4 entities.

---

## Deliverable summary

### 1. SkyDome (`src/scene/world/sky/SkyDome.tsx`)

Procedural analytic sky rendered on a `SphereGeometry` with `BackSide`. The shader models:
- Rayleigh-style gradient from zenith (`scene.sky.zenith`) to horizon (`scene.sky.horizon`)
- Mie forward-scattering halo around the low sun
- HDR sun disc + wide glow attenuated by storm dust
- Horizon haze blended to match the active fog colour (same formula as `applyWorldFog`)

PMREM env map is baked from the sky shader via `createEnvironmentMap` and assigned to `scene.environment` for ambient lighting and PBR reflections. Rebaking is gated by `worldConfig.sky.envMapSunAngle/WeatherThreshold` — never per-frame on steady state.

### 2. applyWorldFog (`src/scene/world/atmosphere/applyWorldFog.ts`)

Shared fog helper patching any Three.js `Mesh*Material` via `onBeforeCompile`:

- **Height-exponential** term: density falls off with the average of world-Y and camera-Y above `fog.heightBase`.
- **Distance** term: standard extinction integral.
- **Mie in-scatter** lobe (Henyey-Greenstein): adds sun colour when looking toward the sun; controlled by `fog.inScatterG` and `fog.inScatterStrength`. On medium quality only in-scatter is active; on high, wind-advected noise is added.
- **Storm field density**: samples the 64×64 `DataTexture` by world XZ, multiplied into effective density. Texture is updated lazily (only when `weather.stormField` reference changes).
- **Legacy fogExp2 disabled**: when `worldConfig.enabled` is true, `scene.fog` is set to null, preventing the legacy `fogExp2` from darkening the far-out shot.

Horizon colour is computed by `computeHorizonFogColor` (lerp sky horizon → fog storm colour driven by `density01`), matching SkyDome identically.

### 3. WeatherDust (`src/scene/world/atmosphere/WeatherDust.tsx`)

Instanced storm-wall sheets using a single `InstancedMesh`. `extractStormWallSegments` fans `worldConfig.dust.wallCount` sheets across the leading arc of the active storm front, with `worldConfig.dust.layerCount` layers per sheet for parallax depth. Sheet positions and intensities are recomputed only when `weather.stormField` reference changes (zero-alloc per frame on steady state).

**How to retire the legacy Storms overlay** (`src/scene/overlays/Storms.tsx`):

1. When `worldConfig.enabled` is true and `WeatherDust` is mounted, the legacy `Storms` overlay is redundant and visually doubles up on storm effects.
2. The W4 entities lane owns `src/scene/overlays/`. To retire `Storms.tsx`, W4 should add a `shouldRenderLegacyStorms(worldEnabled)` gate (similar to `shouldRenderLegacyTerrain`) in `World.tsx` and remove `<Storms>` from `SentinelSceneRoot` once `worldConfig.enabled` is true.
3. Until W4 makes that change, both coexist without conflict: `WeatherDust` renders at `renderOrder = 12` and skips `fog` patching via `userData.skipWorldFog = true`, so the legacy overlay is unaffected.

### 4. WorldPost (`src/scene/world/post/WorldPost.tsx`)

pmndrs `postprocessing` stack via `@react-three/postprocessing`:

| Effect | High | Medium | Low |
|---|---|---|---|
| SSAO | ✓ | — | — |
| GodRays (sun proxy) | ✓ | — | — |
| Bloom | ✓ | ✓ | — |
| SMAA | ✓ | ✓ | — |
| Vignette | ✓ | ✓ | — |
| ACES Filmic ToneMapping | ✓ | ✓ | ✓ |

`gl.toneMapping = NoToneMapping` is enforced before the EffectComposer runs. The `ToneMappingEffect` (ACES Filmic) is always the **final** pass in the pipeline, operating on a linear HDR `HalfFloatType` buffer. Exposure drifts up slightly during dense storms via per-frame ref mutation (no React re-render, F9).

### 5. Linear colour workflow

**Pipeline** (see `src/scene/world/sky/colorSpace.ts`):

1. Design tokens in `src/theme/tokens.json` are authored in sRGB hex (`#RRGGBB`).
2. `Color.set(hex)` with `ColorManagement.enabled = true` (Three.js ≥ r152 default) automatically converts sRGB → Linear-sRGB.
3. Custom GLSL `ShaderMaterial` uniforms receive linear-sRGB `vec3` values.
4. Scene render happens in linear space into the `HalfFloatType` buffer.
5. `ToneMappingEffect` (ACES Filmic) + `OutputPass` applies the single sRGB transfer to the canvas.

No manual `convertSRGBToLinear()` calls are needed in normal use; the fallback guard in `tokenHexToLinearColor` only activates when `ColorManagement.enabled = false` (non-default environments).

---

## Notes for other lanes

**W1 terrain**: `applyWorldFog` patches `MeshStandardMaterial` and `MeshPhysicalMaterial` automatically via scene traversal. No action needed in W1.

**W3 sand**: `applyWorldFog` skips any material with `userData.skipWorldFog = true`. Sand FX materials that should not receive the fog model should set that flag.

**W4 entities / overlays**: Same `skipWorldFog` escape hatch for any overlay that manages its own depth blending. For `Storms.tsx` retirement, see section 3 above.

---

## Open items / BLOCKERS

None. All five deliverables are implemented and passing `npm run check`.
