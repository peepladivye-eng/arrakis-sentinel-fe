import { Color, ColorManagement, LinearSRGBColorSpace } from 'three';
import type { FogColorToken, RimColorToken, SkyColorToken } from '../../../config/world.config';
import { theme } from '../../../theme/theme';

/**
 * Linear-workflow colour helpers (AGENTS.md F1).
 *
 * Colour pipeline:
 * 1. Design tokens in `src/theme/tokens.json` are authored in sRGB hex (`#RRGGBB`).
 * 2. `new Color(hex)` / `color.set(hex, SRGBColorSpace)` converts sRGB -> Linear-sRGB
 *    immediately when `ColorManagement.enabled` is true (default in Three.js >= r152).
 * 3. Custom GLSL `ShaderMaterial` uniforms receive these linear-sRGB `vec3` values directly.
 * 4. Built-in PBR materials and world fog blend inside the linear working space BEFORE
 *    `EffectComposer`'s HDR `HalfFloatType` pass and the single ACES Filmic `ToneMappingEffect`.
 * 5. `OutputPass` / canvas presentation performs the final linear -> sRGB transfer once.
 */

export function ensureLinearColorManagement(): boolean {
  return ColorManagement.enabled;
}

/**
 * Converts a theme sRGB hex string into a Three.js `Color` guaranteed to hold
 * Linear-sRGB working-space channels regardless of caller defaults.
 */
export function tokenHexToLinearColor(hex: string, target: Color = new Color()): Color {
  // `Color.set(hex)` with ColorManagement.enabled (Three.js >= r152 default) automatically
  // converts sRGB hex/CSS inputs to the linear working color space.
  // The fallback covers any environment where ColorManagement is explicitly disabled.
  target.set(hex);
  if (!ColorManagement.enabled) {
    target.convertSRGBToLinear();
  }
  return target;
}

/**
 * Extracts linear-sRGB RGB components from a theme hex token without allocating a `Color`.
 */
export function tokenHexToLinearRgb(hex: string): [number, number, number] {
  const c = tokenHexToLinearColor(hex);
  const out = { r: 0, g: 0, b: 0 };
  c.getRGB(out, LinearSRGBColorSpace);
  return [out.r, out.g, out.b];
}

export function getSkyTokenColor(token: SkyColorToken, target?: Color): Color {
  return tokenHexToLinearColor(theme.scene.sky[token], target);
}

export function getFogTokenColor(token: FogColorToken, target?: Color): Color {
  return tokenHexToLinearColor(theme.scene.fog[token], target);
}

export function getRimTokenColor(token: RimColorToken, target?: Color): Color {
  return tokenHexToLinearColor(theme.scene.rim[token], target);
}

/**
 * Converts a single sRGB channel [0..1] to linear-sRGB [0..1] per IEC 61966-2-1.
 * Used by pure CPU math tests to verify shader/Three.js colour conversions.
 */
export function srgbChannelToLinear(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.04045 ? clamped / 12.92 : Math.pow((clamped + 0.055) / 1.055, 2.4);
}
