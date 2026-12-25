import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { Mesh } from 'three';
import { copy } from '../config/copy.en';
import { getSceneColor, sceneConfig } from './scene.config';

interface FlatGroundPlaneProps {
  tickRef: { current: number };
}

function FlatGroundPlane({ tickRef }: FlatGroundPlaneProps) {
  const meshRef = useRef<Mesh | null>(null);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    // Read scene state through refs only — zero React re-renders per frame (AGENTS.md F9).
    const _currentTick = tickRef.current;
    void _currentTick;
    mesh.position.y =
      Math.sin(state.clock.elapsedTime * sceneConfig.motion.ambientPulseHz * Math.PI * 2) *
      sceneConfig.motion.ambientPulseAmplitude;
  });

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry
        args={[
          sceneConfig.plane.width,
          sceneConfig.plane.depth,
          sceneConfig.plane.segments,
          sceneConfig.plane.segments,
        ]}
      />
      <meshStandardMaterial
        color={getSceneColor(sceneConfig.plane.colorToken)}
        roughness={sceneConfig.plane.roughness}
        metalness={sceneConfig.plane.metalness}
      />
    </mesh>
  );
}

export interface SceneCanvasProps {
  tickRef: { current: number };
}

export function SceneCanvas({ tickRef }: SceneCanvasProps) {
  const bgColor = getSceneColor(sceneConfig.backgroundColorToken);
  const ambientColor = getSceneColor(sceneConfig.lights.ambientColorToken);
  const directionalColor = getSceneColor(sceneConfig.lights.directionalColorToken);

  return (
    <div
      aria-label={copy.scene.canvasLabel}
      className="fixed inset-0 h-full w-full bg-bg"
      data-testid="scene-canvas"
    >
      <Canvas
        camera={{
          position: [...sceneConfig.camera.position],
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
        />
        <FlatGroundPlane tickRef={tickRef} />
      </Canvas>
    </div>
  );
}
