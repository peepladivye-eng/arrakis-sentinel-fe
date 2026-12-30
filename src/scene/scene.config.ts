import type { EntityKind } from '../api/types';
import { theme, type ThemeColor } from '../theme/theme';

export interface EntityLook {
  colorToken: ThemeColor;
  shape: 'crawler' | 'dot' | 'dome' | 'tower' | 'tank' | 'pylon' | 'wing';
}

export const sceneConfig = {
  plane: {
    width: 64,
    depth: 64,
    segments: 1,
    colorToken: 'surface-1' as ThemeColor,
    roughness: 0.92,
    metalness: 0.04,
  },
  backgroundColorToken: 'bg' as ThemeColor,
  camera: {
    position: [0, 48, 52] as const,
    fov: 38,
    near: 0.5,
    far: 300,
  },
  lights: {
    ambientIntensity: 0.55,
    directionalIntensity: 1.2,
    directionalPosition: [36, 42, 24] as const,
    directionalColorToken: 'text' as ThemeColor,
    ambientColorToken: 'text-dim' as ThemeColor,
  },
  motion: {
    ambientPulseHz: 0.25,
    ambientPulseAmplitude: 0.04,
  },
  entityLooks: {
    outpost: { colorToken: 'water', shape: 'dome' },
    refinery: { colorToken: 'spice', shape: 'tower' },
    depot: { colorToken: 'text', shape: 'tank' },
    vendor: { colorToken: 'warn', shape: 'dome' },
    broker: { colorToken: 'spice', shape: 'dome' },
    harvester: { colorToken: 'spice', shape: 'crawler' },
    carrier: { colorToken: 'water', shape: 'dot' },
    sensor: { colorToken: 'trust', shape: 'pylon' },
    rescuer: { colorToken: 'trust', shape: 'wing' },
  } satisfies Record<EntityKind, EntityLook>,
} as const;

export function getSceneColor(token: ThemeColor): string {
  return theme.colors[token];
}

