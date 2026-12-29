# W1 Terrain Lane Notes

## Draw-Call Cost

| Tier   | Terrain Draw Calls | Notes                              |
|--------|--------------------|------------------------------------|
| high   | 6                  | 6 clipmap rings × 1 draw call each |
| medium | 5                  | 5 clipmap rings × 1 draw call each |
| low    | 4                  | 4 clipmap rings × 1 draw call each |

All within the ≤ 150 global draw-call budget (see `src/config/quality.config.ts` → `drawCallBudget = 150`).

## Triangle Budget

At tier `high` (64-segment, 6-ring, ringScale 2 clipmap):

- Total triangles: well below the legacy `~260k` target and under `100k` as required.
- Computed by `computeClipmapStats(worldConfig.tiers.high.clipmap)`.

## Implementation Summary

### Deliverable 1 — Endless Clipmap Geometry
`src/scene/world/terrain/clipmap.ts`
- N concentric rings (config: 6/5/4 per tier), each ring doubles spacing (`ringScale: 2`).
- Ring centers snapped to integer multiples of their own world-space spacing — no swimming.
- Geomorphing via `aMorphRadius` attribute: smoothstep blend [geomorphStart, geomorphEnd] inside the vertex shader toward the parent ring's triangulated surface.
- Outer and inner perimeter skirts (dropped below surface by `skirtDepthFactor × spacing`) eliminate sub-pixel cracks.
- One `Mesh` per ring → one draw call per ring.

### Deliverable 2 — Height Function
`src/scene/world/terrain/heightfield.ts` + GLSL `HEIGHTFIELD_GLSL`
- Domain-warped ridged fBM (4 octaves, lacunarity 2.05, gain 0.48).
- Wind-aligned asymmetric dune wave (gentle windward power 0.72, steep slip face power 2.35, crest bias 0.68).
- Secondary cross-dunes for erg macro-relief.
- Crest ripple detail strictly bounded in `[-detailAmp, +detailAmp]`.
- Sparse rock outcrops from cellular (Worley) noise.
- Smoothstep blend band (width 10 units) blending tape bicubic grid into procedural field with matched mean and amplitude (`ProceduralMatchStats`).
- Zero `Math.random()`: all seeded via `worldConfig.terrain.defaultSeed`.

### Deliverable 3 — Sand Material
`src/scene/world/material/createSandMaterial.ts`, `bakeSandMaps.ts`
- `MeshPhysicalMaterial` + `onBeforeCompile` keeping Three.js lights, shadow maps, fog.
- Startup bake into two 512×512 mipmapped anisotropic render targets: tileable ripple normal map (RGBA), surface map (R=roughness var, G=cavity AO, B=glitter mask, A=packed mask).
- Analytic macro normals from finite-difference heightfield gradient.
- Roughness varies packed (0.68) vs loose (0.92) sand via baked packed mask.
- Sun glitter at grazing angles using baked glitter mask + Blinn-Phong specular spike.
- Wind-streaked crests advected along `wind.dir`.

### Deliverable 4 — Lighting
- Soft self-shadow: heightfield raymarch toward sun (16/8/2 steps per tier; off on low with N·L fallback). Penumbra from `min((rayH - terrainH) / t)`.
- Approximate SSS: wrap diffuse + warm terminator glow on thin dune crests.
- Sheen (`sheenStrength: 0.22`, `sheenRoughness: 0.72`).
- `applyRimFresnel` in `src/scene/world/material/applyRimFresnel.ts`: warm/cool grazing Fresnel on dune crests, sun-aligned back-lit warm tint vs cool front-lit.
- Entity shadow map received through Three.js standard shadow chunks (`receiveShadow = true`).

### Deliverable 5 — Stub Hooks
- `applyWorldFog` (W2 stub) called with `{ scene, envRef, qualityTier, material }`.
- `applySandDisturbance` (W3 stub) called with `{ material, disturbanceRef, envRef, qualityTier }`.
- Both `update()` and `dispose()` wired into the per-frame loop and cleanup.

### Deliverable 6 — Palette
- All colors from `theme.scene.sand.*` (trough, base, slope, crest, rock, rockHighlight) desaturated toward luminance via `desaturateThemeColor()`.
- Zero hex/rgb/hsl literals in lane-owned files (enforced by `arrakis/no-color-literals` ESLint rule and confirmed by the scan test).

### Deliverable 7 — Legacy Extraction
`src/scene/world/legacy.ts` owns `shouldRenderLegacyTerrain(useLegacyTerrain)`.
Removes the react-refresh lint warning that existed when this function was in `World.tsx`.
`WORLD_TERRAIN_IS_STUB = false` — legacy terrain no longer mounts by default.

### Deliverable 8 — Tests
`src/tests/world-terrain.test.ts` — 11 tests covering:
- Height-function determinism and seed isolation.
- Asymmetric dune slope assertion (slip face steeper than windward).
- Play-region seam continuity (max 0.75-unit step per 0.25-unit sample).
- `detailAmp` strict bound on crest ripple detail.
- Bicubic sampler correctness on constant field.
- Ring snapping and counts across all three tiers.
- Triangle count < 260k and < 100k at high tier.
- Geomorph continuity at ring borders (weight = 1.0 at outer edge, matched heights).
- `WORLD_TERRAIN_IS_STUB = false` and `shouldRenderLegacyTerrain` switch.
- Config validation (blendWidth, geomorphStart/End, roughness ordering, tier shadow flags, bakeResolution).
- Zero color literal scan of lane-owned files.

## Open / Cross-Lane Notes

- `applyWorldFog` and `applySandDisturbance` are wired but not implemented here (W2 and W3 respectively).
- Rim Fresnel uses `theme.scene.rim.*` tokens — no contract change needed.
- `worldConfig.terrain.*` section is fully owned by W1; no W0 contract fields were modified.
