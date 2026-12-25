import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import {
  terrainConfig as defaultTerrainConfig,
  type TerrainConfig,
  type ToneMappingPreset,
} from '../../config/terrain.config';

const TONE_MAPPING_MAP: Record<ToneMappingPreset, ToneMappingMode> = {
  ACES_FILMIC: ToneMappingMode.ACES_FILMIC,
  AGX: ToneMappingMode.AGX,
  REINHARD2: ToneMappingMode.REINHARD2,
  NEUTRAL: ToneMappingMode.NEUTRAL,
};

export interface PostFXProps {
  /** Controlled by active quality tier: true on High/Medium, false on Low. */
  bloomEnabled: boolean;
  config?: TerrainConfig;
}

/**
 * Post-processing stack driven entirely from `terrainConfig.post`:
 * ACES Filmic tone mapping, Bloom (0.85 threshold / 0.6 intensity), and Vignette.
 */
export function PostFX({ bloomEnabled, config = defaultTerrainConfig }: PostFXProps) {
  const { post } = config;
  const toneMappingMode = TONE_MAPPING_MAP[post.toneMappingMode];

  return (
    <EffectComposer multisampling={post.multisampling}>
      {bloomEnabled ? (
        <Bloom
          mipmapBlur={post.bloomMipmapBlur}
          luminanceThreshold={post.bloomThreshold}
          luminanceSmoothing={post.bloomSmoothing}
          intensity={post.bloomIntensity}
        />
      ) : (
        <></>
      )}
      <Vignette
        eskil={false}
        offset={post.vignetteOffset}
        darkness={post.vignetteDarkness}
      />
      <ToneMapping mode={toneMappingMode} />
    </EffectComposer>
  );
}
