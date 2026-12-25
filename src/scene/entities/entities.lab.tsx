import { useMemo, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import type { QualityTierName } from '../../config/quality.config';
import { Badge, Chip, Panel } from '../../ui/primitives';
import { getSceneColor, sceneConfig } from '../scene.config';
import { HotspotMarkers, RiskOverlay, Storms, Thumpers, WormRipple } from '../overlays';
import { Entities } from './Entities';
import { buildEntitiesLabFixtures, ENTITIES_LAB_SEED } from './fixtures';
import { Routes } from './Routes';
import { TrustRings } from './TrustRings';
import type { EntityView } from './types';

function GroundPlane({ size }: { size: number }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[size, size, 1, 1]} />
        <meshStandardMaterial
          color={getSceneColor(sceneConfig.plane.colorToken)}
          roughness={sceneConfig.plane.roughness}
          metalness={sceneConfig.plane.metalness}
        />
      </mesh>
      <gridHelper
        args={[size, 16, getSceneColor('line'), getSceneColor('surface-2')]}
        position={[0, 0.01, 0]}
      />
    </group>
  );
}

export function EntitiesLabCanvas() {
  const fixtures = useMemo(() => buildEntitiesLabFixtures(ENTITIES_LAB_SEED), []);
  const [showRisk, setShowRisk] = useState(true);
  const [showUpperBound, setShowUpperBound] = useState(true);
  const [showStorms, setShowStorms] = useState(true);
  const [showTrustRings, setShowTrustRings] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const [showThumpers, setShowThumpers] = useState(true);
  const [showWormRipple, setShowWormRipple] = useState(true);
  const [qualityTier, setQualityTier] = useState<QualityTierName>('high');
  const [selected, setSelected] = useState<EntityView | null>(null);

  const bgColor = getSceneColor(sceneConfig.backgroundColorToken);
  const ambientColor = getSceneColor(sceneConfig.lights.ambientColorToken);
  const directionalColor = getSceneColor(sceneConfig.lights.directionalColorToken);

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        camera={{
          position: [0, 46, 50],
          fov: sceneConfig.camera.fov,
          near: sceneConfig.camera.near,
          far: sceneConfig.camera.far,
        }}
      >
        <color attach="background" args={[bgColor]} />
        <ambientLight color={ambientColor} intensity={sceneConfig.lights.ambientIntensity} />
        <directionalLight
          color={directionalColor}
          intensity={sceneConfig.lights.directionalIntensity}
          position={[...sceneConfig.lights.directionalPosition]}
          castShadow
        />
        <OrbitControls makeDefault maxPolarAngle={Math.PI * 0.48} minDistance={14} maxDistance={110} />

        <GroundPlane size={fixtures.gridSize} />
        <RiskOverlay
          riskGrid={fixtures.riskGrid}
          riskHiGrid={fixtures.riskHiGrid}
          showUpperBound={showUpperBound}
          gridSize={fixtures.gridSize}
          visible={showRisk}
        />
        <Routes routes={fixtures.routes} gridSize={fixtures.gridSize} visible={showRoutes} />
        <TrustRings
          entities={fixtures.entities}
          gridSize={fixtures.gridSize}
          visible={showTrustRings}
        />
        <Entities
          entities={fixtures.entities}
          gridSize={fixtures.gridSize}
          onSelectEntity={setSelected}
        />
        <HotspotMarkers
          hotspots={fixtures.hotspots}
          gridSize={fixtures.gridSize}
          visible={showHotspots}
        />
        <Thumpers
          thumpers={fixtures.thumpers}
          gridSize={fixtures.gridSize}
          visible={showThumpers}
        />
        <WormRipple
          events={fixtures.wormRipples}
          gridSize={fixtures.gridSize}
          visible={showWormRipple}
        />
        <Storms
          stormGrid={fixtures.stormGrid}
          qualityTier={qualityTier}
          gridSize={fixtures.gridSize}
          seed={fixtures.seed}
          visible={showStorms}
        />
      </Canvas>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-margin p-margin">
        <Panel title="Layers & Quality" className="pointer-events-auto max-w-2xl">
          <div className="flex flex-wrap gap-2">
            <Chip active={showRisk} tone="threat" onClick={() => setShowRisk((v) => !v)}>
              Risk
            </Chip>
            <Chip
              active={showUpperBound}
              tone="warn"
              onClick={() => setShowUpperBound((v) => !v)}
            >
              R_hi bound
            </Chip>
            <Chip active={showStorms} tone="spice" onClick={() => setShowStorms((v) => !v)}>
              Storms
            </Chip>
            <Chip
              active={showTrustRings}
              tone="trust"
              onClick={() => setShowTrustRings((v) => !v)}
            >
              Trust rings
            </Chip>
            <Chip active={showRoutes} tone="water" onClick={() => setShowRoutes((v) => !v)}>
              Routes
            </Chip>
            <Chip active={showHotspots} tone="threat" onClick={() => setShowHotspots((v) => !v)}>
              Hotspots
            </Chip>
            <Chip active={showThumpers} tone="warn" onClick={() => setShowThumpers((v) => !v)}>
              Thumpers
            </Chip>
            <Chip
              active={showWormRipple}
              tone="threat"
              onClick={() => setShowWormRipple((v) => !v)}
            >
              Worm ripple
            </Chip>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-panel-border pt-2">
            <Badge tone="water">TIER</Badge>
            {(['high', 'medium', 'low'] as const).map((tier) => (
              <Chip
                key={tier}
                active={qualityTier === tier}
                tone="spice"
                onClick={() => setQualityTier(tier)}
              >
                {tier}
              </Chip>
            ))}
          </div>
        </Panel>

        {selected && (
          <Panel title={selected.id} className="pointer-events-auto min-w-52">
            <div className="flex flex-col gap-1 font-mono text-xs text-text-dim">
              <span>kind: {selected.kind}</span>
              <span>status: {selected.status}</span>
              <span>trust: {selected.trust.toFixed(2)}</span>
              <span>
                pos: [{selected.pos[0]}, {selected.pos[1]}]
              </span>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

export const id = 'entities-and-overlays';
export const title = 'Entities & Overlays (Stream C)';
export const order = 10;
export const seed = ENTITIES_LAB_SEED;
export const component = EntitiesLabCanvas;
