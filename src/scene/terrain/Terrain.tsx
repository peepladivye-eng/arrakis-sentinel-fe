import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import { terrainConfig as defaultTerrainConfig, type TerrainConfig } from '../../config/terrain.config';
import {
  applyTerrainShader,
  createTerrainUniforms,
  syncTerrainUniforms,
} from '../shaders/terrainShader';
import { packTerrainDataTexture, upsampleBicubic } from './bicubic';

export interface TerrainGrids {
  heights: Float32Array;
  dune: Float32Array;
  rock: Float32Array;
  spice: Float32Array;
}

export interface TerrainProps extends TerrainGrids {
  config?: TerrainConfig;
  worldSize?: number;
  receiveShadow?: boolean;
  castShadow?: boolean;
  reducedMotion?: boolean;
}

function buildTerrainGeometry(
  upHeights: Float32Array,
  upDune: Float32Array,
  upRock: Float32Array,
  verticesPerSide: number,
  worldSize: number,
  heightScale: number,
  duneReliefScale: number,
): BufferGeometry {
  const count = verticesPerSide * verticesPerSide;
  const segments = verticesPerSide - 1;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = new Uint32Array(segments * segments * 6);
  const halfSize = worldSize / 2;
  const step = worldSize / segments;

  for (let z = 0; z < verticesPerSide; z += 1) {
    const v = z / segments;
    const worldZ = z * step - halfSize;
    const row = z * verticesPerSide;

    for (let x = 0; x < verticesPerSide; x += 1) {
      const idx = row + x;
      const u = x / segments;
      const worldX = x * step - halfSize;
      const h = upHeights[idx] ?? 0;
      const d = upDune[idx] ?? 0;
      const r = upRock[idx] ?? 0;
      const worldY = h * heightScale + d * (1 - r) * duneReliefScale;

      const pOffset = idx * 3;
      positions[pOffset] = worldX;
      positions[pOffset + 1] = worldY;
      positions[pOffset + 2] = worldZ;

      const uvOffset = idx * 2;
      uvs[uvOffset] = u;
      uvs[uvOffset + 1] = v;
    }
  }

  let cursor = 0;
  for (let z = 0; z < segments; z += 1) {
    const row = z * verticesPerSide;
    const nextRow = (z + 1) * verticesPerSide;
    for (let x = 0; x < segments; x += 1) {
      const a = row + x;
      const b = row + x + 1;
      const c = nextRow + x;
      const d = nextRow + x + 1;

      indices[cursor] = a;
      indices[cursor + 1] = c;
      indices[cursor + 2] = b;
      indices[cursor + 3] = b;
      indices[cursor + 4] = c;
      indices[cursor + 5] = d;
      cursor += 6;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function buildDataTexture(
  upHeights: Float32Array,
  upDune: Float32Array,
  upRock: Float32Array,
  upSpice: Float32Array,
  size: number,
): DataTexture {
  const rgba = packTerrainDataTexture(upHeights, upDune, upRock, upSpice);
  const texture = new DataTexture(rgba, size, size, RGBAFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Presentational 256x256 desert terrain mesh bicubically upsampled from 64x64 grids.
 * Never imports store or Snapshot (AGENTS.md S2).
 */
export function Terrain({
  heights,
  dune,
  rock,
  spice,
  config = defaultTerrainConfig,
  worldSize,
  receiveShadow = true,
  castShadow = true,
  reducedMotion = false,
}: TerrainProps) {
  const effectiveWorldSize = worldSize ?? config.grid.worldSize;
  const sourceSize = config.grid.sourceSize;
  const meshVertices = config.grid.meshVertices;
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const { geometry, dataTexture } = useMemo(() => {
    const upHeights = upsampleBicubic(heights, sourceSize, meshVertices);
    const upDune = upsampleBicubic(dune, sourceSize, meshVertices);
    const upRock = upsampleBicubic(rock, sourceSize, meshVertices);
    const upSpice = upsampleBicubic(spice, sourceSize, meshVertices);

    return {
      geometry: buildTerrainGeometry(
        upHeights,
        upDune,
        upRock,
        meshVertices,
        effectiveWorldSize,
        config.grid.heightScale,
        config.grid.duneReliefScale,
      ),
      dataTexture: buildDataTexture(upHeights, upDune, upRock, upSpice, meshVertices),
    };
  }, [
    heights,
    dune,
    rock,
    spice,
    sourceSize,
    meshVertices,
    effectiveWorldSize,
    config.grid.heightScale,
    config.grid.duneReliefScale,
  ]);

  const { material, uniforms } = useMemo(() => {
    const initialUniforms = createTerrainUniforms(dataTexture, config);
    const mat = new MeshStandardMaterial({
      roughness: config.material.baseRoughness,
      metalness: config.material.baseMetalness,
    });
    applyTerrainShader(mat, initialUniforms);
    return { material: mat, uniforms: initialUniforms };
    // Intentional: create shader material once; sync uniforms in effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uniformsRef = useRef(uniforms);

  useEffect(() => {
    uniformsRef.current = uniforms;
    syncTerrainUniforms(uniforms, dataTexture, config);
  }, [uniforms, dataTexture, config]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      dataTexture.dispose();
    };
  }, [geometry, dataTexture]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  // Update emissive pulse clock via uniform ref — zero React re-render per frame (F9).
  useFrame((state) => {
    uniformsRef.current.uTime.value = reducedMotionRef.current ? 0 : state.clock.elapsedTime;
  });

  return (
    <mesh
      name="arrakis-terrain"
      geometry={geometry}
      material={material}
      receiveShadow={receiveShadow}
      castShadow={castShadow}
    />
  );
}

export interface TerrainLightingProps {
  config?: TerrainConfig;
  shadowsEnabled?: boolean;
}

/**
 * Low desert sun, warm fill lights, and exponential atmospheric fog derived from `terrainConfig`.
 */
export function TerrainLighting({
  config = defaultTerrainConfig,
  shadowsEnabled = true,
}: TerrainLightingProps) {
  const { palette, lighting, fog } = config;
  const extent = lighting.shadowCameraExtent;

  return (
    <>
      <color attach="background" args={[palette.background]} />
      <fogExp2 attach="fog" args={[palette.fog, fog.density]} />
      <ambientLight color={palette.ambientLight} intensity={lighting.ambientIntensity} />
      <hemisphereLight
        args={[palette.hemiSky, palette.hemiGround, lighting.hemiIntensity]}
      />
      <directionalLight
        color={palette.sunLight}
        intensity={lighting.sunIntensity}
        position={[...lighting.sunPosition]}
        castShadow={shadowsEnabled}
        shadow-mapSize-width={lighting.shadowMapSize}
        shadow-mapSize-height={lighting.shadowMapSize}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={lighting.shadowCameraNear}
        shadow-camera-far={lighting.shadowCameraFar}
        shadow-bias={lighting.shadowBias}
      />
    </>
  );
}
