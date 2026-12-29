import { useEffect, useMemo, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping, MeshStandardMaterial, PlaneGeometry } from 'three';
import { fxCopy } from '../../../config/copy/fx.en';
import {
  qualityConfig,
  qualityTierOrder,
  type QualityTierName,
} from '../../../config/quality.config';
import { worldConfig } from '../../../config/world.config';
import { theme } from '../../../theme/theme';
import { Badge, Chip, Panel } from '../../../ui/primitives';
import { createDefaultWorldEnv, createDisturbanceBuffer } from '../types';
import { applySandDisturbance, type SandDisturbanceHandle } from './applySandDisturbance';
import { DustPlume } from './DustPlume';
import { SandGrains } from './SandGrains';
import { buildSandLabFixtures, populateSandLabDisturbances } from './sandFixtures';
import { TremorRidge } from './TremorRidge';

const LAB_SEED = worldConfig.sand.defaultSeed;

interface SandLabWindowState {
  ready: boolean;
  tier: QualityTierName;
  progress: number;
  drawCalls: number;
  activeSources: number;
}

declare global {
  interface Window {
    __ARRAKIS_SAND_LAB__?: SandLabWindowState;
  }
}

function parseQueryTier(): QualityTierName {
  if (typeof window === 'undefined') return 'high';
  const raw = new URLSearchParams(window.location.search).get('tier');
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  return 'high';
}

function SandLabGround({
  disturbanceRef,
  envRef,
  qualityTier,
  reducedMotion,
}: {
  disturbanceRef: { current: ReturnType<typeof createDisturbanceBuffer> };
  envRef: { current: ReturnType<typeof createDefaultWorldEnv> };
  qualityTier: QualityTierName;
  reducedMotion: boolean;
}) {
  const lab = worldConfig.sand.lab;

  const geometry = useMemo(() => {
    const geom = new PlaneGeometry(
      lab.planeSize,
      lab.planeSize,
      lab.planeSegments,
      lab.planeSegments,
    );
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, [lab.planeSize, lab.planeSegments]);

  const material = useMemo(() => {
    return new MeshStandardMaterial({
      color: theme.scene.sand.base,
      roughness: 0.94,
      metalness: 0.02,
    });
  }, []);

  const handleRef = useRef<SandDisturbanceHandle | null>(null);
  const reducedMotionRef = useRef(reducedMotion);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const handle = applySandDisturbance({
      material,
      disturbanceRef,
      envRef,
      qualityTier,
    });
    handleRef.current = handle;
    return () => {
      handleRef.current = null;
      handle.dispose();
    };
  }, [material, disturbanceRef, envRef, qualityTier]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(() => {
    const t = reducedMotionRef.current ? 0 : envRef.current.timeSec;
    handleRef.current?.update(disturbanceRef.current, t);
  });

  return <mesh name="sand-lab-ground" geometry={geometry} material={material} receiveShadow />;
}

function SandLabDriver({
  fixture,
  tier,
  playing,
  progress,
  reducedMotion,
  onProgressChange,
  envRef,
  disturbanceRef,
  drawCallsNodeRef,
}: {
  fixture: ReturnType<typeof buildSandLabFixtures>;
  tier: QualityTierName;
  playing: boolean;
  progress: number;
  reducedMotion: boolean;
  onProgressChange: (next: number) => void;
  envRef: { current: ReturnType<typeof createDefaultWorldEnv> };
  disturbanceRef: { current: ReturnType<typeof createDisturbanceBuffer> };
  drawCallsNodeRef: React.RefObject<HTMLSpanElement | null>;
}) {
  const { gl } = useThree();
  const progressRef = useRef(progress);
  const playingRef = useRef(playing);
  const reducedMotionRef = useRef(reducedMotion);
  const onProgressRef = useRef(onProgressChange);
  const frameCountRef = useRef(0);
  const lastCallsRef = useRef(-1);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    onProgressRef.current = onProgressChange;
  }, [onProgressChange]);

  useFrame((_, delta) => {
    let p = progressRef.current;
    if (playingRef.current && !reducedMotionRef.current) {
      p = (p + delta / worldConfig.sand.lab.durationSec) % 1;
      progressRef.current = p;
      onProgressRef.current(p);
    }

    const env = envRef.current;
    env.timeSec = reducedMotionRef.current ? 0 : p * worldConfig.sand.lab.durationSec;

    const buf = disturbanceRef.current;
    populateSandLabDisturbances(buf, fixture, p);

    const calls = gl.info.render.calls;
    if (calls !== lastCallsRef.current && drawCallsNodeRef.current) {
      lastCallsRef.current = calls;
      drawCallsNodeRef.current.textContent = String(calls);
    }

    frameCountRef.current += 1;
    if (frameCountRef.current >= 4 && calls > 0) {
      window.__ARRAKIS_SAND_LAB__ = {
        ready: true,
        tier,
        progress: p,
        drawCalls: calls,
        activeSources: buf.count,
      };
    }
  });

  return null;
}

export function SandDynamicsLab() {
  const lab = worldConfig.sand.lab;
  const [tier, setTier] = useState<QualityTierName>(() => parseQueryTier());
  const [progress, setProgress] = useState<number>(lab.defaultProgress);
  const [playing, setPlaying] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const fixture = useMemo(() => buildSandLabFixtures(LAB_SEED), []);
  const envRef = useRef(createDefaultWorldEnv());
  const disturbanceRef = useRef(createDisturbanceBuffer(worldConfig.disturbance.maxSources));
  const drawCallsNodeRef = useRef<HTMLSpanElement | null>(null);

  // Seed buffer immediately on mount so frame 0 has active disturbances.
  useEffect(() => {
    populateSandLabDisturbances(disturbanceRef.current, fixture, lab.defaultProgress);
  }, [fixture, lab.defaultProgress]);

  const sunPos: [number, number, number] = [
    worldConfig.sun.dir[0] * worldConfig.sun.distance,
    worldConfig.sun.dir[1] * worldConfig.sun.distance,
    worldConfig.sun.dir[2] * worldConfig.sun.distance,
  ];

  return (
    <div className="relative h-full w-full" data-testid="sand-lab-scene">
      <Canvas
        shadows
        dpr={[1, qualityConfig[tier].pixelRatioCap]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: ACESFilmicToneMapping,
        }}
        camera={{
          position: [...lab.cameraPosition],
          fov: worldConfig.camera.fov,
          near: worldConfig.camera.near,
          far: worldConfig.camera.far,
        }}
      >
        <color attach="background" args={[theme.scene.fog.clear]} />
        <fog attach="fog" args={[theme.scene.fog.horizon, 45, 190]} />
        <hemisphereLight
          args={[theme.scene.sky.zenith, theme.scene.sky.ground, 0.85]}
        />
        <directionalLight
          color={theme.scene.sky[worldConfig.sun.colorToken]}
          intensity={worldConfig.sun.intensity}
          position={sunPos}
        />
        <OrbitControls
          makeDefault
          target={[...lab.cameraTarget]}
          minDistance={worldConfig.camera.minDistance}
          maxDistance={worldConfig.camera.maxDistance * 0.5}
          maxPolarAngle={worldConfig.camera.maxPolarAngleRad}
        />

        <SandLabDriver
          fixture={fixture}
          tier={tier}
          playing={playing}
          progress={progress}
          reducedMotion={reducedMotion}
          onProgressChange={setProgress}
          envRef={envRef}
          disturbanceRef={disturbanceRef}
          drawCallsNodeRef={drawCallsNodeRef}
        />

        <SandLabGround
          disturbanceRef={disturbanceRef}
          envRef={envRef}
          qualityTier={tier}
          reducedMotion={reducedMotion}
        />
        <TremorRidge
          disturbanceRef={disturbanceRef}
          envRef={envRef}
          qualityTier={tier}
          reducedMotion={reducedMotion}
        />
        <SandGrains
          disturbanceRef={disturbanceRef}
          envRef={envRef}
          qualityTier={tier}
          seed={LAB_SEED}
          reducedMotion={reducedMotion}
        />
        <DustPlume
          disturbanceRef={disturbanceRef}
          envRef={envRef}
          qualityTier={tier}
          seed={LAB_SEED}
          reducedMotion={reducedMotion}
        />
      </Canvas>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-margin p-margin">
        <Panel title="Sand Dynamics (W3)" className="pointer-events-auto w-full max-w-2xl">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="warn">{fxCopy.fx.badges.mock}</Badge>
              <Badge tone="water">
                {fxCopy.fx.badges.drawCalls}{' '}
                <span ref={drawCallsNodeRef}>0</span>
              </Badge>
              <Badge tone="trust">
                {fxCopy.fx.badges.budget} {worldConfig.sand.budgetMaxDrawCalls}/{worldConfig.sand.budgetMaxDrawCalls}
              </Badge>
              <Badge tone="spice">
                {`${worldConfig.sand.tiers[tier].grainCount} GRAINS / ${worldConfig.sand.tiers[tier].plumeCount} PLUMES`}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex flex-1 items-center gap-3 font-mono text-xs text-text-dim">
                <span className="shrink-0">{fxCopy.fx.controls.progress}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={progress}
                  onChange={(event) => setProgress(Number(event.target.value))}
                  aria-label={fxCopy.fx.controls.progress}
                  className="h-1.5 w-full cursor-pointer accent-spice"
                />
                <span className="w-10 text-right text-text">{progress.toFixed(2)}</span>
              </label>

              <Chip active={playing} tone="spice" onClick={() => setPlaying((v) => !v)}>
                {playing ? fxCopy.fx.controls.pause : fxCopy.fx.controls.play}
              </Chip>
              <Chip active={false} tone="water" onClick={() => setProgress(lab.defaultProgress)}>
                {fxCopy.fx.controls.reset}
              </Chip>
              <Chip
                active={reducedMotion}
                tone="trust"
                onClick={() => setReducedMotion((v) => !v)}
              >
                {fxCopy.fx.controls.reducedMotion}
              </Chip>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-panel-border pt-2">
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

export const id = 'sand';
export const title = 'Sand Dynamics Lab (W3)';
export const order = 25;
export const seed = LAB_SEED;
export const component = SandDynamicsLab;
