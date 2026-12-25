---
phase: 01-scaffold
plan: 01
subsystem: frontend-scaffold
tags: [vite, react, typescript, tailwind, r3f, tokens, vitest, playwright, ci]
completed: 2026-12-25
---

# Phase 1 Plan 01: Frontend Scaffold Summary

Standalone `arrakis-sentinel-fe` scaffold created at repository root with strict TypeScript, token-driven styling, ESLint/vitest static color-literal guards, config-driven `<Shell role>`, 9 UI primitives, dev-only `/kit`, flat R3F plane, 250 ms mock clock, GitHub Actions CI, and `docs/CONTRACT.md`.

## Key Files Created

- Tooling & CI: `.gitignore`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `tailwind.config.ts`, `postcss.config.js`, `eslint.config.js`, `.prettierrc`, `playwright.config.ts`, `index.html`, `.github/workflows/ci.yml`
- Token pipeline: `src/theme/tokens.json`, `scripts/build-tokens.ts`, `src/styles/tokens.css`, `src/theme/theme.ts`, `src/styles/index.css`
- Config & types: `src/api/types.ts`, `src/config/runtime.config.ts`, `src/config/quality.config.ts`, `src/config/copy.en.ts`, `src/config/keymap.config.ts`, `src/icons/registry.ts`, `src/scene/scene.config.ts`
- Layout & panels: `src/layout/layout.config.ts`, `src/layout/roles.config.ts`, `src/layout/PanelRegistry.ts`, `src/layout/Shell.tsx`, `src/ui/panels/PlaceholderPanel.tsx`, `src/ui/panels/TopBarPanel.tsx`, `src/ui/panels/index.ts`
- Primitives & `/kit`: `src/ui/primitives/*.tsx`, `src/ui/primitives/index.ts`, `src/kit/fixtures.ts`, `src/kit/KitPage.tsx`
- Scene, mock & app: `src/scene/SceneCanvas.tsx`, `src/mock/makeMockTape.ts`, `src/app/App.tsx`, `src/main.tsx`, `src/vite-env.d.ts`
- Tests: `src/tests/setup.ts`, `src/tests/tokens-drift.test.ts`, `src/tests/no-color-literals.test.ts`, `src/tests/shell.test.tsx`, `src/tests/primitives.test.tsx`
- Docs: `docs/CONTRACT.md`, `docs/DEPENDENCIES.md`

## Deviations from Plan

- Pinned `three@0.187.0` and `@types/three@0.187.0` to satisfy `postprocessing@6.39.6` peer constraint (`>= 0.168.0 < 0.188.0`). Recorded in `docs/DEPENDENCIES.md`.
- Moved `tickRef.current = tick` into `useEffect` in `src/app/App.tsx` to satisfy `react-hooks/refs`.
- Reworded test title in `src/tests/no-color-literals.test.ts` so it does not trigger the `arrakis/no-color-literals` ESLint rule on string literals.

## Verification

- `npm run check` (`tsc --noEmit && eslint . && vitest run`): PASS (4 files, 9 tests)
- `npm run build` (`prebuild` runs `npm run tokens`): PASS (`dist/` built in 1.24s)
- `npm run bench:calls`: PASS (placeholder message printed, exit 0)
