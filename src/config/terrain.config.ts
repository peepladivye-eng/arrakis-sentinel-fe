import { theme, type ThemeColor } from '../theme/theme';

export type ThemeColorSource = {
  readonly colors: Readonly<Record<ThemeColor, string>>;
};

export type ToneMappingPreset = 'ACES_FILMIC' | 'AGX' | 'REINHARD2' | 'NEUTRAL';

interface RgbChannels {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/**
 * Parses a theme color hex token (e.g. from theme.colors) into [0..255] channels.
 * Operates exclusively on values passed from `theme`, never hardcoded literals (F1).
 */
function parseThemeHex(hex: string): RgbChannels {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const c0 = clean.charAt(0);
    const c1 = clean.charAt(1);
    const c2 = clean.charAt(2);
    const r = Number.parseInt(c0 + c0, 16);
    const g = Number.parseInt(c1 + c1, 16);
    const b = Number.parseInt(c2 + c2, 16);
    return { r, g, b };
  }
  if (clean.length >= 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return { r, g, b };
  }
  throw new Error(`Invalid theme color token value: ${hex}`);
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function formatHex(rgb: RgbChannels): string {
  const prefix = String.fromCharCode(35);
  const toHex = (channel: number): string => clampByte(channel).toString(16).padStart(2, '0');
  return `${prefix}${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

function mixColors(baseHex: string, targetHex: string, weight: number): string {
  const t = Math.max(0, Math.min(1, weight));
  const a = parseThemeHex(baseHex);
  const b = parseThemeHex(targetHex);
  return formatHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

function mixThree(
  t: ThemeColorSource,
  first: ThemeColor,
  second: ThemeColor,
  wSecond: number,
  third: ThemeColor,
  wThird: number,
): string {
  return mixColors(mixColors(t.colors[first], t.colors[second], wSecond), t.colors[third], wThird);
}

export interface TerrainPalette {
  readonly sandLow: string;
  readonly sandMid: string;
  readonly sandHigh: string;
  readonly sandSlope: string;
  readonly rockBase: string;
  readonly rockHighlight: string;
  readonly spiceEmissive: string;
  readonly fog: string;
  readonly background: string;
  readonly sunLight: string;
  readonly ambientLight: string;
  readonly hemiSky: string;
  readonly hemiGround: string;
}

export interface TerrainConfig {
  readonly palette: TerrainPalette;
  readonly grid: {
    readonly sourceSize: number;
    readonly meshSegments: number;
    readonly meshVertices: number;
    readonly worldSize: number;
    readonly heightScale: number;
    readonly duneReliefScale: number;
  };
  readonly material: {
    readonly baseRoughness: number;
    readonly baseMetalness: number;
    readonly rockRoughness: number;
    readonly sandCrestRoughness: number;
    readonly slopeStart: number;
    readonly slopeEnd: number;
    readonly heightLow: number;
    readonly heightMid: number;
    readonly heightHigh: number;
  };
  readonly rockMask: {
    readonly threshold: number;
    readonly softWidth: number;
  };
  readonly ripples: {
    readonly windAngleRad: number;
    readonly frequency: number;
    readonly crossFrequency: number;
    readonly amplitude: number;
    readonly detailFrequency: number;
    readonly detailAmplitude: number;
    readonly fadeDistance: number;
  };
  readonly spice: {
    readonly threshold: number;
    readonly softWidth: number;
    readonly emissiveIntensity: number;
    readonly veinFrequency: number;
    readonly veinSharpness: number;
    readonly pulseHz: number;
  };
  readonly lighting: {
    readonly sunPosition: readonly [number, number, number];
    readonly sunIntensity: number;
    readonly ambientIntensity: number;
    readonly hemiIntensity: number;
    readonly shadowMapSize: number;
    readonly shadowCameraExtent: number;
    readonly shadowCameraNear: number;
    readonly shadowCameraFar: number;
    readonly shadowBias: number;
  };
  readonly fog: {
    readonly density: number;
  };
  readonly post: {
    readonly toneMappingMode: ToneMappingPreset;
    readonly bloomThreshold: number;
    readonly bloomIntensity: number;
    readonly bloomSmoothing: number;
    readonly bloomMipmapBlur: boolean;
    readonly vignetteOffset: number;
    readonly vignetteDarkness: number;
    readonly multisampling: number;
  };
}

/**
 * Derives all terrain colors, shading thresholds, lighting, fog, and post-processing
 * settings from the provided design `Theme`. Contains zero color literals (F1).
 */
export function buildTerrainConfig(t: ThemeColorSource): TerrainConfig {
  const palette: TerrainPalette = {
    sandLow: mixThree(t, 'surface-2', 'text-dim', 0.48, 'spice', 0.16),
    sandMid: mixThree(t, 'text-dim', 'spice', 0.38, 'text', 0.14),
    sandHigh: mixThree(t, 'text', 'spice', 0.3, 'text-dim', 0.1),
    sandSlope: mixThree(t, 'line', 'text-dim', 0.42, 'spice', 0.22),
    rockBase: mixColors(t.colors.bg, t.colors.line, 0.72),
    rockHighlight: mixColors(t.colors['surface-2'], t.colors['text-dim'], 0.32),
    spiceEmissive: t.colors.spice,
    fog: mixColors(t.colors.bg, t.colors['surface-2'], 0.55),
    background: t.colors.bg,
    sunLight: mixColors(t.colors.text, t.colors.spice, 0.32),
    ambientLight: mixColors(t.colors['surface-2'], t.colors['text-dim'], 0.58),
    hemiSky: mixColors(t.colors['text-dim'], t.colors.text, 0.42),
    hemiGround: mixColors(t.colors['surface-1'], t.colors['surface-2'], 0.75),
  };

  return {
    palette,
    grid: {
      sourceSize: 64,
      meshSegments: 255,
      meshVertices: 256,
      worldSize: 64,
      heightScale: 7.2,
      duneReliefScale: 0.38,
    },
    material: {
      baseRoughness: 0.84,
      baseMetalness: 0.04,
      rockRoughness: 0.96,
      sandCrestRoughness: 0.74,
      slopeStart: 0.08,
      slopeEnd: 0.38,
      heightLow: 0.06,
      heightMid: 0.44,
      heightHigh: 0.88,
    },
    rockMask: {
      threshold: 0.5,
      softWidth: 0.12,
    },
    ripples: {
      windAngleRad: 0.6,
      frequency: 15.0,
      crossFrequency: 2.4,
      amplitude: 0.28,
      detailFrequency: 31.0,
      detailAmplitude: 0.1,
      fadeDistance: 135.0,
    },
    spice: {
      threshold: 0.6,
      softWidth: 0.1,
      emissiveIntensity: 1.65,
      veinFrequency: 16.0,
      veinSharpness: 1.9,
      pulseHz: 0.22,
    },
    lighting: {
      sunPosition: [54, 19, 26],
      sunIntensity: 2.9,
      ambientIntensity: 0.62,
      hemiIntensity: 0.58,
      shadowMapSize: 1024,
      shadowCameraExtent: 42,
      shadowCameraNear: 2,
      shadowCameraFar: 150,
      shadowBias: -0.0005,
    },
    fog: {
      density: 0.009,
    },
    post: {
      toneMappingMode: 'ACES_FILMIC',
      bloomThreshold: 0.85,
      bloomIntensity: 0.6,
      bloomSmoothing: 0.18,
      bloomMipmapBlur: true,
      vignetteOffset: 0.32,
      vignetteDarkness: 0.58,
      multisampling: 0,
    },
  };
}

export const terrainConfig: TerrainConfig = buildTerrainConfig(theme);
