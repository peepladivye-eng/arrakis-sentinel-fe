import { qualityConfig, type QualityTierName } from './quality.config';
import { theme } from '../theme/theme';

export type FogQualityLevel = 'high' | 'medium' | 'low';

export type WorldCameraPresetId =
  | 'overview'
  | 'mid'
  | 'low-horizon'
  | 'far-out'
  | 'storm'
  | 'worm';

export type SkyColorToken = keyof typeof theme.scene.sky;
export type SandColorToken = keyof typeof theme.scene.sand;
export type FogColorToken = keyof typeof theme.scene.fog;
export type RimColorToken = keyof typeof theme.scene.rim;

export interface ClipmapTierConfig {
  readonly ringCount: number;
  readonly baseSize: number;
  readonly segments: number;
  readonly ringScale: number;
}

export interface WorldTierConfig {
  readonly clipmap: ClipmapTierConfig;
  readonly softShadowSteps: number;
  readonly ssao: boolean;
  readonly godrays: boolean;
  readonly fogQuality: FogQualityLevel;
  readonly particleCount: number;
  readonly skySegments: number;
  readonly envMapSize: number;
}

export interface WorldCameraPreset {
  readonly id: WorldCameraPresetId;
  readonly label: string;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly defaultTick: number;
}

export interface WorldTerrainConfig {
  /** Smoothstep blend band width inside the play-region edge (world units). */
  readonly blendWidth: number;
  /** Default deterministic seed for procedural dune extension and baked sand maps. */
  readonly defaultSeed: number;
  /** Number of domain-warped ridged fBM octaves. */
  readonly ridgeOctaves: number;
  readonly ridgeLacunarity: number;
  readonly ridgeGain: number;
  readonly ridgeWarpFreq: number;
  /** Asymmetric wind-aligned dune profile shaping: gentle windward, steep slip face. */
  readonly asymWindwardPower: number;
  readonly asymSlipFacePower: number;
  readonly asymCrestBias: number;
  /** Subtle crest ripple term (amplitude strictly bounded <= detailAmp). */
  readonly crestRippleFreq: number;
  readonly crestRippleAmp: number;
  /** Cellular-noise (Worley) mask for sparse low rock outcrops. */
  readonly rockOutcropScale: number;
  readonly rockOutcropThreshold: number;
  readonly rockOutcropSoftness: number;
  readonly rockOutcropHeight: number;
  /** Play-region interior spice tint strength on sand albedo. */
  readonly spiceTintStrength: number;
  /** Clipmap skirt depth relative to ring spacing. */
  readonly skirtDepthFactor: number;
  /** Normalized radial band [0..1] within each ring where geomorphing blends to parent. */
  readonly geomorphStart: number;
  readonly geomorphEnd: number;
  /** Startup tileable render-target bake settings. */
  readonly bakeResolution: number;
  readonly maxAnisotropy: number;
  readonly rippleTileMeters: number;
  readonly normalStrength: number;
  readonly rippleFadeStart: number;
  readonly rippleFadeEnd: number;
  /** Base finite-difference step for analytic macro normals & curvature. */
  readonly macroNormalEps: number;
  /** Heightfield soft self-shadow raymarch settings (disabled on low tier). */
  readonly softShadowEnabled: Readonly<Record<QualityTierName, boolean>>;
  readonly shadowRayMaxDist: number;
  readonly shadowSoftness: number;
  readonly shadowBias: number;
  readonly shadowTintStrength: number;
  /** Sand & rock PBR roughness tuning (wind-packed vs loose sand). */
  readonly sandRoughnessPacked: number;
  readonly sandRoughnessLoose: number;
  readonly rockRoughness: number;
  readonly cavityAoStrength: number;
  /** Sun glitter sparkle tuning at grazing angles. */
  readonly glitterStrength: number;
  readonly glitterPower: number;
  readonly glitterTileScale: number;
  /** Animated wind-blown crest streaking along wind.dir. */
  readonly streakScale: number;
  readonly streakSpeed: number;
  readonly streakStrength: number;
  /** Approximate subsurface scatter & sheen tuning. */
  readonly sssWrap: number;
  readonly sssStrength: number;
  readonly sheenStrength: number;
  readonly sheenRoughness: number;
  /** Shared Fresnel rim parameters forwarded to applyRimFresnel. */
  readonly rimIntensity: number;
  readonly rimPower: number;
  /** Scene lighting settings used when WorldTerrain replaces legacy TerrainLighting. */
  readonly hemiIntensity: number;
  readonly ambientIntensity: number;
  readonly shadowMapSize: Readonly<Record<QualityTierName, number>>;
  readonly shadowCameraExtent: number;
  readonly shadowCameraNear: number;
  readonly shadowCameraFar: number;
  readonly directionalShadowBias: number;
  readonly directionalShadowNormalBias: number;
  /** Subtle sand albedo desaturation factor toward luminance for realistic desert tone. */
  readonly sandDesaturation: number;
}

export interface WorldConfig {
  readonly enabled: boolean;
  readonly useLegacyTerrain: boolean;
  readonly region: {
    readonly size: number;
    readonly unitMeters: number;
    readonly worldUnitsPerCell: number;
    readonly heightScale: number;
    readonly duneReliefScale: number;
  };
  readonly dunes: {
    readonly wavelength: number;
    readonly amplitude: number;
    readonly windAnisotropy: number;
    readonly domainWarp: number;
    readonly secondaryWavelength: number;
    readonly secondaryAmplitude: number;
    readonly ridgeSharpness: number;
  };
  readonly detailAmp: number;
  readonly sun: {
    /** Normalized world-space direction vector pointing toward the sun (low golden afternoon). */
    readonly dir: readonly [number, number, number];
    readonly colorToken: SkyColorToken;
    readonly intensity: number;
    readonly distance: number;
  };
  readonly wind: {
    /** Normalized XZ wind direction vector. */
    readonly dir: readonly [number, number];
    readonly speed: number;
  };
  readonly weather: {
    readonly clearVisibilityM: number;
    readonly stormMinVisibilityM: number;
    readonly baseDensity: number;
    readonly stormEventBoost: number;
    readonly gridSize: number;
  };
  readonly disturbance: {
    readonly maxSources: number;
    readonly wormRadius: number;
    readonly wormStrength: number;
    readonly thumperRadius: number;
    readonly thumperStrength: number;
    readonly vehicleRadius: number;
    readonly vehicleStrength: number;
    readonly stormRadius: number;
    readonly stormStrength: number;
  };
  readonly camera: {
    readonly minHeightAboveGround: number;
    readonly minDistance: number;
    readonly maxDistance: number;
    readonly minPolarAngleRad: number;
    readonly maxPolarAngleRad: number;
    readonly near: number;
    readonly far: number;
    readonly fov: number;
    readonly panLimit: number;
  };
  readonly markers: {
    readonly minPixelSize: number;
    readonly fadeStartDistance: number;
    readonly fadeEndDistance: number;
  };
  readonly exposure: number;
  readonly terrain: WorldTerrainConfig;
  readonly tiers: Readonly<Record<QualityTierName, WorldTierConfig>>;
  readonly presets: Readonly<Record<WorldCameraPresetId, WorldCameraPreset>>;
}

const REGION_SIZE = 64;

/**
 * Normalizes a 3-tuple vector at module init so `sun.dir` is always unit length.
 */
function unitVec3(x: number, y: number, z: number): readonly [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function unitVec2(x: number, z: number): readonly [number, number] {
  const len = Math.hypot(x, z) || 1;
  return [x / len, z / len];
}

/**
 * Single source of truth for endless desert world tunables.
 * Keyed by existing QualityTierName from src/config/quality.config.ts (do not duplicate tiers).
 * Colors come exclusively from theme.scene token keys (AGENTS.md F1).
 */
export const worldConfig: WorldConfig = {
  enabled: true,
  useLegacyTerrain: false,
  region: {
    size: REGION_SIZE,
    unitMeters: 1000,
    worldUnitsPerCell: 1,
    heightScale: 7.2,
    duneReliefScale: 0.38,
  },
  dunes: {
    wavelength: 42.0,
    amplitude: 1.4,
    windAnisotropy: 2.6,
    domainWarp: 0.38,
    secondaryWavelength: 14.5,
    secondaryAmplitude: 0.32,
    ridgeSharpness: 1.75,
  },
  detailAmp: 0.28,
  sun: {
    // ~14 deg elevation, warm west-southwest azimuth for long afternoon dune shadows.
    dir: unitVec3(0.84, 0.242, 0.48),
    colorToken: 'sun',
    intensity: 3.1,
    distance: 220,
  },
  wind: {
    dir: unitVec2(0.825, 0.565),
    speed: 6.5,
  },
  weather: {
    clearVisibilityM: 25_000,
    stormMinVisibilityM: 450,
    baseDensity: 0.08,
    stormEventBoost: 0.55,
    gridSize: REGION_SIZE,
  },
  disturbance: {
    maxSources: 32,
    wormRadius: 9.0,
    wormStrength: 1.0,
    thumperRadius: 6.0,
    thumperStrength: 0.85,
    vehicleRadius: 2.2,
    vehicleStrength: 0.45,
    stormRadius: 16.0,
    stormStrength: 0.65,
  },
  camera: {
    minHeightAboveGround: 1.8,
    minDistance: 6,
    maxDistance: REGION_SIZE * 6,
    minPolarAngleRad: 0.18,
    maxPolarAngleRad: 1.54,
    near: 0.5,
    far: 2400,
    fov: 38,
    panLimit: REGION_SIZE * 1.5,
  },
  markers: {
    minPixelSize: 6,
    fadeStartDistance: 120,
    fadeEndDistance: 340,
  },
  exposure: 1.05,
  terrain: {
    blendWidth: 10.0,
    defaultSeed: 2027,
    ridgeOctaves: 4,
    ridgeLacunarity: 2.05,
    ridgeGain: 0.48,
    ridgeWarpFreq: 0.018,
    asymWindwardPower: 0.72,
    asymSlipFacePower: 2.35,
    asymCrestBias: 0.68,
    crestRippleFreq: 0.85,
    crestRippleAmp: 0.08,
    rockOutcropScale: 46.0,
    rockOutcropThreshold: 0.78,
    rockOutcropSoftness: 0.09,
    rockOutcropHeight: 1.35,
    spiceTintStrength: 0.14,
    skirtDepthFactor: 2.2,
    geomorphStart: 0.72,
    geomorphEnd: 0.99,
    bakeResolution: 512,
    maxAnisotropy: 8,
    rippleTileMeters: 8.0,
    normalStrength: 0.72,
    rippleFadeStart: 28.0,
    rippleFadeEnd: 155.0,
    macroNormalEps: 0.35,
    softShadowEnabled: {
      high: true,
      medium: true,
      low: false,
    },
    shadowRayMaxDist: 42.0,
    shadowSoftness: 5.5,
    shadowBias: 0.12,
    shadowTintStrength: 0.38,
    sandRoughnessPacked: 0.68,
    sandRoughnessLoose: 0.92,
    rockRoughness: 0.95,
    cavityAoStrength: 0.58,
    glitterStrength: 0.32,
    glitterPower: 28.0,
    glitterTileScale: 2.8,
    streakScale: 0.11,
    streakSpeed: 0.24,
    streakStrength: 0.16,
    sssWrap: 0.42,
    sssStrength: 0.28,
    sheenStrength: 0.22,
    sheenRoughness: 0.72,
    rimIntensity: 0.34,
    rimPower: 3.4,
    hemiIntensity: 0.62,
    ambientIntensity: 0.18,
    shadowMapSize: {
      high: 2048,
      medium: 1024,
      low: 512,
    },
    shadowCameraExtent: 46,
    shadowCameraNear: 10,
    shadowCameraFar: 320,
    directionalShadowBias: -0.0004,
    directionalShadowNormalBias: 0.04,
    sandDesaturation: 0.28,
  },
  tiers: {
    high: {
      clipmap: {
        ringCount: 6,
        baseSize: REGION_SIZE,
        segments: 64,
        ringScale: 2,
      },
      softShadowSteps: 16,
      ssao: true,
      godrays: true,
      fogQuality: 'high',
      particleCount: qualityConfig.high.particles,
      skySegments: 48,
      envMapSize: 256,
    },
    medium: {
      clipmap: {
        ringCount: 5,
        baseSize: REGION_SIZE,
        segments: 48,
        ringScale: 2,
      },
      softShadowSteps: 8,
      ssao: false,
      godrays: false,
      fogQuality: 'medium',
      particleCount: qualityConfig.medium.particles,
      skySegments: 32,
      envMapSize: 128,
    },
    low: {
      clipmap: {
        ringCount: 4,
        baseSize: REGION_SIZE,
        segments: 32,
        ringScale: 2,
      },
      softShadowSteps: 2,
      ssao: false,
      godrays: false,
      fogQuality: 'low',
      particleCount: qualityConfig.low.particles,
      skySegments: 20,
      envMapSize: 64,
    },
  },
  presets: {
    overview: {
      id: 'overview',
      label: 'Overview',
      position: [0, 48, 68],
      target: [0, 2, 0],
      defaultTick: 0,
    },
    mid: {
      id: 'mid',
      label: 'Mid',
      position: [26, 18, 34],
      target: [0, 2.2, 0],
      defaultTick: 48,
    },
    'low-horizon': {
      id: 'low-horizon',
      label: 'Low Horizon',
      position: [-38, 6.2, 26],
      target: [24, 4.5, -18],
      defaultTick: 64,
    },
    'far-out': {
      id: 'far-out',
      label: 'Far Out',
      position: [0, 125, 320],
      target: [0, 0, 0],
      defaultTick: 0,
    },
    storm: {
      id: 'storm',
      label: 'Storm',
      position: [-34, 24, 40],
      target: [4, 2.5, -4],
      defaultTick: 120,
    },
    worm: {
      id: 'worm',
      label: 'Worm',
      position: [18, 13, 24],
      target: [4, 2.0, -2],
      defaultTick: 150,
    },
  },
};

export const worldCameraPresetIds: readonly WorldCameraPresetId[] = [
  'overview',
  'mid',
  'low-horizon',
  'far-out',
  'storm',
  'worm',
] as const;

export const worldCameraPresetList: readonly WorldCameraPreset[] = worldCameraPresetIds.map(
  (id) => worldConfig.presets[id],
);

export function resolveWorldCameraPreset(raw: string | null | undefined): WorldCameraPreset {
  if (raw && Object.prototype.hasOwnProperty.call(worldConfig.presets, raw)) {
    return worldConfig.presets[raw as WorldCameraPresetId];
  }
  return worldConfig.presets.overview;
}

export function computeClipmapTotalSpan(clipmap: ClipmapTierConfig): number {
  return clipmap.baseSize * Math.pow(clipmap.ringScale, Math.max(0, clipmap.ringCount - 1));
}
