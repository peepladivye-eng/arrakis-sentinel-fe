# Stream J Integration Notes — Guided Demo Tour Engine & Budget Checker

## Owned / Added Files
- `src/tour/` (`types.ts`, `engine.ts`, `validate.ts`, `index.ts`) — pure tour state machine with injectable clock, typed callbacks (`onStep`, `onProgress`, `onComplete`), and config validation. Zero store, `Snapshot`, or UI imports.
- `src/config/tour.config.ts` — 90-second guided demo script as data (auto-discovered by `src/config/index.ts`).
- `src/config/copy/tour.en.ts` — captions, labels, and `TourBar` UI strings under top-level key `tour` (auto-discovered by `src/config/copy.ts`).
- `src/config/budgets.config.ts` — performance and bundle limits (auto-discovered by `src/config/index.ts`).
- `src/ui/tour/` (`TourBar.tsx`, `TourBar.fixtures.ts`, `TourBar.kit.tsx`, `index.ts`) — presentational tour bar built solely from `src/ui/primitives`, with local prop types and auto-registered kit page (`id = 'tour-bar'`).
- `scripts/check-budgets.ts` — budget verifier reading all limits and paths from `src/config/budgets.config.ts`.
- `package.json` — added single script line `"budgets": "node scripts/check-budgets.ts"`.
- `src/tests/tour-engine.test.ts`, `src/tests/tour-bar.test.tsx`, `src/tests/check-budgets.test.ts`.

## Wiring Notes for `src/connect/`
1. Instantiate the engine with `tourConfig` and an injectable clock (e.g. `performance.now` wrapper or rAF timestamp clock).
2. Connect `callbacks.onStep` to:
   - switch policy via store `setPolicy(step.policy)`
   - seek tape to `step.atTick`
   - fly camera to `step.cameraPath` (all IDs match `src/scene/camera/cameraPaths.config.ts`)
   - highlight/focus `step.focusPanel` (all IDs match `PanelId` in `src/layout/layout.config.ts`)
3. Drive auto-advance by calling `engine.tick()` on your animation/interval loop and passing `engine.progress()` + resolved copy strings from `tourCopy` into `<TourBar />`.

## Note on Chaptered Cold-Open Ordering
The 90-second tour opens with a 2-step `cold-open` chapter (`tick 205` on `baseline` losing Harvester H1, then `tick 206` on `sentinel_full` saving it) followed by a `walkthrough` chapter (`24 -> 120 -> 150 -> 200 -> 230 -> 260 -> 280`). `validateTourConfig` enforces strictly increasing `atTick` within each chapter (and globally whenever `chapter` is omitted or `requireGlobalIncreasingTicks: true`).

## Budget Checker Usage
```bash
npm run build
npm run budgets
```
Checks:
1. Initial JS gzipped bytes referenced by `dist/index.html` (`module` scripts + `modulepreload` chunks) <= `budgetsConfig.initialJsGzipMaxBytes` (`1,200,000` B).
2. Every `*.gz` tape in `public/tapes` <= `budgetsConfig.tapeGzipMaxBytes` (`10,000,000` B).
3. `drawCallBudget` parsed from `src/config/quality.config.ts` (or JSON fixture) <= `budgetsConfig.drawCallMax` (`150`).
