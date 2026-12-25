# Arrakis Sentinel Frontend (`arrakis-sentinel-fe`)

## What This Is

A standalone, token-driven 3D command-center client for Arrakis Sentinel running strictly on seeded mock data (no backend). Every visual concern — design tokens, layout regions, scene settings, copy strings, icons, and key bindings — lives in data files so an approved design lands as data edits without touching component code.

## Core Value

Render snapshots cleanly in a zero-business-logic, token-driven 3D shell with strict static enforcement of design tokens, layout configuration, and data contract rules.

## Requirements

### Validated

(None yet — ship Phase 1 to validate)

### Active

- [ ] Project scaffold at repository root (`arrakis-sentinel-fe`) with Vite, React, TypeScript strict, Tailwind, ESLint, Prettier, vitest, `@testing-library/react`, Playwright, and self-hosted `@fontsource` fonts
- [ ] All runtime deps from specification installed and pinned (`three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `zustand`, `framer-motion`, `d3-scale`, `d3-shape`, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`, `@fontsource/instrument-serif`)
- [ ] Required `src/` folder structure (`app`, `api`, `scene`, `ui/primitives`, `ui/panels`, `layout`, `theme`, `styles`, `config`, `icons`, `mock`, `kit`, `tests`)
- [ ] `src/theme/tokens.json` with all PLAN.md section 7 tokens, plus `scripts/build-tokens.ts` generating `src/styles/tokens.css` and `src/theme/theme.ts` on `predev`/`prebuild` with drift test
- [ ] `tailwind.config.ts` reading `tokens.json`; ESLint + vitest enforcing no hex/`rgb()`/`hsl()` literals outside `src/theme` and generated files
- [ ] Data-driven layout (`layout.config.ts`, `roles.config.ts`, `PanelRegistry.ts`) and `<Shell role>` rendering placeholder panels purely from config
- [ ] UI primitives (`Panel`, `Stat`, `Badge`, `Chip`, `Whisker`, `Sparkline`, `Gauge`, `Kbd`, `IconButton`) styled only from tokens, plus dev-only `/kit` showcase route
- [ ] Full-screen R3F canvas with a flat plane colored from `theme`
- [ ] Minimal mock clock (`src/mock/makeMockTape.ts`) advancing a tick every 250 ms; top bar displays `MOCK DATA` and the tick
- [ ] `src/config/runtime.config.ts`, `package.json` scripts (`dev`, `build`, `check`, `tokens`, `bench:calls`), and GitHub Actions CI workflow
- [ ] `docs/CONTRACT.md` documenting Snapshot fields (PLAN.md 5 and 5.1), grid encoding, tape format, and `contract_version` major-version rejection rule

### Out of Scope

- Data sources (live WebSocket, tape loader/decompression) — deferred to later phases
- Custom GLSL shaders, terrain mesh, weather, entities, routes, post-processing effects — deferred to later phases
- Real feature panels or business logic — deferred to later phases; client renders snapshots only
- Backend service or network calls at runtime — standalone mock-only frontend

## Context

- Specification sources: `AGENTS.md` (rules F1–F15) and `docs/PLAN.md` sections 5, 5.1, and 7.
- If `AGENTS.md` and prompt disagree, `AGENTS.md` wins. Any spec/code conflict goes into `docs/BLOCKERS.md`.
- Current branch: `phase/0-fe-scaffold` (stay on current branch, no auto-branching).
- Extra dependencies beyond those named in the task must be recorded with rationale in `docs/DEPENDENCIES.md`.

## Constraints

- **Design Tokens (F1)**: No hex, `rgb()`, or `hsl()` literals outside `src/theme` and generated files.
- **Layout & Primitives (F2–F3)**: Layout is data; panels are built only from `src/ui/primitives`.
- **Data Files (F4–F6)**: Scene values, copy, icons, and key bindings live in config/registry files.
- **Pure Client (F7–F8)**: No business logic in client; `Snapshot` imported only from `src/api/types.ts`.
- **Performance (F9)**: Scene state read inside `useFrame` via refs; no React re-render per frame.
- **Quality (F10)**: TypeScript strict, no `any`. `npm run check` (tsc, eslint, vitest) must pass.
- **Honesty & Offline (F11, F15)**: Label mock data visibly; self-hosted fonts; zero runtime CDN calls.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Single-phase roadmap (`Phase 1: Scaffold`) | Scope strictly limited to the frontend scaffold; later phases added when reached | — Pending |
| Node 24 native TS execution for `scripts/build-tokens.ts` | Avoids adding `tsx` dependency; satisfies F12 dependency discipline | — Pending |
| Tailwind v3 with `tailwind.config.ts` | Matches explicit Requirement 3 (`tailwind.config.ts reads tokens.json`) cleanly | — Pending |
| Flat `src/styles/tokens.css` excluded from color literal scan | Generated from `src/theme/tokens.json` per F1 ("outside src/theme and generated files") | — Pending |
| Stub `src/api/types.ts` with `Snapshot` contract types | Enforces F8 without implementing data sources or backend logic | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority
3. Audit Out of Scope — reasons still valid
4. Update Context with current state

---
*Last updated: 2026-12-25 after initialization*
