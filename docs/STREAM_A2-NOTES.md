# Stream A2 Notes — Tape player, live source, store

Owned paths: `src/app/source/`, `src/app/store/`, `scripts/fakeServer.ts`.

## Exports for other streams

### `src/app/source`
- `SnapshotSource` interface: `{ mode, connect, onFrame, control, close, onStatus?, onError?, getBounds?, getStatus?, getError? }`.
- `TapeSource`: fetches gzipped tape, decompresses via `DecompressionStream('gzip')`, validates with `validateTape` (enforces `docs/CONTRACT.md` semver major match), supports `play`, `pause`, `step`, `step_back`, `speed`, `scrub`/`seek`, `reset`.
- `LiveSource`: WebSocket client speaking `WS /ws` (`snapshot` / `event` inbound, `control` / `inject` outbound) with exponential backoff.
- `SourceErrorBanner`: presentational `role="alert"` notice built from `Panel` + `Badge` primitives (also registered via `SourceErrorBanner.kit.tsx`).

### `src/app/store`
- `useSentinelStore` / `createSentinelStore`: zustand store with slices `clock`, `selection`, `layers`, `policy`, `role`, `flags`.
- Ref-style getters (no React re-render per frame): `getFrame()`, `getPrevFrame()`, `getFrameTimestamps()`, `subscribeFrame(listener)`.
- React `clock` slice updates are throttled to at most `runtimeConfig.snapshotRateHz` (`8 Hz`).
- Unrelated slices (`selection`, `layers`, `policy`, `role`, `flags`) keep stable references across frame updates.
- Interpolation helpers: `computeAlpha`, `lerp`, `lerpPos`, `interpolateEntityPos`, `interpolateAllEntityPositions` (all accept optional `out` tuple for zero-alloc `useFrame` usage).
- `setPolicy(name)` reloads that policy's tape via `sourceFactory` and seeks to the current tick while preserving playback speed and playing state.

### `scripts/fakeServer.ts`
- Zero-dependency RFC 6455 WebSocket + HTTP server (uses Node built-ins only).
- Run standalone: `node scripts/fakeServer.ts` (defaults to port `8765`, configurable via `PORT`).
- Endpoints: `GET /health`, `GET /tapes/<policy>.tape.gz`, `WS /ws`.
- Test helper exports: `createFakeServer`, `makeMockTapeData`, `gzipTape`.
