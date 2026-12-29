import { worldConfig } from '../../config/world.config';
import { WORLD_TERRAIN_IS_STUB } from './terrain/WorldTerrain';

/**
 * Returns true when the legacy terrain must stay mounted so the viewport is never blank
 * or when `worldConfig.useLegacyTerrain` is explicitly enabled as the switch back.
 */
export function shouldRenderLegacyTerrain(
  useLegacyTerrain: boolean = worldConfig.useLegacyTerrain,
): boolean {
  return useLegacyTerrain || WORLD_TERRAIN_IS_STUB;
}
