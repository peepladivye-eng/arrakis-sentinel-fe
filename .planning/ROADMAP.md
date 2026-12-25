# Roadmap: Arrakis Sentinel Frontend Scaffold

## Overview

Single-phase scaffold establishing the standalone, token-driven 3D command-center client (`arrakis-sentinel-fe`) with mock clock, data-driven layout shell, primitive library, `/kit` route, flat R3F scene, CI workflow, static token enforcement, and `docs/CONTRACT.md`. Later phases will be added when reached.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, ...): Planned milestone work

- [x] **Phase 1: Scaffold** — Standalone token-driven frontend scaffold, primitives, `/kit`, blank 3D scene, mock tick, CI, and contract doc

## Phase Details

### Phase 1: Scaffold
**Goal**: Deliver a clean, passing, strictly typed frontend scaffold driven entirely by data files (`tokens.json`, layout configs, copy, icons, keymap, runtime config) with zero business logic, shaders, data sources, or real panels.
**Depends on**: Nothing (first phase)
**Requirements**: SCAF-01, SCAF-02, SCAF-03, TOKN-01, TOKN-02, TOKN-03, TOKN-04, LAYO-01, PRIM-01, KIT-01, SCEN-01, MOCK-01, DOCS-01
**Success Criteria** (what must be TRUE):
  1. `npm run dev` serves the full-screen flat R3F plane, data-driven layout shell, `MOCK DATA` badge, and tick advancing every 250 ms.
  2. Dev-only `/kit` route renders all 9 primitives (`Panel`, `Stat`, `Badge`, `Chip`, `Whisker`, `Sparkline`, `Gauge`, `Kbd`, `IconButton`) in every variant/state with fixtures.
  3. `npm run check` (`tsc`, `eslint`, `vitest`) and `npm run build` pass cleanly with zero hex/`rgb()`/`hsl()` literals outside `src/theme` and generated files.
  4. `docs/CONTRACT.md` exists with complete Snapshot tables (PLAN.md 5 & 5.1), grid encoding, tape format, and `contract_version` rejection rule.
  5. `.github/workflows/ci.yml` runs install, tsc, eslint, vitest, and build.
**Plans**: 1 plan

Plans:
- [x] 01-01: Execute complete frontend scaffold per requirements 1–12 and AGENTS.md rules F1–F15

## Progress

**Execution Order:**
Single phase: 1

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Scaffold | 1/1 | Complete | 2026-12-25 |
