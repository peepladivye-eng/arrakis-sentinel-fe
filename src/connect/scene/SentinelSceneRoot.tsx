import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ACESFilmicToneMapping } from 'three';
import type { Snapshot } from '../../api/types';
import { copy } from '../../config/copy';
import { qualityConfig, type QualityTierName } from '../../config/quality.config';
import { terrainConfig } from '../../config/terrain.config';
import { worldConfig } from '../../config/world.config';
import { CameraRig } from '../../scene/camera/CameraRig';
import { cameraPathsConfig } from '../../scene/camera/cameraPaths.config';
import { Entities } from '../../scene/entities/Entities';
import { Routes } from '../../scene/entities/Routes';
import { TrustRings } from '../../scene/entities/TrustRings';
import type { EntityView } from '../../scene/entities/types';
import {
  HotspotMarkers,
  RiskOverlay,
  Storms,
  Thumpers,
  WormRipple,
} from '../../scene/overlays';
import { PostFX } from '../../scene/post/PostFX';
import { DevStatsOverlay, QualityMonitor } from '../../scene/post/QualityController';
import { createInitialRenderStats, type RenderStatsSnapshot } from '../../scene/post/qualityState';
import { Terrain, TerrainLighting } from '../../scene/terrain/Terrain';
import {
  createDefaultWorldEnv,
  createDisturbanceBuffer,
  type DisturbanceRef,
  type WorldEnvRef,
} from '../../scene/world/types';
import { shouldRenderLegacyTerrain } from '../../scene/world/legacy';
import { World } from '../../scene/world/World';
import { ConnectedCameraDirector } from '../camera';
import { ConnectedFx } from '../fx';
import type { ConnectRuntime } from '../runtime';
import {
  createTerrainHeightSampler,
  decodeFrameGrids,
  decodeWorldTerrain,
  mapEntitiesToView,
  mapHotspotsToView,
  mapRoutesToView,
  mapThumpersToView,
  mapWormRipplesToView,
} from './adapters';
import {
  createWorldStormCache,
  updateDisturbancesFromSnapshot,
  updateWorldEnvFromSnapshot,
} from './worldAdapter';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Headless ref reader inside <Canvas>: reads frame refs inside useFrame with zero React re-renders (F9).
 */
function FrameRefBridge({
  runtime,
  reducedMotion,
  worldEnvRef,
  disturbanceRef,
}: {
  runtime: ConnectRuntime;
  reducedMotion: boolean;
  worldEnvRef: WorldEnvRef;
  disturbanceRef: DisturbanceRef;
}) {
  const lastAlertCountRef = useRef<number>(0);
  const stormCacheRef = useRef(createWorldStormCache());

  useFrame((state) => {
    const frame = runtime.store.getFrame();
    const timeSec = reducedMotion ? 0 : state.clock.elapsedTime;
    updateWorldEnvFromSnapshot(worldEnvRef, frame, timeSec, stormCacheRef.current);
    updateDisturbancesFromSnapshot(disturbanceRef, frame, stormCacheRef.current);

    if (!frame) return;

    // Trigger a brief deterministic shake only when a new critical alert arrives.
    const criticalCount = frame.alerts.filter((a) => a.severity === 'critical').length;
    if (criticalCount > lastAlertCountRef.current && !reducedMotion) {
      runtime.triggerShake(cameraPathsConfig.limits.shakeDurationSec);
    }
    lastAlertCountRef.current = criticalCount;
  });

  return null;
}

interface ConnectedSceneContentProps {
  runtime: ConnectRuntime;
  reducedMotion: boolean;
  statsRef: { current: RenderStatsSnapshot };
  qualityTier: QualityTierName;
  manualTier: boolean;
  onAutoSelectTier: (tier: QualityTierName) => void;
}

function ConnectedSceneContent({
  runtime,
  reducedMotion,
  statsRef,
  qualityTier,
  manualTier,
  onAutoSelectTier,
}: ConnectedSceneContentProps) {
  const layers = runtime.store.useStore((s) => s.layers);
  const demoMode = runtime.store.useStore((s) => s.flags.demoMode);
  const [worldVersion, setWorldVersion] = useState(0);
  const [framePair, setFramePair] = useState<{ snapshot: Snapshot | null; prevSnapshot: Snapshot | null }>(() => ({
    snapshot: runtime.store.getFrame(),
    prevSnapshot: runtime.store.getPrevFrame(),
  }));

  useEffect(() => {
    const unsubWorld = runtime.subscribeWorld(() => {
      setWorldVersion((v) => v + 1);
    });
    const unsubFrame = runtime.store.subscribeFrame((snapshot, prevSnapshot) => {
      setFramePair((old) =>
        old.snapshot?.tick === snapshot.tick && old.snapshot?.policy === snapshot.policy
          ? old
          : { snapshot, prevSnapshot },
      );
    });
    return () => {
      unsubWorld();
      unsubFrame();
    };
  }, [runtime]);

  const terrainGrids = useMemo(() => {
    void worldVersion;
    return decodeWorldTerrain(runtime.getWorld());
  }, [runtime, worldVersion]);

  const sampleHeight = useMemo(
    () => createTerrainHeightSampler(terrainGrids, terrainConfig),
    [terrainGrids],
  );

  const sampleWorldHeight = useCallback(
    (worldX: number, worldZ: number): number => {
      const half = terrainConfig.grid.sourceSize * 0.5;
      return sampleHeight(worldX + half, worldZ + half);
    },
    [sampleHeight],
  );

  const worldEnvRef = useRef(createDefaultWorldEnv());
  const disturbanceRef = useRef(createDisturbanceBuffer(worldConfig.disturbance.maxSources));

  useEffect(() => {
    runtime.setTerrainSampler(sampleHeight);
  }, [runtime, sampleHeight]);

  const grids = useMemo(() => decodeFrameGrids(framePair.snapshot), [framePair.snapshot]);
  const entities = useMemo(
    () => mapEntitiesToView(framePair.snapshot, framePair.prevSnapshot),
    [framePair.snapshot, framePair.prevSnapshot],
  );
  const routes = useMemo(() => mapRoutesToView(framePair.snapshot), [framePair.snapshot]);
  const hotspots = useMemo(() => mapHotspotsToView(framePair.snapshot), [framePair.snapshot]);
  const thumpers = useMemo(() => mapThumpersToView(framePair.snapshot), [framePair.snapshot]);
  const wormRipples = useMemo(() => mapWormRipplesToView(framePair.snapshot), [framePair.snapshot]);

  const handleSelectEntity = (entity: EntityView) => {
    runtime.store.useStore.getState().selectEntity(entity.id);
    runtime.focusCell(entity.pos);
  };

  const tierSettings = qualityConfig[qualityTier];
  const renderLegacyTerrain =
    !worldConfig.enabled || shouldRenderLegacyTerrain(worldConfig.useLegacyTerrain);

  return (
    <>
      {renderLegacyTerrain ? (
        <>
          <TerrainLighting config={terrainConfig} shadowsEnabled />
          <Terrain
            heights={terrainGrids.heights}
            dune={terrainGrids.dune}
            rock={terrainGrids.rock}
            spice={terrainGrids.spice}
            config={terrainConfig}
            reducedMotion={reducedMotion}
          />
        </>
      ) : null}
      {worldConfig.enabled ? (
        <World
          grids={terrainGrids}
          envRef={worldEnvRef}
          disturbanceRef={disturbanceRef}
          qualityTier={qualityTier}
          useLegacyTerrain={worldConfig.useLegacyTerrain}
          bloomEnabled={tierSettings.bloom}
          reducedMotion={reducedMotion}
          onHeightSamplerReady={runtime.setTerrainSampler}
        />
      ) : null}
      <RiskOverlay
        riskGrid={grids.riskGrid}
        riskHiGrid={grids.riskHiGrid}
        showUpperBound={layers.riskHi}
        gridSize={terrainConfig.grid.sourceSize}
        visible={layers.risk}
        reducedMotion={reducedMotion}
      />
      <Routes
        routes={routes}
        gridSize={terrainConfig.grid.sourceSize}
        sampleHeight={sampleHeight}
        visible={layers.routes}
        reducedMotion={reducedMotion}
      />
      <TrustRings
        entities={entities}
        gridSize={terrainConfig.grid.sourceSize}
        sampleHeight={sampleHeight}
        visible={layers.trust}
        reducedMotion={reducedMotion}
      />
      <Entities
        entities={entities}
        gridSize={terrainConfig.grid.sourceSize}
        sampleHeight={sampleHeight}
        onSelectEntity={handleSelectEntity}
        reducedMotion={reducedMotion}
      />
      <HotspotMarkers
        hotspots={hotspots}
        gridSize={terrainConfig.grid.sourceSize}
        sampleHeight={sampleHeight}
        visible={layers.risk}
        reducedMotion={reducedMotion}
      />
      <Thumpers
        thumpers={thumpers}
        gridSize={terrainConfig.grid.sourceSize}
        sampleHeight={sampleHeight}
        visible={layers.thumpers}
        reducedMotion={reducedMotion}
      />
      <WormRipple
        events={wormRipples}
        gridSize={terrainConfig.grid.sourceSize}
        sampleHeight={sampleHeight}
        visible={layers.risk}
        reducedMotion={reducedMotion}
      />
      <Storms
        stormGrid={grids.stormGrid}
        qualityTier={qualityTier}
        gridSize={terrainConfig.grid.sourceSize}
        visible={layers.storm}
        reducedMotion={reducedMotion}
      />
      <ConnectedFx
        snapshot={framePair.snapshot}
        gridSize={terrainConfig.grid.sourceSize}
        sampleHeight={sampleHeight}
        reducedMotion={reducedMotion}
      />
      <ConnectedCameraDirector
        directorStateRef={runtime.cameraDirectorStateRef}
        flyToRef={runtime.cameraFocusRef}
        reducedMotion={reducedMotion}
        onTickTour={() => {
          runtime.tour.tick();
        }}
      />
      <FrameRefBridge
        runtime={runtime}
        reducedMotion={reducedMotion}
        worldEnvRef={worldEnvRef}
        disturbanceRef={disturbanceRef}
      />
      <CameraRig
        demoMode={demoMode}
        flyToRef={runtime.cameraFocusRef}
        shakeRef={runtime.shakeRef}
        reducedMotion={reducedMotion}
        sampleWorldHeight={sampleWorldHeight}
        onUserInteract={() => {
          if (runtime.tour.getState().active) {
            runtime.tour.pause();
          }
          runtime.clearCameraOverride();
          const state = runtime.store.useStore.getState();
          if (state.flags.demoMode) state.setFlag('demoMode', false);
        }}
      />
      <QualityMonitor
        tier={qualityTier}
        isManual={manualTier}
        statsRef={statsRef}
        onAutoSelectTier={onAutoSelectTier}
      />
      <PostFX bloomEnabled={tierSettings.bloom} config={terrainConfig} />
    </>
  );
}

export interface SentinelSceneRootProps {
  runtime: ConnectRuntime;
}

/**
 * Full wired 3D scene root combining Stream B (Terrain, CameraRig, PostFX, QualityMonitor)
 * with Stream C (Entities, TrustRings, Routes, RiskOverlay, Storms, Hotspots, Thumpers, WormRipple).
 */
export function SentinelSceneRoot({ runtime }: SentinelSceneRootProps) {
  const qualityTier = runtime.store.useStore((s) => s.flags.qualityTier);
  const [manualTier, setManualTier] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const statsRef = useRef<RenderStatsSnapshot>(createInitialRenderStats(qualityTier));

  const tierSettings = qualityConfig[qualityTier];

  const handleAutoSelectTier = (nextTier: QualityTierName) => {
    runtime.store.useStore.getState().setQualityTier(nextTier);
  };

  const handleCycleTier = () => {
    setManualTier(true);
    const current = runtime.store.useStore.getState().flags.qualityTier;
    const order: readonly QualityTierName[] = ['high', 'medium', 'low'];
    const next = order[(order.indexOf(current) + 1) % order.length] ?? 'high';
    runtime.store.useStore.getState().setQualityTier(next);
  };

  return (
    <div
      aria-label={copy.scene.canvasLabel}
      className="fixed inset-0 h-full w-full bg-bg"
      data-testid="scene-canvas"
    >
      <Canvas
        shadows
        dpr={[1, tierSettings.pixelRatioCap]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: ACESFilmicToneMapping,
        }}
        camera={{
          position: [...cameraPathsConfig.limits.defaultPosition],
          fov: worldConfig.camera.fov,
          near: worldConfig.camera.near,
          far: worldConfig.camera.far,
        }}
      >
        <ConnectedSceneContent
          runtime={runtime}
          reducedMotion={reducedMotion}
          statsRef={statsRef}
          qualityTier={qualityTier}
          manualTier={manualTier}
          onAutoSelectTier={handleAutoSelectTier}
        />
      </Canvas>
      <DevStatsOverlay statsRef={statsRef} onCycleTier={handleCycleTier} initialTier={qualityTier} />
    </div>
  );
}
