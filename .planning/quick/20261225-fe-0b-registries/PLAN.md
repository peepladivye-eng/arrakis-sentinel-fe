---
quick_task: fe-0b-registries
date: 2026-12-25
status: in-progress
---

# Quick Task FE-0b: Conflict-free Registries and Stream Rules

## Objective
Replace static central registries with Vite `import.meta.glob` discovery across panels, `/kit`, `/lab`, copy, icons, and configs; add `src/connect/README.md`; append rules S1–S5 to `AGENTS.md`; and add unit tests confirming complete panel collection and duplicate-free copy merging.

## Tasks
1. Create `src/connect/README.md` and append S1–S5 to `AGENTS.md`.
2. Move panels into `src/ui/panels/core/<id>/` and `src/ui/panels/extra/<id>/` with `panel.meta.ts` (`{ id, component, allowedRegions }`); convert `src/layout/PanelRegistry.ts` to `import.meta.glob`.
3. Move strings to `src/config/copy/shell.en.ts` and merge `src/config/copy/*.en.ts` in `src/config/copy.ts` via glob with duplicate-key detection.
4. Add `src/icons/svg/*.svg` and collect them in `src/icons/registry.ts` via `?raw` glob into React SVG components; update `Badge` and `IconButton`.
5. Compose `src/config/*.config.ts` in `src/config/index.ts` via glob.
6. Update `/kit` (`src/kit/KitPage.tsx`) to collect `src/**/*.kit.tsx` via glob; add `src/ui/primitives/primitives.kit.tsx`.
7. Add dev-only `/lab` (`src/lab/LabPage.tsx`) collecting `src/**/*.lab.tsx` via glob; add `src/scene/placeholder.lab.tsx`; wire `/lab` in `src/app/App.tsx`.
8. Add tests for `PanelRegistry`, copy duplicate check, kit/lab/icon globs; run `npm run check` and `npm run build`; commit atomically and update `STATE.md`.
