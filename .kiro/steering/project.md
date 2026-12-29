# Project: Arrakis Sentinel frontend

Config-driven React + three.js (react-three-fiber) 3D digital twin of a simulated Arrakis. Mock data only, no backend.

Stack: Vite, React, TypeScript strict, Tailwind, three.js + R3F + drei + postprocessing, zustand, vitest, Playwright.

Read before any task: AGENTS.md (rules F1-F15, S1-S5), docs/PLAN.md, docs/WORLD_CONTRACT.md, and the charter .lanes/<lane>.md for your lane.

Commands:
- npm run check      (tsc + eslint + vitest; must pass with ZERO lint warnings)
- npm run bench:calls (draw calls must stay <= 150)
- npm run shots:world (renders docs/shots/*.png, must show no console or shader errors)
- npm run verify     (when it exists)

Key facts:
- Design values come only from src/theme/tokens.json. Never write hex/rgb/hsl outside src/theme.
- Anything tunable lives in src/config/*.config.ts. Copy lives in src/config/copy/*.en.ts.
- Per-frame work through refs in useFrame, zero React re-renders per frame. No Math.random (seeded RNG only).
- Presentational components never import the store or the Snapshot type; only src/connect/ may.
- The primary project folder stays on main and is never used for agent work.
