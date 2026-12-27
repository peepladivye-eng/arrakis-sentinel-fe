# Stream H Notes — Event Scene FX Components

Owned new files only:
- `src/config/fx.config.ts` (all tunable FX sizes, durations, opacities, speeds, geometry segments, theme color tokens, draw-call budget, pure state helpers)
- `src/config/copy/fx.en.ts` (all lab UI strings, auto-merged into `src/config/copy.ts`)
- `src/scene/fx/`
  - `types.ts`, `rng.ts`, `fixtures.ts`, `fxBuilders.ts`, `FxLabStage.tsx`, `index.ts`
  - `SpoofGlitch.tsx` (2 draw calls; 0 when `flagged === false`)
  - `LedgerTamperPulse.tsx` (2 draw calls; 0 when `progress` outside `(0, 1)`)
  - `FraudRingLinks.tsx` (2 `InstancedMesh` draw calls for any link count; 0 when empty)
  - `QuarantineDome.tsx` (2 draw calls; 0 when `progress` outside `(0, 1)`)
  - `RescueBeacon.tsx` (3 draw calls; 0 when `progress` outside `(0, 1)`)
  - Lab pages: `fxShowcase.lab.tsx`, `spoofGlitch.lab.tsx`, `ledgerTamperPulse.lab.tsx`, `fraudRingLinks.lab.tsx`, `quarantineDome.lab.tsx`, `rescueBeacon.lab.tsx`
- `src/tests/fx.test.ts`

## Draw-Call Budget
- Combined active FX set: `2 + 2 + 2 + 2 + 3 = 11` draw calls (`<= 12` budget).
- `FraudRingLinks` uses 2 `InstancedMesh`es (`lineMesh` + `beadMesh`) so draw calls remain constant regardless of link count.
- Verified against real Three.js object trees in `src/tests/fx.test.ts`.

## Integration Notes for `src/connect/`
All components are strictly presentational, never import the store or `Snapshot`, and accept world-space `[x, y, z]` coordinates:
- `<SpoofGlitch position={[x, y, z]} intensity={0..1} flagged={boolean} reducedMotion? />`
- `<LedgerTamperPulse position={[x, y, z]} progress={0..1} reducedMotion? />`
- `<FraudRingLinks links={[{ from: [x, y, z], to: [x, y, z], strength: 0..1 }]} reducedMotion? />`
- `<QuarantineDome position={[x, y, z]} radius={number} progress={0..1} reducedMotion? />`
- `<RescueBeacon from={[x, y, z]} to={[x, y, z]} progress={0..1} reducedMotion? />`

None of these duplicate the existing Stream C overlays (`Thumpers`, `Storms`, `WormRipple`, `RiskOverlay`, `HotspotMarkers`).
