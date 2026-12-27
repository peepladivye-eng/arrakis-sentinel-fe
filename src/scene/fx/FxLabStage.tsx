import { useEffect, useRef, type ReactNode } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { fxCopy } from '../../config/copy/fx.en';
import { fxConfig, resolveFxColor } from '../../config/fx.config';
import { Badge, Chip, Panel } from '../../ui/primitives';

export interface FxLabStageProps {
  title: string;
  progress: number;
  onProgressChange: (value: number) => void;
  playing: boolean;
  onTogglePlaying: () => void;
  onReset: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  expectedCalls: number;
  extraControls?: ReactNode;
  children: ReactNode;
}

function FxGroundPlane() {
  const lab = fxConfig.lab;
  return (
    <group name="fx-lab-ground">
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[lab.gridSize, lab.gridSize, 1, 1]} />
        <meshStandardMaterial
          color={resolveFxColor(lab.planeColorToken)}
          roughness={lab.planeRoughness}
          metalness={lab.planeMetalness}
        />
      </mesh>
      <gridHelper
        args={[
          lab.gridSize,
          lab.groundSegments,
          resolveFxColor(lab.gridMajorToken),
          resolveFxColor(lab.gridMinorToken),
        ]}
        position={[0, 0.01, 0]}
      />
    </group>
  );
}

function FxProgressDriver({
  playing,
  progress,
  onProgressChange,
}: {
  playing: boolean;
  progress: number;
  onProgressChange: (value: number) => void;
}) {
  const progressRef = useRef(progress);
  const playingRef = useRef(playing);
  const callbackRef = useRef(onProgressChange);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    callbackRef.current = onProgressChange;
  }, [onProgressChange]);

  useFrame((_, delta) => {
    if (!playingRef.current) return;
    const next = (progressRef.current + delta * fxConfig.lab.defaultPlaySpeed) % 1;
    progressRef.current = next;
    callbackRef.current(next);
  });

  return null;
}

function FxDrawCallReporter({
  targetRef,
}: {
  targetRef: React.RefObject<HTMLSpanElement | null>;
}) {
  const { gl } = useThree();
  const lastRef = useRef(-1);

  useFrame(() => {
    const calls = gl.info.render.calls;
    if (calls !== lastRef.current && targetRef.current) {
      lastRef.current = calls;
      targetRef.current.textContent = String(calls);
    }
  });

  return null;
}

/**
 * Shared stage for Lane H FX lab pages.
 * Renders a seeded dark Arrakis reference ground, OrbitControls, live draw-call readout,
 * and a progress slider using src/ui/primitives only.
 */
export function FxLabStage({
  title,
  progress,
  onProgressChange,
  playing,
  onTogglePlaying,
  onReset,
  reducedMotion,
  onToggleReducedMotion,
  expectedCalls,
  extraControls,
  children,
}: FxLabStageProps) {
  const lab = fxConfig.lab;
  const drawCallsRef = useRef<HTMLSpanElement | null>(null);

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        camera={{
          position: [...lab.cameraPosition],
          fov: lab.cameraFov,
          near: lab.cameraNear,
          far: lab.cameraFar,
        }}
      >
        <color attach="background" args={[resolveFxColor(lab.backgroundToken)]} />
        <ambientLight
          color={resolveFxColor(lab.ambientColorToken)}
          intensity={lab.ambientIntensity}
        />
        <directionalLight
          color={resolveFxColor(lab.directionalColorToken)}
          intensity={lab.directionalIntensity}
          position={[...lab.directionalPosition]}
        />
        <OrbitControls
          makeDefault
          maxPolarAngle={Math.PI * lab.maxPolarAngleRatio}
          minDistance={lab.minDistance}
          maxDistance={lab.maxDistance}
        />
        <FxGroundPlane />
        {children}
        <FxProgressDriver
          playing={playing}
          progress={progress}
          onProgressChange={onProgressChange}
        />
        <FxDrawCallReporter targetRef={drawCallsRef} />
      </Canvas>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-margin p-margin">
        <Panel title={title} className="pointer-events-auto w-full max-w-2xl">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="warn">{fxCopy.fx.badges.mock}</Badge>
              <Badge tone="water">
                {fxCopy.fx.badges.drawCalls}{' '}
                <span ref={drawCallsRef}>0</span>
              </Badge>
              <Badge tone="trust">
                {fxCopy.fx.badges.budget} {expectedCalls}/{fxConfig.budget.maxDrawCalls}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex flex-1 items-center gap-3 font-mono text-xs text-text-dim">
                <span className="shrink-0">{fxCopy.fx.controls.progress}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={lab.progressStep}
                  value={progress}
                  onChange={(event) => onProgressChange(Number(event.target.value))}
                  aria-label={fxCopy.fx.controls.progress}
                  className="h-1.5 w-full cursor-pointer accent-spice"
                />
                <span className="w-10 text-right text-text">{progress.toFixed(2)}</span>
              </label>

              <Chip active={playing} tone="spice" onClick={onTogglePlaying}>
                {playing ? fxCopy.fx.controls.pause : fxCopy.fx.controls.play}
              </Chip>
              <Chip active={false} tone="water" onClick={onReset}>
                {fxCopy.fx.controls.reset}
              </Chip>
              <Chip active={reducedMotion} tone="trust" onClick={onToggleReducedMotion}>
                {fxCopy.fx.controls.reducedMotion}
              </Chip>
            </div>

            {extraControls && (
              <div className="flex flex-wrap items-center gap-2 border-t border-panel-border pt-2">
                {extraControls}
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
