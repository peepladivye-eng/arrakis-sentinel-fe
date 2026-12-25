# Phase 1: Scaffold — Context

**Gathered:** 2026-12-25
**Status:** Ready for planning (auto-mode from user spec, AGENTS.md, and docs/PLAN.md)

<domain>
## Phase Boundary

Deliver the standalone `arrakis-sentinel-fe` scaffold at repository root with:
- Full tooling stack (Vite, React, TypeScript strict, Tailwind, ESLint, Prettier, vitest, `@testing-library/react`, Playwright)
- All specified runtime deps and self-hosted `@fontsource` fonts
- Required `src/` directories
- Token pipeline (`tokens.json` -> `scripts/build-tokens.ts` -> `tokens.css` & `theme.ts`) + drift test
- Tailwind token binding + ESLint and vitest color literal guards
- Data-driven layout (`layout.config.ts`, `roles.config.ts`, `PanelRegistry.ts`, `<Shell role>`)
- All 9 UI primitives + dev-only `/kit` showcase route
- Full-screen flat R3F plane colored from `theme`
- Minimal 250 ms mock clock (`makeMockTape.ts`) with top bar showing `MOCK DATA` and tick
- `runtime.config.ts`, package scripts, GitHub Actions CI
- `docs/CONTRACT.md`

Strictly excluded: data sources, shaders, real panels, business logic.
</domain>

<decisions>
## Implementation Decisions

### Precedence & Conflict Resolution
- `AGENTS.md` rules F1–F15 win over any conflicting wording in the task prompt.
- Conflicts or choices requiring extra dependencies go to `docs/BLOCKERS.md` / `docs/DEPENDENCIES.md`.

### Dependency & Tooling Choices
- **Tailwind v3 (`tailwindcss@^3.4.17`)** with `postcss` and `autoprefixer`: keeps `tailwind.config.ts` reading `tokens.json` directly as specified in Requirement 3.
- **Node 24 native TS execution** (`node scripts/build-tokens.ts`): runs TypeScript directly without adding `tsx` or `ts-node`. Uses only era-erasable TS syntax and `node:fs` / `node:path`.
- **Self-hosted fonts**: `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`, `@fontsource/instrument-serif` imported in `src/main.tsx` (zero CDN calls per F15).
- **Zero-color-literal rule (F1)**: Applies to all files in `src/` except `src/theme/` and `src/styles/tokens.css` (generated file). Also avoid hex/`rgb()`/`hsl()` in `index.html`, `tailwind.config.ts` (reads tokens), and tests (tests use token names or dynamic strings so they don't trip lint/scan).
- **R3F & React version**: Install latest compatible versions (`react@19`, `@react-three/fiber@9`, `@react-three/drei@10`, `@react-three/postprocessing@3`, `three`, `@types/three`). Verify install & build cleanly; if peer conflicts occur with `@react-three/postprocessing`, document in `docs/DEPENDENCIES.md` or pick compatible pinned stable pair (React 18 + R3F 8 if needed). Let's check npm peer deps before installing!

### Layout & Roles
- `layout.config.ts` models PLAN.md section 7 at 1920x1080:
  - `top` (full width, 56 px): `top-bar`
  - `left` (340 px wide, flex column): `threat-oracle` (~45% height), `water-ledger` (remaining)
  - `right` (360 px wide, full height): `integrity`
  - `bottom` (center, 120 px height): `timeline`
  - `floating` (bottom right): `event-dock`
  - `overlay`: `entity-card`, `impact` (rendered when active / on demand; shown as placeholder or hidden slot in config)
- `roles.config.ts` provides `planner`, `field`, and `auditor` layouts referencing panel ids and regions cleanly.
- `PanelRegistry.ts` maps every panel id to a placeholder component displaying its panel id (built with `Panel` primitive). The `top-bar` panel shows wordmark, `MOCK DATA` badge, and tick counter from the mock clock.

### Primitives & `/kit`
- Primitives: `Panel`, `Stat`, `Badge`, `Chip`, `Whisker`, `Sparkline`, `Gauge`, `Kbd`, `IconButton`.
- SVG graphics (`Whisker`, `Sparkline`, `Gauge`) use `d3-scale` and `d3-shape` per PLAN.md section 7 and CSS variables (`var(--...)`) or `theme.colors.*` — never raw hex literals!
- Dev-only `/kit` route checks `import.meta.env.DEV && window.location.pathname === '/kit'` (rendered inside `src/app/App.tsx`). Production builds exclude `/kit` or redirect to shell.

### Scene
- Full-screen `<Canvas>` behind the shell (`pointer-events-none` on overlay wrappers, `pointer-events-auto` on panels).
- Flat plane mesh with `meshStandardMaterial` reading `theme.colors['surface-1']` / `theme.colors.bg`, subtle lighting, and a `useFrame` hook reading state from a ref (F9 — zero React re-renders per frame).

### Mock Clock
- `src/mock/makeMockTape.ts` exports a minimal mock clock/tape helper that advances `tick` every 250 ms via `setInterval` (and exposes `start`/`stop`/`subscribe`/`getTick` or returns tick + metadata cleanly, plus mock `Snapshot` stub types imported from `src/api/types.ts`). Zero business logic, zero real simulation.

### Contract Documentation
- `docs/CONTRACT.md`: Snapshot tables copied verbatim from PLAN.md sections 5 and 5.1, grid encoding (`base64` uint8, 64x64, `value = byte/255`, `index = y*64 + x`), tape format (`{meta: {seed, policy, ticks, tape_hash, contract_version}, world, frames: Snapshot[]}` gzipped JSON), and `contract_version` major-version rejection rule.
</decisions>

<specifics>
## Specific Ideas
- `package.json` scripts: `dev`, `build`, `predev`, `prebuild`, `tokens`, `check` (`tsc --noEmit && eslint . && vitest run`), `bench:calls` (placeholder script printing message and exiting 0), `test:e2e` (Playwright), `format` (Prettier).
- `vitest` test suite includes:
  1. `tokens-drift.test.ts` — regenerates tokens in-memory (or invokes generator logic) and fails if `src/styles/tokens.css` or `src/theme/theme.ts` differ from `src/theme/tokens.json`.
  2. `no-color-literals.test.ts` — scans `src/` (excluding `src/theme/` and `src/styles/tokens.css`) and fails on hex, `rgb()`, or `hsl()` literals.
  3. `shell.test.tsx` — verifies `<Shell role="planner" | "field" | "auditor">` renders configured panel ids purely from config.
  4. `primitives.test.tsx` — smoke-renders all 9 primitives and checks mock badge/tick behavior.
</specifics>

<deferred>
## Deferred Ideas
- Real LiveSource / TapeSource (Phase 2+)
- Shaders, terrain, weather, entities, routes (Phase 2+)
- Real panels and user actions (Phase 2+)
</deferred>

---
*Phase: 01-scaffold*
*Context gathered: 2026-12-25*
