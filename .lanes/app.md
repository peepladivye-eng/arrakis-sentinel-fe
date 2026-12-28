# Lane: `app`

## Start a Task
Read this file, `AGENTS.md` and `docs/WORLD_CONTRACT.md`, then do the task.

## Owned Folders & Files
Verified against the repository tree:
- `src/connect`
- `src/app`
- `src/tour`
- `src/scene/camera/director`
- `public`
- `vite.config.ts` (repo root; verified from task shorthand `vite config`)
- `scripts/dev` (created for `land.ps1` and `sync-lane.ps1`)

> Planned paths checked and **not present in the repo yet** (do not assume they exist):
> - `src/config/presets` — does not exist on disk (world camera presets currently live inside `src/config/world.config.ts`; backend YAML presets belong under `config/presets/` per `docs/PLAN.md`).
> - `scripts/contract` — does not exist on disk.

## Must Never Edit
- `src/scene/world/terrain`, `src/scene/world/material` (`terrain` lane)
- `src/scene/world/sky`, `src/scene/world/atmosphere`, `src/scene/world/post` (`atmosphere` lane)
- `src/scene/world/sand`, `src/scene/fx` (`sand-fx` lane)
- `src/scene/entities`, `src/scene/overlays` (`entities` lane; `Storms.tsx` excluded there too)
- `src/ui`, `src/layout/layout.config.ts`, `src/layout/roles.config.ts`, `src/config/copy`, `src/theme`, `scripts/design-sync`, `src/icons` (`ui` lane)
- Shared contract files (W0): `src/scene/world/types.ts`, `src/scene/world/World.tsx`, `src/config/quality.config.ts` (note: `src/connect/scene/worldAdapter.ts` is owned by W0 contract — coordinate cross-lane changes via `docs/BLOCKERS.md`)
- Legacy fallback: `src/scene/terrain/`, `src/scene/post/` (keep untouched)

## Shared Rules Checklist (`AGENTS.md`)
- [ ] **F1** No hex, `rgb()` or `hsl()` literals outside `src/theme` and generated files; use `src/theme/tokens.json`.
- [ ] **F2** Layout is data (`src/layout/layout.config.ts`, `src/layout/roles.config.ts`); never position panels in component code.
- [ ] **F3** Panels use `src/ui/primitives` only.
- [ ] **F4** Scene values live in `src/scene/scene.config.ts`, `src/config/quality.config.ts`, or `src/config/world.config.ts`; look up by kind, never hard-coded names.
- [ ] **F5** Strings live in `src/config/copy/*.en.ts`; entity labels come from `snapshot.preset` aliases.
- [ ] **F6** Icons come from `src/icons/registry.ts`; key bindings from `src/config/keymap.config.ts`.
- [ ] **F7** No business logic in the client; render snapshots.
- [ ] **F8** Import `Snapshot` only from `src/api/types.ts`.
- [ ] **F9** Read scene state inside `useFrame` through refs; zero React re-renders per frame.
- [ ] **F10** TypeScript strict, no `any`. Run `npm run check` (`tsc`, `eslint`, `vitest`) before declaring done.
- [ ] **F11** Label mock data as mock; never present generated numbers as results.
- [ ] **F12** Only dependencies named in the task; otherwise log in `docs/DEPENDENCIES.md`.
- [ ] **F13** Original code only.
- [ ] **F14** Small commits, Conventional Commits, one concern per commit.
- [ ] **F15** No runtime CDN calls; self-host fonts and assets.
- [ ] **S1** Stay inside owned folders; put cross-lane notes in `docs/app-NOTES.md` (contract requests in `docs/BLOCKERS.md`).
- [ ] **S2** Presentational components take typed local props; never import store or `Snapshot` (only `src/connect/` does).
- [ ] **S3** Register via `panel.meta.ts`, `*.kit.tsx`, `*.lab.tsx`, `copy/*.en.ts`, `icons/svg/`; never edit a shared registry.
- [ ] **S4** Every component ships with a kit or lab entry using seeded fixtures (no `Math.random`).
- [ ] **S5** Done means `npm run check` passes plus this lane's own tests.

## Shared Files — Add Your Own Section Only
- `src/config/world.config.ts` sections (`enabled`, `useLegacyTerrain`, `region`, `dunes`, `detailAmp`, `sun`, `wind`, `weather`, `disturbance`, `camera`, `markers`, `exposure`, `tiers`, `presets`) — **add your own section only**; do not rename or alter other lanes' fields (put contract changes in `docs/BLOCKERS.md`).
- `package.json` scripts (`tokens`, `design:tokens`, `design:icons`, `dev`, `build`, `preview`, `check`, `bench:calls`, `shots:world`, `tapes:mock`, `budgets`, `format`, `test:e2e`) — **add your own section only** (new lane script line if needed); do not modify existing scripts.
- Registries & tests (`src/tests/registries.test.ts`, `src/layout/PanelRegistry.ts`, `src/config/index.ts`, `src/config/copy.ts`, `src/icons/registry.ts`, `src/kit/kitRegistry.ts`, `src/lab/labRegistry.ts`) — auto-discovered by glob; do not edit shared registries. Add your own `*.lab.tsx`, `*.kit.tsx`, or `*.test.ts(x)` instead.

## Definition of Done
- `npm run check` passes (`tsc --noEmit`, `eslint .`, `vitest run`).
- `npm run bench:calls` passes with draw calls `<= 150`.
- All tests listed with the task pass.
- No files modified outside owned folders (except additive entries under the shared-file rule above).

## Reporting Format
Include in the final reply:
- Branch name (`git branch --show-current`)
- Worktree path (`pwd`)
- `git log --oneline -6`
- `git status`
- `npm run check` result with test count (and `bench:calls` draw call count + task-specific test results)
