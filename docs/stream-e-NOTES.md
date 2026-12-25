# Stream E Integration Notes (Extra Panels)

Owned paths implemented:
- `src/ui/panels/extra/` (presentational components, local prop types, seeded fixtures, `extraPanels.kit.tsx`, barrel `index.ts`)
- `src/config/copy/extra.en.ts` (glob-loaded under `copy.extra`)
- `src/styles/presentation.css` (120% scale via `[data-presentation='true']`, token variables only)
- `src/tests/extra-panels.test.tsx` (Vitest unit tests; placed under `src/tests/` because `vite.config.ts` includes `src/tests/**/*.test.{ts,tsx}`)

## Notes for Other Streams

1. **`src/connect/` wiring (S2):** All Stream E components are pure presentational components with local TypeScript prop types and never import the store or `Snapshot`. Map `Snapshot` and eval payloads into these props inside `src/connect/`:
   - `ImpactPanel`: map ablation JSON (`baseline`, `sentinel_no_trust`, `sentinel_full`) with paired 95% intervals, assumptions list, and `dataSource: 'mock' | 'measured'`.
   - `ReplayPanel`: map 24-tick pre-loss replay rows and `warningTick` (pass `entries={[]}` to display `"no warning available"`).
   - `ParetoPanel`: map `snapshot.pareto[]` and connect `onSelect` to `/api/pareto/select` or local planner state.
   - `RescuePanel`: map `snapshot.rescue.assignments[]` and `snapshot.rescue.unsaved[]`.
   - `LedgerEditor`: map recent ledger blocks, `ledger_head.first_bad`, and `judgeMode` flag; wire `onEditBlock` to live-chain edit only.
   - `RoleSwitch`: wire to shell role state (`'planner' | 'field' | 'auditor'`). Labelled `DEMO ONLY` (not authentication).
   - `PresentationToggle`: sets/clears `data-presentation="true"` on `document.documentElement` (or an optional `target` element).

2. **`src/layout/layout.config.ts` & `panel.meta.ts` (S3):**
   - `src/ui/panels/extra/impact/panel.meta.ts` already existed and was left untouched (no duplicate IDs).
   - `replay`, `pareto`, `rescue`, `ledger-editor` are not yet in `PanelId` in `src/layout/layout.config.ts`, so no `panel.meta.ts` files were added for them (to avoid breaking strict typing or editing the shared registry). Once `PanelId` includes them, add corresponding `panel.meta.ts` adapters in `src/connect/` or `src/ui/panels/extra/<panel>/`.

3. **Shared primitive note (`src/ui/primitives/Chip.tsx`):**
   - `Chip` renders interactive `<button>` elements without `aria-pressed`. Adding an optional `aria-pressed={active}` prop on `Chip` would improve accessibility for `RoleSwitch` and `PresentationToggle`.
   - Note: `PresentationToggle` imports `../../../../styles/presentation.css` directly. It can also be imported once in `src/styles/index.css` if global availability before mounting the toggle is desired.

4. **Copy & labels:**
   - All Stream E UI strings live in `src/config/copy/extra.en.ts` under top-level key `extra` (no collisions with `shell.en.ts`).
   - `RoleSwitch` and `LedgerEditor` explicitly label themselves as demo features per PLAN.md section 4.1 J / L.
   - `extraFixtures.ts` uses deterministic constants only (no `Math.random`).

5. **Scope check:**
   - The task prompt listed `config/copy/extra.en.ts`; the actual repo directory is `src/config/copy/` (glob-loaded by `src/config/copy.ts`), so the file was created at `src/config/copy/extra.en.ts`.
   - No `npm run` scripts, shared registries, `src/layout/*`, `src/ui/primitives/*`, or `package.json` were modified.
