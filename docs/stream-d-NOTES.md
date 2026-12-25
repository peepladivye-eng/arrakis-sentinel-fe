# Stream D Integration Notes (Core Panels)

## Owned Paths Modified
- `src/ui/panels/core/**`
- `src/config/copy/core.en.ts`

## Duplicate Panel ID Notice: `entity-card`
`src/ui/panels/extra/entity-card/panel.meta.ts` already registers `id = 'entity-card'` in the existing repository scaffold. Because `PanelRegistry` rejects duplicate panel IDs and Stream Rule S1 forbids editing outside owned folders, `src/ui/panels/core/entity-card/` ships `EntityCard.tsx`, `EntityCard.fixtures.ts`, and `EntityCard.kit.tsx` **without** a competing `panel.meta.ts`.

To wire the Stream D `EntityCard` into the Shell/overlay, either:
1. Point `src/ui/panels/extra/entity-card/panel.meta.ts` at `EntityCard` from `src/ui/panels/core`, or
2. Connect it via `src/connect/` once Stream A's store adapter lands.

## Connecting to Live / Tape Snapshots (`src/connect/`)
All seven panels are purely presentational with local prop types and zero store/`Snapshot` imports (S2):
- `TopBar` (`src/ui/panels/core/top-bar/TopBar.tsx`)
- `ThreatPanel` (`src/ui/panels/core/threat-oracle/ThreatPanel.tsx`)
- `WaterPanel` (`src/ui/panels/core/water-ledger/WaterPanel.tsx`)
- `IntegrityPanel` (`src/ui/panels/core/integrity/IntegrityPanel.tsx`)
- `Timeline` (`src/ui/panels/core/timeline/Timeline.tsx`)
- `EventDock` (`src/ui/panels/core/event-dock/EventDock.tsx`)
- `EntityCard` (`src/ui/panels/core/entity-card/EntityCard.tsx`)

The `panel.meta.ts` files currently adapt seeded fixtures (`isMock: true`) so the Shell renders live-looking mock data immediately until `src/connect/` replaces them with store-bound wrappers.

## Minor Primitive Enhancements Suggested (Not Edited — Outside Ownership)
- `Timeline` currently renders its forecast-versus-actual dual-series lane using `d3-scale` + `d3-shape` and CSS vars (`--spice`, `--water`, `--text`) directly because `Sparkline` supports only a single series. Consider adding a `DualSparkline` or `ComparisonLane` primitive in `src/ui/primitives/`.
- `Timeline` step-back / step-forward controls reuse existing icons (`close` / `activity`) from `src/icons/svg/` to avoid editing outside owned paths. Adding `step-back.svg` and `step-forward.svg` icons in `src/icons/svg/` is recommended.
- `EventDock` wraps `IconButton` inside `Gauge` for the cooldown ring. A dedicated `CooldownRingButton` primitive could simplify layout if reused elsewhere.

## Test Discovery Note
Root `vite.config.ts` limits `test.include` to `src/tests/**/*.test.{ts,tsx}`. Stream D's tests stay inside the owned folder at `src/ui/panels/core/__tests__/core-panels.test.tsx` with a local config at `src/ui/panels/core/vitest.config.ts`. Run them via:

```bash
npx vitest run --config src/ui/panels/core/vitest.config.ts
```

When integrating streams, consider widening `vite.config.ts` `test.include` to `['src/**/*.test.{ts,tsx}']`.

## Keymap Bindings Read
All shortcut labels are pulled dynamically from `src/config/keymap.config.ts` via `src/ui/panels/core/shared/keymap.ts`:
- `togglePlay`, `speed1x`, `speed2x`, `speed4x`, `speed8x`, `stepBack`, `stepForward`, `cyclePolicy`
- `injectStorm`, `injectWorm`, `injectFraud`, `injectSpoof`, `injectTamper`
