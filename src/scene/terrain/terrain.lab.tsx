import { useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ACESFilmicToneMapping } from 'three';
import { terrainCopy } from '../../config/copy/terrain.en';
import { qualityConfig } from '../../config/quality.config';
import { terrainConfig } from '../../config/terrain.config';
import { Badge, Chip, Panel } from '../../ui/primitives';
import { CameraRig } from '../camera/CameraRig';
import {
  cameraPathList,
  cameraPathsConfig,
  type CameraPathId,
} from '../camera/cameraPaths.config';
import { PostFX } from '../post/PostFX';
import { DevStatsOverlay, QualityMonitor } from '../post/QualityController';
import {
  createInitialRenderStats,
  useQualityTierState,
  type RenderStatsSnapshot,
} from '../post/qualityState';
import { generateSeededTerrainGrids } from './seededGrids';
import { Terrain, TerrainLighting } from './Terrain';

const LAB_SEEDS = [2027, 42, 777] as const;

export function TerrainLabCanvas() {
  const [activeSeed, setActiveSeed] = useState<number>(LAB_SEEDS[0]);
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [activePathId, setActivePathId] = useState<CameraPathId>(
    cameraPathsConfig.defaultPathId,
  );
  const { tier, isManual, cycleTier, applyAutoTier } = useQualityTierState('high');
  const statsRef = useRef<RenderStatsSnapshot>(createInitialRenderStats('high'));

  const grids = useMemo(
    () => generateSeededTerrainGrids(activeSeed, terrainConfig.grid.sourceSize),
    [activeSeed],
  );

  const tierSettings = qualityConfig[tier];

  return (
    <div className="relative h-full w-full" data-testid="terrain-lab-scene">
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
          fov: 38,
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
        <CameraRig
          demoMode={demoMode}
          activePathId={activePathId}
          onUserInteract={() => {
            if (demoMode) setDemoMode(false);
          }}
        />
        <QualityMonitor
          tier={tier}
          isManual={isManual}
          statsRef={statsRef}
          onAutoSelectTier={applyAutoTier}
        />
        <PostFX bloomEnabled={tierSettings.bloom} config={terrainConfig} />
      </Canvas>

      <DevStatsOverlay statsRef={statsRef} onCycleTier={cycleTier} />

      <div className="pointer-events-auto fixed bottom-margin right-margin z-20 max-w-sm">
        <Panel title={terrainCopy.terrain.labTitle} variant="default">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="warn">{terrainCopy.terrain.mockNote}</Badge>
              <Chip
                tone="spice"
                active={demoMode}
                onClick={() => setDemoMode((prev) => !prev)}
              >
                {demoMode ? terrainCopy.terrain.demoModeLabel : terrainCopy.terrain.freeOrbitLabel}
              </Chip>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {LAB_SEEDS.map((seedValue) => (
                <Chip
                  key={seedValue}
                  tone="water"
                  active={activeSeed === seedValue}
                  onClick={() => setActiveSeed(seedValue)}
                >
                  {terrainCopy.terrain.seedLabel} {seedValue}
                </Chip>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {cameraPathList.map((path) => (
                <Chip
                  key={path.id}
                  tone="trust"
                  active={demoMode && activePathId === path.id}
                  onClick={() => {
                    setActivePathId(path.id);
                    setDemoMode(true);
                  }}
                >
                  {path.label}
                </Chip>
              ))}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export const id = 'terrain';
export const title = 'Terrain & Scene Shell';
export const order = -1;
export const seed = LAB_SEEDS[0];
export const component = TerrainLabCanvas;
