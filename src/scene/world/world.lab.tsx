import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping } from 'three';
import { worldCopy } from '../../config/copy/world.en';
import {
  qualityConfig,
  qualityTierOrder,
  type QualityTierName,
} from '../../config/quality.config';
import { terrainConfig } from '../../config/terrain.config';
import {
  resolveWorldCameraPreset,
  worldCameraPresetList,
  worldConfig,
  type WorldCameraPresetId,
} from '../../config/world.config';
import { Badge, Chip, Panel } from '../../ui/primitives';
import { CameraRig } from '../camera/CameraRig';
import type { Vec3Tuple } from '../camera/cameraPaths.config';
import { Entities } from '../entities/Entities';
import { buildEntitiesLabFixtures } from '../entities/fixtures';
import type { HeightSampler, HotspotView, WormRippleEvent } from '../entities/types';
import { HotspotMarkers, Storms, WormRipple } from '../overlays';
import { PostFX } from '../post/PostFX';
import { DevStatsOverlay, QualityMonitor } from '../post/QualityController';
import {
  createInitialRenderStats,
  type RenderStatsSnapshot,
} from '../post/qualityState';
import { generateSeededTerrainGrids } from '../terrain/seededGrids';
import { Terrain, type TerrainGrids, TerrainLighting } from '../terrain/Terrain';
import {
  createDefaultWorldEnv,
  createDisturbanceBuffer,
  pushDisturbance,
} from './types';
import { shouldRenderLegacyTerrain } from './legacy';
import { World } from './World';

const LAB_SEED = 2027;
const STORM_START_TICK = 120;
const WORM_START_TICK = 150;

interface WorldLabReadyState {
  ready: boolean;
  preset: WorldCameraPresetId;
  tier: QualityTierName;
  tick: number;
  drawCalls: number;
  triangles: number;
}

declare global {
  interface Window {
    __ARRAKIS_WORLD_LAB__?: WorldLabReadyState;
  }
}

function parseQueryPreset(): WorldCameraPresetId {
  if (typeof window === 'undefined') return 'overview';
  const params = new URLSearchParams(window.location.search);
  return resolveWorldCameraPreset(params.get('preset')).id;
}

function parseQueryTier(): QualityTierName {
  if (typeof window === 'undefined') return 'high';
  const raw = new URLSearchParams(window.location.search).get('tier');
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  return 'high';
}

function parseQueryTick(presetId: WorldCameraPresetId): number {
  if (typeof window === 'undefined') return worldConfig.presets[presetId].defaultTick;
  const raw = new URLSearchParams(window.location.search).get('tick');
  if (raw !== null) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return worldConfig.presets[presetId].defaultTick;
}

function createLabHeightSampler(grids: TerrainGrids): HeightSampler {
  const size = terrainConfig.grid.sourceSize;
  const maxIdx = size - 1;
  const hScale = terrainConfig.grid.heightScale;
  const dScale = terrainConfig.grid.duneReliefScale;

  return (cellX: number, cellY: number): number => {
    const cx = Math.max(0, Math.min(maxIdx, cellX));
    const cy = Math.max(0, Math.min(maxIdx, cellY));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(maxIdx, x0 + 1);
    const y1 = Math.min(maxIdx, y0 + 1);
    const tx = cx - x0;
    const ty = cy - y0;

    const at = (x: number, y: number): number => {
      const idx = y * size + x;
      return (grids.heights[idx] ?? 0) * hScale + (grids.dune[idx] ?? 0) * (1 - (grids.rock[idx] ?? 0)) * dScale;
    };

    const top = at(x0, y0) * (1 - tx) + at(x1, y0) * tx;
    const bot = at(x0, y1) * (1 - tx) + at(x1, y1) * tx;
    return top * (1 - ty) + bot * ty;
  };
}

/**
 * Deterministic storm intensity grid centered around a drifting front when tick >= 120.
 */
function buildSeededStormGrid(tick: number, size: number): Float32Array {
  const out = new Float32Array(size * size);
  const stormActive = tick >= STORM_START_TICK && tick < STORM_START_TICK + 48;
  const progress = stormActive ? (tick - STORM_START_TICK) / 48 : 0;
  const centerX = stormActive ? 22 + progress * 24 : 8;
  const centerY = stormActive ? 30 - progress * 10 : 8;
  const peak = stormActive ? 0.92 : 0.14;
  const sigmaSq = stormActive ? 140 : 48;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x - centerX;
      const dy = y - centerY;
      const v = peak * Math.exp(-(dx * dx + dy * dy) / sigmaSq);
      out[y * size + x] = v > 1 ? 1 : v;
    }
  }
  return out;
}

function buildSeededHotspots(tick: number): HotspotView[] {
  const wormActive = tick >= WORM_START_TICK && tick < WORM_START_TICK + 40;
  if (wormActive) {
    return [
      { cell: [36, 30], p: 0.92 },
      { cell: [28, 36], p: 0.56 },
    ];
  }
  return [{ cell: [40, 26], p: 0.34 }];
}

function buildSeededWormEvents(tick: number): WormRippleEvent[] {
  const wormActive = tick >= WORM_START_TICK && tick < WORM_START_TICK + 40;
  if (!wormActive) return [];
  return [
    {
      id: `lab-worm-${tick}`,
      cell: [36, 30],
      maxRadius: 9.5,
    },
  ];
}

function LabPresetBridge({
  preset,
  tier,
  tick,
  statsRef,
  flyToRef,
  worldEnvRef,
  disturbanceRef,
  stormGrid,
  hotspots,
}: {
  preset: WorldCameraPresetId;
  tier: QualityTierName;
  tick: number;
  statsRef: { current: RenderStatsSnapshot };
  flyToRef: { current: { position: Vec3Tuple; target: Vec3Tuple } | null };
  worldEnvRef: { current: ReturnType<typeof createDefaultWorldEnv> };
  disturbanceRef: { current: ReturnType<typeof createDisturbanceBuffer> };
  stormGrid: Float32Array;
  hotspots: HotspotView[];
}) {
  const { camera } = useThree();
  const appliedPresetRef = useRef<WorldCameraPresetId | null>(null);
  const frameCountRef = useRef<number>(0);

  useEffect(() => {
    const spec = worldConfig.presets[preset];
    if (appliedPresetRef.current === null) {
      camera.position.set(spec.position[0], spec.position[1], spec.position[2]);
      camera.lookAt(spec.target[0], spec.target[1], spec.target[2]);
    }
    flyToRef.current = {
      position: [...spec.position],
      target: [...spec.target],
    };
    appliedPresetRef.current = preset;
    frameCountRef.current = 0;
  }, [preset, camera, flyToRef]);

  useFrame((state) => {
    const env = worldEnvRef.current;
    env.timeSec = state.clock.elapsedTime;
    env.weather.stormField = stormGrid;
    const isStorm = tick >= STORM_START_TICK && tick < STORM_START_TICK + 48;
    const density = isStorm ? 0.78 : worldConfig.weather.baseDensity;
    env.weather.density01 = density;
    env.weather.visibilityM =
      worldConfig.weather.clearVisibilityM +
      (worldConfig.weather.stormMinVisibilityM - worldConfig.weather.clearVisibilityM) * density;

    const buf = disturbanceRef.current;
    buf.count = 0;
    const half = worldConfig.region.size * 0.5;
    hotspots.forEach((hs, idx) => {
      pushDisturbance(
        buf,
        `lab-worm-${idx}`,
        hs.cell[0] - half,
        hs.cell[1] - half,
        worldConfig.disturbance.wormRadius,
        hs.p,
        'worm',
      );
    });
    if (isStorm) {
      pushDisturbance(
        buf,
        'lab-storm',
        0,
        -2,
        worldConfig.disturbance.stormRadius,
        worldConfig.disturbance.stormStrength,
        'storm',
      );
    }

    frameCountRef.current += 1;
    if (frameCountRef.current >= 6 && statsRef.current.drawCalls > 0) {
      window.__ARRAKIS_WORLD_LAB__ = {
        ready: true,
        preset,
        tier,
        tick,
        drawCalls: statsRef.current.drawCalls,
        triangles: statsRef.current.triangles,
      };
    }
  });

  return null;
}

export function WorldLabCanvas() {
  const [preset, setPreset] = useState<WorldCameraPresetId>(() => parseQueryPreset());
  const [tier, setTier] = useState<QualityTierName>(() => parseQueryTier());
  const [tick, setTick] = useState<number>(() => parseQueryTick(parseQueryPreset()));

  const statsRef = useRef<RenderStatsSnapshot>(createInitialRenderStats(tier));
  const worldEnvRef = useRef(createDefaultWorldEnv());
  const disturbanceRef = useRef(createDisturbanceBuffer(worldConfig.disturbance.maxSources));
  const flyToRef = useRef<{ position: Vec3Tuple; target: Vec3Tuple } | null>(null);

  const grids = useMemo(
    () => generateSeededTerrainGrids(LAB_SEED, terrainConfig.grid.sourceSize),
    [],
  );
  const sampleHeight = useMemo(() => createLabHeightSampler(grids), [grids]);
  const sampleWorldHeight = useCallback(
    (wx: number, wz: number): number => {
      const half = worldConfig.region.size * 0.5;
      return sampleHeight(wx + half, wz + half);
    },
    [sampleHeight],
  );

  const fixtures = useMemo(
    () => buildEntitiesLabFixtures(LAB_SEED, terrainConfig.grid.sourceSize),
    [],
  );
  const stormGrid = useMemo(
    () => buildSeededStormGrid(tick, terrainConfig.grid.sourceSize),
    [tick],
  );
  const hotspots = useMemo(() => buildSeededHotspots(tick), [tick]);
  const wormEvents = useMemo(() => buildSeededWormEvents(tick), [tick]);

  const tierSettings = qualityConfig[tier];
  const activePreset = worldConfig.presets[preset];
  const renderLegacy = shouldRenderLegacyTerrain(worldConfig.useLegacyTerrain);

  const handleSelectPreset = (nextId: WorldCameraPresetId) => {
    setPreset(nextId);
    setTick(worldConfig.presets[nextId].defaultTick);
  };

  const handleCycleTier = () => {
    const next = qualityTierOrder[(qualityTierOrder.indexOf(tier) + 1) % qualityTierOrder.length] ?? 'high';
    setTier(next);
  };

  return (
    <div className="relative h-full w-full" data-testid="world-lab-scene">
      <Canvas
        shadows
        dpr={[1, tierSettings.pixelRatioCap]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: ACESFilmicToneMapping,
        }}
        camera={{
          position: [...activePreset.position],
          fov: worldConfig.camera.fov,
          near: worldConfig.camera.near,
          far: worldConfig.camera.far,
        }}
      >
        {renderLegacy ? (
          <>
            <TerrainLighting config={terrainConfig} shadowsEnabled />
            <Terrain
              heights={grids.heights}
              dune={grids.dune}
              rock={grids.rock}
              spice={grids.spice}
              config={terrainConfig}
            />
          </>
        ) : null}
        <World
          grids={grids}
          envRef={worldEnvRef}
          disturbanceRef={disturbanceRef}
          qualityTier={tier}
          useLegacyTerrain={worldConfig.useLegacyTerrain}
          bloomEnabled={tierSettings.bloom}
          seed={LAB_SEED}
        />
        <Entities
          entities={fixtures.entities}
          gridSize={terrainConfig.grid.sourceSize}
          sampleHeight={sampleHeight}
        />
        <HotspotMarkers
          hotspots={hotspots}
          gridSize={terrainConfig.grid.sourceSize}
          sampleHeight={sampleHeight}
          visible
        />
        <WormRipple
          events={wormEvents}
          gridSize={terrainConfig.grid.sourceSize}
          sampleHeight={sampleHeight}
          visible={wormEvents.length > 0}
          loop
        />
        <Storms
          stormGrid={stormGrid}
          qualityTier={tier}
          gridSize={terrainConfig.grid.sourceSize}
          seed={LAB_SEED}
          visible={tick >= STORM_START_TICK}
        />
        <LabPresetBridge
          preset={preset}
          tier={tier}
          tick={tick}
          statsRef={statsRef}
          flyToRef={flyToRef}
          worldEnvRef={worldEnvRef}
          disturbanceRef={disturbanceRef}
          stormGrid={stormGrid}
          hotspots={hotspots}
        />
        <CameraRig
          demoMode={false}
          flyToRef={flyToRef}
          reducedMotion
          sampleWorldHeight={sampleWorldHeight}
        />
        <QualityMonitor
          tier={tier}
          isManual
          statsRef={statsRef}
          onAutoSelectTier={() => undefined}
        />
        <PostFX bloomEnabled={tierSettings.bloom} config={terrainConfig} />
      </Canvas>

      <DevStatsOverlay statsRef={statsRef} onCycleTier={handleCycleTier} initialTier={tier} />

      <div className="pointer-events-auto fixed bottom-margin right-margin z-20 max-w-md">
        <Panel title={worldCopy.world.labTitle} variant="default">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="warn">{worldCopy.world.mockNote}</Badge>
              <Badge tone={renderLegacy ? 'spice' : 'trust'}>
                {renderLegacy
                  ? worldCopy.world.legacyTerrainBadge
                  : worldCopy.world.worldTerrainBadge}
              </Badge>
              <Badge tone="water">
                {worldCopy.world.tickLabel} {tick}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {worldCameraPresetList.map((item) => (
                <Chip
                  key={item.id}
                  tone="spice"
                  active={preset === item.id}
                  onClick={() => handleSelectPreset(item.id)}
                >
                  {worldCopy.world.presets[item.id]}
                </Chip>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {qualityTierOrder.map((t) => (
                <Chip key={t} tone="trust" active={tier === t} onClick={() => setTier(t)}>
                  {qualityConfig[t].label}
                </Chip>
              ))}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export const id = 'world';
export const title = 'World Contract Lab';
export const order = 0;
export const seed = LAB_SEED;
export const component = WorldLabCanvas;
