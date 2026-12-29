import { worldConfig } from '../../config/world.config';
import { theme } from '../../theme/theme';
import { getShadowCascadeSettings } from './grounding';

export interface EntityShadowCascadeProps {
  /** Overrides `worldConfig.shadowCascade.enabled` when needed (e.g. quality fallback). */
  enabled?: boolean;
}

/**
 * Single shadow-map cascade directional light covering the central play region,
 * driven exclusively by `worldConfig.shadowCascade` and `worldConfig.sun`.
 * Mount once at scene root when legacy `<TerrainLighting>` is disabled.
 */
export function EntityShadowCascade({ enabled }: EntityShadowCascadeProps) {
  const cascade = getShadowCascadeSettings();
  const isEnabled = enabled ?? cascade.enabled;
  const extent = cascade.regionHalfExtent;
  const sunHex = theme.scene.sky[worldConfig.sun.colorToken];

  return (
    <directionalLight
      name="world-shadow-cascade"
      color={sunHex}
      intensity={worldConfig.sun.intensity}
      position={[cascade.sunPosition[0], cascade.sunPosition[1], cascade.sunPosition[2]]}
      castShadow={isEnabled}
      shadow-mapSize-width={cascade.mapSize}
      shadow-mapSize-height={cascade.mapSize}
      shadow-camera-left={-extent}
      shadow-camera-right={extent}
      shadow-camera-top={extent}
      shadow-camera-bottom={-extent}
      shadow-camera-near={cascade.near}
      shadow-camera-far={cascade.far}
      shadow-bias={cascade.bias}
      shadow-normalBias={cascade.normalBias}
    />
  );
}
