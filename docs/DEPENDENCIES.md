# Dependencies

Recorded per `AGENTS.md` rule F12 for any dependency added beyond those explicitly named in the task prompt or `docs/PLAN.md` section 5.

## Runtime dependencies

- `react`, `react-dom` — Core UI framework (named in stack).
- `three` — 3D WebGL engine (named in stack; pinned to `0.187.x` to satisfy `postprocessing@6.39.x` peer range `< 0.188.0`).
- `@react-three/fiber` — React renderer for Three.js (named in stack).
- `@react-three/drei` — R3F helpers (named in stack).
- `@react-three/postprocessing` — R3F post-processing bindings (named in stack).
- `zustand` — State store dependency (named in stack).
- `framer-motion` — Motion utilities respecting reduced-motion (named in stack).
- `d3-scale`, `d3-shape` — Scales and SVG shape generators for `Whisker`, `Sparkline`, `Gauge` (named in stack).
- `@fontsource/inter`, `@fontsource/ibm-plex-mono`, `@fontsource/instrument-serif` — Self-hosted fonts for offline compliance (F15). `inter` serves the `font-sans` / `font-display` token; `ibm-plex-mono` serves the `font-telemetry` token; `instrument-serif` serves the `display` token.

## Extra / peer dependencies

- `postprocessing` — Required peer dependency of `@react-three/postprocessing` (installed automatically or pinned alongside it).
- `postcss`, `autoprefixer` — Standard build companion plugins required by Tailwind CSS v3 with Vite (`tailwind.config.ts`).
- `jsdom`, `@testing-library/jest-dom`, `@testing-library/dom` — Standard DOM test environment and matchers required by `vitest` + `@testing-library/react`.
- `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals` — Standard ESLint 9 flat-config plugins for strict TypeScript + React.
- `@vitejs/plugin-react` — Official Vite React transform plugin.
- `@types/react`, `@types/react-dom`, `@types/three`, `@types/d3-scale`, `@types/d3-shape`, `@types/node` — TypeScript definitions required for `strict` mode without `any` (F10).
- `tailwindcss@^3.4.17` — Pinned to Tailwind v3 so `tailwind.config.ts` reads `src/theme/tokens.json` directly as required.

No `tsx` or `ts-node` is installed: `scripts/build-tokens.ts` runs directly on Node 24 native TypeScript execution.

## @fontsource/inter
Version: latest  
Reason: Self-hosted Inter web font per F15 and designer handoff (font-sans token). Avoids Google Fonts CDN call at runtime.

## @fontsource/ibm-plex-mono
Version: latest  
Reason: Self-hosted IBM Plex Mono web font per F15 and designer handoff (font-telemetry token). Avoids CDN call at runtime.
