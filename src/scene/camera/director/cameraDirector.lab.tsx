import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ACESFilmicToneMapping, BufferAttribute, BufferGeometry, LineBasicMaterial, Line as ThreeLine } from 'three';
import {
  cameraDirectorConfig,
  cameraDirectorPathList,
  cameraDirectorPaths,
} from '../../../config/camera.paths.config';
import { cameraDirectorCopy } from '../../../config/copy/cameraDirector.en';
import { terrainConfig } from '../../../config/terrain.config';
import { theme } from '../../../theme/theme';
import { Badge, Chip, Panel } from '../../../ui/primitives';
import { Entities } from '../../entities/Entities';
import { buildEntitiesLabFixtures } from '../../entities/fixtures';
import { Routes } from '../../entities/Routes';
import { HotspotMarkers } from '../../overlays/HotspotMarkers';
import { Storms } from '../../overlays/Storms';
import { Thumpers } from '../../overlays/Thumpers';
import { WormRipple } from '../../overlays/WormRipple';
import { generateSeededTerrainGrids, type SeededTerrainGrids } from '../../terrain/seededGrids';
import { Terrain, TerrainLighting } from '../../terrain/Terrain';
import { CameraDirector } from './CameraDirector';
import { createMutablePose, findSegmentIndex, sampleDirectorPath } from './pathEngine';
import type { DirectorPath, DirectorPathId, DirectorPose } from './types';

function makeTerrainHeightSampler(grids: SeededTerrainGrids): (cellX: number, cellY: number) => number {
  const { size, heights, dune, rock } = grids;
  const maxIndex = size - 1;
  const heightScale = terrainConfig.grid.heightScale;
  const duneScale = terrainConfig.grid.duneReliefScale;

  return (cellX: number, cellY: number): number => {
    const x = Math.max(0, Math.min(maxIndex, Math.round(cellX)));
    const y = Math.max(0, Math.min(maxIndex, Math.round(cellY)));
    const idx = y * size + x;
    const h = heights[idx] ?? 0;
    const d = dune[idx] ?? 0;
    const r = rock[idx] ?? 0;
    return h * heightScale + d * (1 - r) * duneScale;
  };
}

function getPathLabel(id: DirectorPathId): string {
  return cameraDirectorCopy.cameraDirector.paths[id].label;
}

function getPathDescription(id: DirectorPathId): string {
  return cameraDirectorCopy.cameraDirector.paths[id].description;
}

interface PathSplinePreviewProps {
  readonly path: DirectorPath;
  readonly visible: boolean;
}

function PathSplinePreview({ path, visible }: PathSplinePreviewProps) {
  const sampleCount = cameraDirectorConfig.pathPreviewSamples;

  const lineObject = useMemo(() => {
    const positions = new Float32Array((sampleCount + 1) * 3);
    const pose = createMutablePose();

    for (let i = 0; i <= sampleCount; i += 1) {
      const t = i / sampleCount;
      sampleDirectorPath(path, t, pose, {
        minFov: cameraDirectorConfig.minFov,
        maxFov: cameraDirectorConfig.maxFov,
      });
      const offset = i * 3;
      positions[offset] = pose.position[0];
      positions[offset + 1] = pose.position[1];
      positions[offset + 2] = pose.position[2];
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    const material = new LineBasicMaterial({
      color: theme.colors.spice,
      transparent: true,
      opacity: 0.72,
    });
    return new ThreeLine(geometry, material);
  }, [path, sampleCount]);

  useEffect(() => {
    return () => {
      lineObject.geometry.dispose();
      if (lineObject.material instanceof LineBasicMaterial) {
        lineObject.material.dispose();
      }
    };
  }, [lineObject]);

  if (!visible) return null;

  return (
    <group>
      <primitive object={lineObject} />
      {path.keyframes.map((kf, idx) => (
        <mesh key={`${path.id}-${idx}`} position={[kf.position[0], kf.position[1], kf.position[2]]}>
          <sphereGeometry args={[0.6, 10, 10]} />
          <meshBasicMaterial color={idx === 0 ? theme.colors.trust : theme.colors.water} />
        </mesh>
      ))}
    </group>
  );
}

interface PlaybackClockProps {
  readonly path: DirectorPath;
  readonly playing: boolean;
  readonly progressRef: { current: number };
  readonly onTick: (progress: number) => void;
  readonly onComplete: () => void;
}

function PlaybackClock({
  path,
  playing,
  progressRef,
  onTick,
  onComplete,
}: PlaybackClockProps) {
  const elapsedRef = useRef<number>(0);

  useFrame((_, rawDelta) => {
    if (!playing) return;
    const delta = Math.min(rawDelta, 0.1);
    const step = (delta * cameraDirectorConfig.defaultPlaybackSpeed) / path.durationSec;
    let next = progressRef.current + step;

    if (next >= 1) {
      if (path.loop) {
        next = next % 1;
      } else {
        progressRef.current = 1;
        onTick(1);
        onComplete();
        return;
      }
    }

    progressRef.current = next;
    elapsedRef.current += delta * 1000;
    if (elapsedRef.current >= cameraDirectorConfig.readoutThrottleMs) {
      elapsedRef.current = 0;
      onTick(next);
    }
  });

  return null;
}

function formatVec3(vec: readonly [number, number, number]): string {
  return `${vec[0].toFixed(1)}, ${vec[1].toFixed(1)}, ${vec[2].toFixed(1)}`;
}

export function CameraDirectorLab() {
  const seed = cameraDirectorConfig.labSeed;
  const [activePathId, setActivePathId] = useState<DirectorPathId>(
    cameraDirectorConfig.defaultPathId,
  );
  const [progress, setProgress] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [directorEnabled, setDirectorEnabled] = useState<boolean>(true);
  const [showSpline, setShowSpline] = useState<boolean>(true);

  const progressRef = useRef<number>(0);
  const sampledPoseRef = useRef<DirectorPose>(createMutablePose());
  const scrubberInputRef = useRef<HTMLInputElement | null>(null);

  const activePath = cameraDirectorPaths[activePathId];

  const grids = useMemo(
    () => generateSeededTerrainGrids(seed, terrainConfig.grid.sourceSize),
    [seed],
  );
  const sampleHeight = useMemo(() => makeTerrainHeightSampler(grids), [grids]);
  const fixtures = useMemo(() => buildEntitiesLabFixtures(seed), [seed]);

  const displayedPose = useMemo(
    () =>
      sampleDirectorPath(activePath, progress, createMutablePose(), {
        minFov: cameraDirectorConfig.minFov,
        maxFov: cameraDirectorConfig.maxFov,
      }),
    [activePath, progress],
  );

  const activeSegmentIndex = Math.max(0, findSegmentIndex(activePath.keyframes, progress));
  const activeEase = activePath.keyframes[activeSegmentIndex]?.ease ?? 'linear';

  const applyProgress = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(1, next));
    progressRef.current = clamped;
    setProgress(clamped);
    if (scrubberInputRef.current) {
      scrubberInputRef.current.value = String(clamped);
    }
  }, []);

  const handleSelectPath = useCallback(
    (id: DirectorPathId) => {
      setActivePathId(id);
      setDirectorEnabled(true);
      applyProgress(0);
    },
    [applyProgress],
  );

  const handleScrub = useCallback(
    (next: number) => {
      setPlaying(false);
      setDirectorEnabled(true);
      applyProgress(next);
    },
    [applyProgress],
  );

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const nextPlaying = !prev;
      if (nextPlaying) {
        setDirectorEnabled(true);
        if (progressRef.current >= 1) {
          applyProgress(0);
        }
      }
      return nextPlaying;
    });
  }, [applyProgress]);

  const handleReset = useCallback(() => {
    setDirectorEnabled(true);
    applyProgress(0);
  }, [applyProgress]);

  const handleUserInteract = useCallback(() => {
    setPlaying(false);
    setDirectorEnabled(false);
  }, []);

  const handlePlaybackTick = useCallback((next: number) => {
    if (scrubberInputRef.current) {
      scrubberInputRef.current.value = String(next);
    }
    setProgress(next);
  }, []);

  const handlePlaybackComplete = useCallback(() => {
    setPlaying(false);
  }, []);

  const copy = cameraDirectorCopy.cameraDirector;

  return (
    <div className="relative h-full w-full" data-testid="camera-director-lab">
      <Canvas
        shadows
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: ACESFilmicToneMapping,
        }}
        camera={{
          position: [...displayedPose.position],
          fov: cameraDirectorConfig.defaultFov,
          near: 0.5,
          far: 320,
        }}
      >
        <TerrainLighting config={terrainConfig} shadowsEnabled />
        <Terrain
          heights={grids.heights}
          dune={grids.dune}
          rock={grids.rock}
          spice={grids.spice}
          config={terrainConfig}
        />
        <Routes
          routes={fixtures.routes}
          gridSize={fixtures.gridSize}
          sampleHeight={sampleHeight}
        />
        <Entities
          entities={fixtures.entities}
          gridSize={fixtures.gridSize}
          sampleHeight={sampleHeight}
        />
        <HotspotMarkers
          hotspots={fixtures.hotspots}
          gridSize={fixtures.gridSize}
          sampleHeight={sampleHeight}
        />
        <Thumpers
          thumpers={fixtures.thumpers}
          gridSize={fixtures.gridSize}
          sampleHeight={sampleHeight}
        />
        <WormRipple
          events={fixtures.wormRipples}
          gridSize={fixtures.gridSize}
          sampleHeight={sampleHeight}
        />
        <Storms
          stormGrid={fixtures.stormGrid}
          qualityTier="medium"
          gridSize={fixtures.gridSize}
          seed={fixtures.seed}
        />
        <PathSplinePreview path={activePath} visible={showSpline} />
        <PlaybackClock
          path={activePath}
          playing={playing && directorEnabled}
          progressRef={progressRef}
          onTick={handlePlaybackTick}
          onComplete={handlePlaybackComplete}
        />
        <CameraDirector
          path={activePath}
          progress={progress}
          progressRef={progressRef}
          enabled={directorEnabled}
          onUserInteract={handleUserInteract}
          sampledPoseRef={sampledPoseRef}
        />
      </Canvas>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-margin p-margin">
        <Panel title={copy.labTitle} className="pointer-events-auto w-full max-w-2xl">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="warn">{copy.mockBadge}</Badge>
              <Badge tone={directorEnabled ? 'trust' : 'water'}>
                {directorEnabled ? copy.modeDirector : copy.modeFreeOrbit}
              </Badge>
              <Badge tone={activePath.loop ? 'spice' : 'neutral'}>
                {activePath.loop ? copy.loopBadge : copy.oneShotBadge}
              </Badge>
              <Badge tone="neutral">
                {copy.seedLabel} {seed}
              </Badge>
              <Chip tone="spice" active={playing && directorEnabled} onClick={handleTogglePlay}>
                {playing && directorEnabled ? copy.pause : copy.play}
              </Chip>
              <Chip tone="water" onClick={handleReset}>
                {copy.reset}
              </Chip>
              <Chip tone="trust" active={showSpline} onClick={() => setShowSpline((v) => !v)}>
                {copy.showSpline}
              </Chip>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {cameraDirectorPathList.map((entry) => (
                <Chip
                  key={entry.id}
                  tone="spice"
                  active={activePathId === entry.id}
                  onClick={() => handleSelectPath(entry.id)}
                >
                  {getPathLabel(entry.id)}
                </Chip>
              ))}
            </div>

            <p className="font-sans text-xs text-text-dim">{getPathDescription(activePathId)}</p>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between font-mono text-xs text-text-dim">
                <span>
                  {copy.progressLabel}: {(progress * 100).toFixed(1)}%
                </span>
                <span>
                  {copy.durationLabel}: {activePath.durationSec}
                  {copy.secondsSuffix} · {copy.segmentLabel}: {activeEase}
                </span>
              </div>
              <input
                ref={scrubberInputRef}
                aria-label={copy.scrubberLabel}
                type="range"
                min={0}
                max={1}
                step={cameraDirectorConfig.scrubberStep}
                defaultValue={progress}
                onChange={(event) => handleScrub(Number(event.currentTarget.value))}
                className="w-full cursor-pointer accent-spice"
              />
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-mono text-xs text-text-dim">{copy.keyframesLabel}:</span>
                {activePath.keyframes.map((kf, idx) => (
                  <Chip
                    key={`${activePath.id}-kf-${idx}`}
                    tone="water"
                    active={Math.abs(progress - kf.t) <= cameraDirectorConfig.scrubberStep * 2}
                    onClick={() => handleScrub(kf.t)}
                  >
                    {kf.t.toFixed(2)}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-1.5 font-mono text-xs text-text-dim">
              <span>
                {copy.positionLabel}: [{formatVec3(displayedPose.position)}]
              </span>
              <span>
                {copy.targetLabel}: [{formatVec3(displayedPose.target)}]
              </span>
              <span>
                {copy.fovLabel}: {displayedPose.fov.toFixed(1)}°
              </span>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export const id = 'camera-director';
export const title = 'Camera Director';
export const order = 20;
export const seed = cameraDirectorConfig.labSeed;
export const component = CameraDirectorLab;
