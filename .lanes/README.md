# Arrakis Sentinel Lanes

Six non-overlapping lanes let parallel agents work in separate worktrees without stepping on each other. Every lane charter lives under `.lanes/<lane>.md`.

> **Primary project folder rule:** The primary project folder always stays on `main` and is the **only** landing place. **No agent chat ever runs in it.**

## The Six Lanes (in land order)

| Order | Lane | Charter | Owned folders / files |
| --- | --- | --- | --- |
| 1 | `terrain` | [terrain.md](terrain.md) | `src/scene/world/terrain`, `src/scene/world/material` |
| 2 | `atmosphere` | [atmosphere.md](atmosphere.md) | `src/scene/world/sky`, `src/scene/world/atmosphere`, `src/scene/world/post` |
| 3 | `sand-fx` | [sand-fx.md](sand-fx.md) | `src/scene/world/sand`, `src/scene/fx` |
| 4 | `entities` | [entities.md](entities.md) | `src/scene/entities`, `src/scene/overlays` (not `Storms.tsx`) |
| 5 | `app` | [app.md](app.md) | `src/connect`, `src/app`, `src/tour`, `src/scene/camera/director`, `public`, `vite.config.ts`, `scripts/dev` |
| 6 | `ui` | [ui.md](ui.md) | `src/ui`, `src/layout/layout.config.ts`, `src/layout/roles.config.ts`, `src/config/copy`, `src/theme`, `scripts/design-sync`, `src/icons` |

Planned paths not yet in the repo (`src/config/presets`, `scripts/contract`) are noted in [app.md](app.md). Shared W0 files (`src/scene/world/types.ts`, `src/scene/world/World.tsx`, `src/config/quality.config.ts`, `src/connect/scene/worldAdapter.ts`) and `src/scene/overlays/Storms.tsx` are guarded outside lane edits.

## How to Give a Task

1. Open (or reuse) a dedicated lane worktree — never the primary project folder.
2. Start the prompt with:
   > Read `.lanes/<lane>.md`, `AGENTS.md` and `docs/WORLD_CONTRACT.md`, then do the task.
3. Require the lane's **Definition of Done** (`npm run check`, `bench:calls <= 150`, task tests) and its **Reporting Format** (branch name, worktree path, `git log --oneline -6`, `git status`, check result with test count).

## How to Reuse a Worktree

In Antigravity, select the lane's existing entry under **Previous Worktrees** instead of creating a new worktree or branch. Before starting the next task in that reused worktree, sync it with local `main`:

```powershell
.\scripts\dev\sync-lane.ps1
```

(Pass `-DryRun` to preview commands without modifying the worktree.)

## Landing Order & Merging

Land finished lane branches into `main` from the **primary project folder** in this order:

1. `terrain`
2. `atmosphere`
3. `sand-fx`
4. `entities`
5. `app`
6. `ui`

Run from the primary project folder (must be on `main` with a clean working tree):

```powershell
.\scripts\dev\land.ps1 -Branch <lane-branch>
```

Pass `-DryRun` to print commands only. Neither script creates extra worktrees (no `"integrate"` worktree), fetches, aborts, resets, or pushes. On merge conflict, both stop immediately and print `git status`, the conflicted files, and the conflict hunks.
