# Stream I Notes — Camera Director

Owned paths (new files only):
- `src/scene/camera/director/` (`types.ts`, `pathEngine.ts`, `driver.ts`, `CameraDirector.tsx`, `cameraDirector.lab.tsx`, `index.ts`)
- `src/config/camera.paths.config.ts`
- `src/config/copy/cameraDirector.en.ts`
- `src/tests/camera-director.test.ts`

## Exports
- Pure path engine (`src/scene/camera/director/pathEngine.ts`):
  - `sampleDirectorPath(path, progress, out?, options?)` — Catmull-Rom spline with per-segment easing (`k[i].ease` governs `[k[i].t, k[i+1].t]`), zero globals, optional mutable `out` pose for zero-alloc `useFrame` sampling.
  - `applyEase(ease, u)`, `catmullRomScalar(p0, p1, p2, p3, s, tension?)`, `findSegmentIndex(keyframes, progress)`, `validateDirectorPath(path)`, `validateAllDirectorPaths(paths)`.
- Config (`src/config/camera.paths.config.ts`):
  - `cameraDirectorConfig`, `cameraDirectorPaths`, `cameraDirectorPathList`, `buildDirectorPaths(terrain)`.
  - Six named paths: `overview`, `storm_front`, `worm_surge`, `sensor_spoof`, `ledger_tamper`, `rescue_close`.
  - All coordinates derive from `terrainConfig.grid.worldSize` and `terrainConfig.grid.heightScale` and stay inside `cameraPathsConfig.limits`.
- Component (`src/scene/camera/director/CameraDirector.tsx`):
  - `<CameraDirector path={path} progress={progress} flyToRef?={ref} progressRef?={ref} shakeRef?={ref} enabled?={true} reducedMotion?={false} onUserInteract?={fn} sampledPoseRef?={ref} />`.
  - Drives stream B's `<CameraRig>` exclusively through its `flyToRef` API without editing `CameraRig.tsx`.
  - Zero store or `Snapshot` imports (S2); per-frame work runs through refs in `useFrame` (F9).

## Note on `CameraRig` API Contract
`CameraRig` (`src/scene/camera/CameraRig.tsx`) applies `flyToRef.current` immediately when `reducedMotion={true}` and runs a damped `1.5s` flight when `reducedMotion={false}`. Because `CameraDirector` must not modify `CameraRig.tsx`:
- When `CameraDirector` mounts its own `<CameraRig>`, it passes `reducedMotion={enabled ? true : reducedMotion}` so scrubbing hits exact keyframes immediately and free-orbit respects the caller's `reducedMotion` prop.
- `CameraRig` does not carry `fov` inside `flyToRef`, so `stepDirectorFrame` updates `PerspectiveCamera.fov` + `updateProjectionMatrix()` directly inside `useFrame`.
- When integrating into `src/connect/` alongside an existing `<CameraRig>`, pass the shared `flyToRef` to both components (so no duplicate `OrbitControls` is mounted) and ensure `reducedMotion={true}` during path-locked playback if exact keyframe snapping is desired.

## Lab Entry
`src/scene/camera/director/cameraDirector.lab.tsx` auto-registers in `/lab` as `camera-director` (`Camera Director`, seed `2027`) with a path picker, progress scrubber, play/pause/reset, keyframe jumps, spline preview toggle, and live pose readout using deterministic seeded terrain and entity fixtures.
