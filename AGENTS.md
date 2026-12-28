\# AGENTS.md - Arrakis Sentinel frontend (standalone)



Mission: build the Arrakis Sentinel client described in docs/PLAN.md sections 5, 5.1, 7

and 8. This project runs on mock data only. There is no backend. The data layer is

built against the Snapshot shape in PLAN.md, so a real backend can be plugged in later.

If code and PLAN.md disagree, write the conflict to docs/BLOCKERS.md, take the simplest

option consistent with PLAN.md, and continue.



Rules

F1.  No hex, rgb() or hsl() literal outside src/theme and generated files. All colours,

&#x20;    sizes, radii, durations and fonts come from src/theme/tokens.json.

F2.  Layout is data: src/layout/layout.config.ts and roles.config.ts. Never position a

&#x20;    panel in component code.

F3.  Panels are built only from src/ui/primitives. A new visual pattern becomes a

&#x20;    primitive first.

F4.  Scene values live in src/scene/scene.config.ts and src/config/quality.config.ts.

&#x20;    Entity looks are looked up by entity kind, never by hard-coded names.

F5.  Strings live in src/config/copy.en.ts. Entity labels come from snapshot.preset aliases.

F6.  Icons come from src/icons/registry.ts. Key bindings from src/config/keymap.config.ts.

F7.  The client holds no business logic. It renders snapshots.

F8.  Import the Snapshot type only from src/api/types.ts.

F9.  Scene state is read inside useFrame through refs. No React re-render per frame.

F10. TypeScript strict, no `any`. Run `npm run check` (tsc, eslint, vitest) before

&#x20;    declaring any task done and report the result.

F11. Mock data is labelled as mock in the UI. Never present generated numbers as results.

F12. Dependencies: only those named in the task. Anything else needs a reasoned line in

&#x20;    docs/DEPENDENCIES.md.

F13. Original code only. Do not copy code from other projects.

F14. Small commits, Conventional Commits, one concern per commit.

F15. No CDN calls at runtime. Fonts and assets are self-hosted.

Stream rules
S1.  Stay inside your owned folders; notes for others go in docs/<stream>-NOTES.md.
S2.  Presentational components take typed props with their own local types. They never
     import the store or Snapshot. Only src/connect/ does.
S3.  Register with panel.meta.ts, *.kit.tsx, *.lab.tsx, copy/*.en.ts and icons/svg/
     files. Never edit a shared registry.
S4.  Every component ships with a kit or lab entry that uses seeded fixtures, no
     Math.random.
S5.  Done means npm run check passes plus the stream's own tests.

Lanes
Work is split across six non-overlapping lanes: terrain, atmosphere, sand-fx, entities,
app, and ui. Charters, land order, and worktree reuse live in `.lanes/` (start with
`.lanes/README.md`). Never run an agent chat in the primary project folder; it stays on
`main` and is only used for landing with `scripts/dev/land.ps1`. Sync reused worktrees
from local `main` with `scripts/dev/sync-lane.ps1`.


