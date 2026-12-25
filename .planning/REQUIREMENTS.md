# Requirements: Arrakis Sentinel Frontend Scaffold

**Defined:** 2026-12-25
**Core Value:** Render snapshots cleanly in a zero-business-logic, token-driven 3D shell with strict static enforcement of design tokens, layout configuration, and data contract rules.

## v1 Requirements

### Tooling & Project Structure

- [ ] **SCAF-01**: Project root initialized with `package.json` name `arrakis-sentinel-fe`, standard `.gitignore`, Vite, React, TypeScript strict, Tailwind, ESLint, Prettier, vitest, `@testing-library/react`, Playwright, all specified runtime deps, and required `src/` directories (`app`, `api`, `scene`, `ui/primitives`, `ui/panels`, `layout`, `theme`, `styles`, `config`, `icons`, `mock`, `kit`, `tests`).
- [ ] **SCAF-02**: `src/config/runtime.config.ts` defines tapes path, snapshot rate (`8` Hz), and grid size (`64`); plus data files per AGENTS.md F4–F6 (`src/scene/scene.config.ts`, `src/config/quality.config.ts`, `src/config/copy.en.ts`, `src/icons/registry.ts`, `src/config/keymap.config.ts`, `src/api/types.ts`).
- [ ] **SCAF-03**: `package.json` scripts (`dev`, `build`, `check`, `tokens`, `bench:calls`, `predev`, `prebuild`) and GitHub Actions workflow running install, tsc, eslint, vitest, and build.

### Theme Tokens & Static Enforcement

- [ ] **TOKN-01**: `src/theme/tokens.json` includes every colour in PLAN.md section 7 (`bg`, `surface-1`, `surface-2`, `line`, `text`, `text-dim`, `spice`, `water`, `trust`, `warn`, `threat`), radius `12`, panel opacity `0.82`, blur `14`, margin `16`, motion `180`/`240`/`400` ms, font families (`Instrument Serif`, `IBM Plex Sans`, `IBM Plex Mono`), and minimum text `12` px.
- [ ] **TOKN-02**: `scripts/build-tokens.ts` generates `src/styles/tokens.css` (CSS variables) and `src/theme/theme.ts` (typed const `theme`), runs on `predev` and `prebuild`, and a vitest fails if generated files are out of date.
- [ ] **TOKN-03**: `tailwind.config.ts` reads `src/theme/tokens.json`; components use only token-based classes.
- [ ] **TOKN-04**: ESLint forbids hex colour and `rgb()`/`hsl()` literals outside `src/theme` and generated files, plus a vitest scanning `src/` that fails on violations.

### Layout Shell, Primitives & Component Kit

- [ ] **LAYO-01**: `src/layout/layout.config.ts` defines typed `LayoutConfig` (regions, panel ids, order, sizes) for the 1920x1080 layout in PLAN.md section 7; `src/layout/roles.config.ts` defines `planner`, `field`, and `auditor` layouts; `src/layout/PanelRegistry.ts` maps panel id to placeholder component showing its panel id; `<Shell role>` renders purely from config.
- [ ] **PRIM-01**: `src/ui/primitives` exports `Panel`, `Stat`, `Badge`, `Chip`, `Whisker`, `Sparkline`, `Gauge`, `Kbd`, `IconButton` with prop-driven variants styled exclusively from tokens.
- [ ] **KIT-01**: `src/kit` provides dev-only route `/kit` rendering every primitive in every state with fixtures.

### 3D Scene & Mock Clock

- [ ] **SCEN-01**: `src/scene` renders a full-screen React Three Fiber `<Canvas>` with a flat plane using colours from `theme`, reading scene state via refs inside `useFrame`.
- [ ] **MOCK-01**: `src/mock/makeMockTape.ts` provides a minimal mock clock advancing a tick every 250 ms; top bar displays `MOCK DATA` and the current tick.

### Data Contract Documentation

- [ ] **DOCS-01**: `docs/CONTRACT.md` documents Snapshot fields (copied from PLAN.md sections 5 and 5.1), grid encoding (base64 uint8, 64x64, `value = byte/255`, `index = y*64 + x`), tape format (gzipped JSON `{meta: {seed, policy, ticks, tape_hash, contract_version}, world, frames: Snapshot[]}`), and `contract_version` rule (client refuses different major version with visible error).

## v2 Requirements

Deferred until subsequent phases are added to the roadmap:
- Data sources (live WebSocket client and gzipped tape player)
- Terrain, risk/storm shaders, entities, routes, post-processing effects
- Real feature panels and interaction handlers
- Full Playwright E2E scenarios and visual regression checks

## Out of Scope

| Feature | Reason |
|---------|--------|
| Data sources | Explicitly excluded from scaffold scope |
| Custom shaders | Explicitly excluded from scaffold scope |
| Real panels | Explicitly excluded from scaffold scope; placeholders show panel id only |
| Business logic | Client renders snapshots only (F7) and scaffold has none |
| Runtime CDN calls | Offline-first requirement (F15); fonts via `@fontsource` |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| SCAF-01 | Phase 1 | Complete |
| SCAF-02 | Phase 1 | Complete |
| SCAF-03 | Phase 1 | Complete |
| TOKN-01 | Phase 1 | Complete |
| TOKN-02 | Phase 1 | Complete |
| TOKN-03 | Phase 1 | Complete |
| TOKN-04 | Phase 1 | Complete |
| LAYO-01 | Phase 1 | Complete |
| PRIM-01 | Phase 1 | Complete |
| KIT-01 | Phase 1 | Complete |
| SCEN-01 | Phase 1 | Complete |
| MOCK-01 | Phase 1 | Complete |
| DOCS-01 | Phase 1 | Complete |

**Coverage:**
- v1 requirements: 13 total
- Mapped to phases: 13
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-25*
*Last updated: 2026-12-25 after initialization*
