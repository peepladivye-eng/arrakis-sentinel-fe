import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { Mesh } from 'three';
import { getSceneColor, sceneConfig } from './scene.config';

const LAB_FIXTURE = {
  seed: 2027,
  planeSize: 32,
  markerSize: 2.5,
  markerHeight: 1.5,
  rotationSpeedRadPerSec: 0.35,
} as const;

function PlaceholderLabScene() {
  const markerRef = useRef<Mesh | null>(null);

  useFrame((_, delta) => {
    const marker = markerRef.current;
    if (!marker) return;
    marker.rotation.y += delta * LAB_FIXTURE.rotationSpeedRadPerSec;
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[LAB_FIXTURE.planeSize, LAB_FIXTURE.planeSize, 1, 1]} />
        <meshStandardMaterial
          color={getSceneColor(sceneConfig.plane.colorToken)}
          roughness={sceneConfig.plane.roughness}
          metalness={sceneConfig.plane.metalness}
        />
      </mesh>
      <mesh
        ref={markerRef}
        position={[0, LAB_FIXTURE.markerHeight / 2 + 0.5, 0]}
        castShadow
      >
        <boxGeometry
          args={[LAB_FIXTURE.markerSize, LAB_FIXTURE.markerHeight, LAB_FIXTURE.markerSize]}
        />
        <meshStandardMaterial color={getSceneColor('spice')} roughness={0.5} metalness={0.15} />
      </mesh>
    </group>
  );
}

export function PlaceholderLabCanvas() {
  const bgColor = getSceneColor(sceneConfig.backgroundColorToken);
  const ambientColor = getSceneColor(sceneConfig.lights.ambientColorToken);
  const directionalColor = getSceneColor(sceneConfig.lights.directionalColorToken);

  return (
    <Canvas
      camera={{
        position: [22, 18, 22],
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
      <PlaceholderLabScene />
    </Canvas>
  );
}

export const id = 'placeholder';
export const title = 'Placeholder Plane & Beacon';
export const order = 0;
export const seed = LAB_FIXTURE.seed;
export const component = PlaceholderLabCanvas;
