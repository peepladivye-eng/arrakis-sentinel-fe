---
quick_task: fe-0b-registries
date: 2026-12-25
status: complete
---

# Quick Task FE-0b Summary: Conflict-free Registries and Stream Rules

Replaced central manual registries with Vite `import.meta.glob` auto-discovery so parallel streams can register panels, kit entries, lab scenes, copy files, SVG icons, and configs without editing shared registry files.

## Completed Items

1. `src/layout/PanelRegistry.ts` now discovers `../ui/panels/**/panel.meta.ts` (`{ id, component, allowedRegions }`), validates required exports, and rejects duplicate ids. Core panels moved to `src/ui/panels/core/<id>/` (`top-bar`, `threat-oracle`, `water-ledger`, `integrity`, `timeline`, `event-dock`); extra panels moved to `src/ui/panels/extra/<id>/` (`entity-card`, `impact`, `field-unit`, `action-log`).
2. `src/kit/kitRegistry.ts` + `src/kit/KitPage.tsx` collect `src/**/*.kit.tsx` via glob; added `src/ui/primitives/primitives.kit.tsx`.
3. `src/lab/labRegistry.ts` + `src/lab/LabPage.tsx` implement dev-only `/lab` route collecting `src/**/*.lab.tsx` via glob; added `src/scene/placeholder.lab.tsx` with deterministic seeded fixture (`seed: 2027`).
4. `src/config/copy.ts` merges `src/config/copy/*.en.ts` via glob with duplicate-key detection; moved existing copy into `src/config/copy/shell.en.ts`.
5. `src/icons/svg/*.svg` contains all 10 icons (`currentColor`, zero color literals); `src/icons/registry.ts` collects them via `?raw` glob into React components and exports `RegistryIcon` (no `vite-plugin-svgr` dependency added).
6. `src/config/index.ts` composes `src/config/*.config.ts` via glob alongside typed exports and `collectTypedConfigs`.
7. Created `src/connect/README.md` stating only `src/connect/` may import the store or `Snapshot` type into UI.
8. Appended stream rules S1–S5 to `AGENTS.md`.
9. Added `src/tests/registries.test.ts` (PanelRegistry completeness + duplicate guard, copy merge duplicate guard, icon SVG coverage, config glob, kit & lab globs) and extended `no-color-literals.test.ts` to scan `.svg` files.

## Verification

- `npm run check`: PASS (tsc clean, eslint 0 errors / 0 warnings, vitest 5/5 files, 15/15 tests passed)
- `npm run build`: PASS (`dist/` built in 1.34s)
