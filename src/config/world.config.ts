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

export interface SandTierConfig {
  readonly maxDisturbances: number;
  readonly grainCount: number;
  readonly plumeCount: number;
  readonly ridgeSegmentsX: number;
  readonly ridgeSegmentsZ: number;
}

// W2 atmosphere lane types
export type WorldPostEffectId =
  | 'ssao'
  | 'godrays'
  | 'bloom'
  | 'smaa'
  | 'vignette'
  | 'tonemapping';

export interface WorldPostTierFlags {
  readonly smaa: boolean;
  readonly bloom: boolean;
  readonly vignette: boolean;
  readonly ssao: boolean;
  readonly godrays: boolean;
}

export interface WorldFogQualityFlags {
  readonly enableNoise: boolean;
  readonly enableInScatter: boolean;
}

// W1 terrain lane types
export interface WorldTerrainConfig {
  readonly blendWidth: number;
  readonly defaultSeed: number;
  readonly ridgeOctaves: number;
  readonly ridgeLacunarity: number;
  readonly ridgeGain: number;
  readonly ridgeWarpFreq: number;
  readonly asymWindwardPower: number;
  readonly asymSlipFacePower: number;
  readonly asymCrestBias: number;
  readonly crestRippleFreq: number;
  readonly crestRippleAmp: number;
  readonly rockOutcropScale: number;
  readonly rockOutcropThreshold: number;
  readonly rockOutcropSoftness: number;
  readonly rockOutcropHeight: number;
  readonly spiceTintStrength: number;
  readonly skirtDepthFactor: number;
  readonly geomorphStart: number;
  readonly geomorphEnd: number;
  readonly bakeResolution: number;
  readonly maxAnisotropy: number;
  readonly rippleTileMeters: number;
  readonly normalStrength: number;
  readonly rippleFadeStart: number;
  readonly rippleFadeEnd: number;
  readonly macroNormalEps: number;
  readonly softShadowEnabled: Readonly<Record<QualityTierName, boolean>>;
  readonly shadowRayMaxDist: number;
  readonly shadowSoftness: number;
  readonly shadowBias: number;
  readonly shadowTintStrength: number;
  readonly sandRoughnessPacked: number;
  readonly sandRoughnessLoose: number;
  readonly rockRoughness: number;
  readonly cavityAoStrength: number;
  readonly glitterStrength: number;
  readonly glitterPower: number;
  readonly glitterTileScale: number;
  readonly streakScale: number;
  readonly streakSpeed: number;
  readonly streakStrength: number;
  readonly sssWrap: number;
  readonly sssStrength: number;
  readonly sheenStrength: number;
  readonly sheenRoughness: number;
  readonly rimIntensity: number;
  readonly rimPower: number;
  readonly hemiIntensity: number;
  readonly ambientIntensity: number;
  readonly shadowMapSize: Readonly<Record<QualityTierName, number>>;
  readonly shadowCameraExtent: number;
  readonly shadowCameraNear: number;
  readonly shadowCameraFar: number;
  readonly directionalShadowBias: number;
  readonly directionalShadowNormalBias: number;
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
  /** W4 (entities lane): single shadow-map cascade settings over the play region. */
  readonly shadowCascade: {
    readonly enabled: boolean;
    readonly mapSize: number;
    readonly regionHalfExtent: number;
    readonly near: number;
    readonly far: number;
    readonly bias: number;
    readonly normalBias: number;
  };
  readonly exposure: number;
  // W1 terrain lane
  readonly terrain: WorldTerrainConfig;
  // W2 atmosphere lane
  readonly sky: {
    readonly radiusFraction: number;
    readonly rayleighStrength: number;
    readonly mieStrength: number;
    readonly mieAnisotropy: number;
    readonly sunDiscCosAngle: number;
    readonly sunDiscSoftness: number;
    readonly sunDiscIntensity: number;
    readonly sunGlowPower: number;
    readonly sunGlowIntensity: number;
    readonly horizonPower: number;
    readonly stormHazeDesat: number;
    readonly groundBounceBlend: number;
    readonly zenithToken: SkyColorToken;
    readonly horizonToken: SkyColorToken;
    readonly sunToken: SkyColorToken;
    readonly groundToken: SkyColorToken;
    readonly ambientToken: SkyColorToken;
    readonly envMapSunAngleDegThreshold: number;
    readonly envMapWeatherThreshold: number;
    readonly envMapIntensityThreshold: number;
    readonly sunProxyDistanceFraction: number;
    readonly sunProxyRadius: number;
  };
  readonly fog: {
    readonly clearToken: FogColorToken;
    readonly stormToken: FogColorToken;
    readonly horizonToken: FogColorToken;
    readonly dustRimToken: RimColorToken;
    readonly clearMinDensity: number;
    readonly stormMaxDensity: number;
    readonly densityCurvePower: number;
    readonly maxDistanceFactor: number;
    readonly heightBase: number;
    readonly heightFalloff: number;
    readonly heightScale: number;
    readonly inScatterStrength: number;
    readonly inScatterG: number;
    readonly stormFieldMultiplier: number;
    readonly stormNoiseScale: number;
    readonly stormNoiseStrength: number;
    readonly stormNoiseSpeed: number;
    readonly skyMatchHorizonBlend: number;
    readonly qualityFlags: Readonly<Record<FogQualityLevel, WorldFogQualityFlags>>;
  };
  readonly dust: {
    readonly wallCount: number;
    readonly layerCount: number;
    readonly sheetWidth: number;
    readonly sheetHeight: number;
    readonly activeThreshold: number;
    readonly baseOpacity: number;
    readonly maxOpacity: number;
    readonly scrollSpeed: number;
    readonly colorToken: FogColorToken;
    readonly rimColorToken: RimColorToken;
  };
  readonly post: {
    readonly exposure: number;
    readonly toneMappingMode: 'ACES_FILMIC';
    readonly bloomThreshold: number;
    readonly bloomIntensity: number;
    readonly bloomSmoothing: number;
    readonly bloomMipmapBlur: boolean;
    readonly vignetteOffset: number;
    readonly vignetteDarkness: number;
    readonly ssaoSamples: number;
    readonly ssaoRings: number;
    readonly ssaoRadius: number;
    readonly ssaoIntensity: number;
    readonly ssaoLuminanceInfluence: number;
    readonly godRaysSamples: number;
    readonly godRaysDensity: number;
    readonly godRaysDecay: number;
    readonly godRaysWeight: number;
    readonly godRaysExposure: number;
    readonly godRaysClampMax: number;
    readonly heatHazeEnabled: boolean;
    readonly multisampling: number;
    readonly renderPriority: number;
    readonly tiers: Readonly<Record<QualityTierName, WorldPostTierFlags>>;
  };
  readonly tiers: Readonly<Record<QualityTierName, WorldTierConfig>>;
  readonly presets: Readonly<Record<WorldCameraPresetId, WorldCameraPreset>>;
  /** Lane W3 sand dynamics: disturbance displacement, ballistic grains, dust plumes, tremor ridge. */
  readonly sand: {
    readonly maxHeight: number;
    readonly normalEpsilon: number;
    readonly maxEmitters: number;
    readonly maxRidges: number;
    readonly budgetMaxDrawCalls: number;
    readonly defaultSeed: number;
    readonly kinds: {
      readonly worm: {
        readonly radiusScale: number;
        readonly strengthScale: number;
        readonly heightScale: number;
        readonly speed: number;
        readonly moundWeight: number;
        readonly craterDepth: number;
        readonly rimHeight: number;
        readonly cascadeAmp: number;
      };
      readonly thumper: {
        readonly radiusScale: number;
        readonly strengthScale: number;
        readonly heightScale: number;
        readonly speed: number;
        readonly ringFrequency: number;
        readonly decay: number;
      };
      readonly vehicle: {
        readonly radiusScale: number;
        readonly strengthScale: number;
        readonly heightScale: number;
        readonly speed: number;
        readonly grooveDepth: number;
        readonly bermHeight: number;
      };
      readonly storm: {
        readonly radiusScale: number;
        readonly strengthScale: number;
        readonly heightScale: number;
        readonly speed: number;
      };
    };
    readonly grains: {
      readonly gravity: number;
      readonly windDriftFactor: number;
      readonly size: number;
      readonly wormLaunchSpeedMin: number;
      readonly wormLaunchSpeedMax: number;
      readonly thumperLaunchSpeedMin: number;
      readonly thumperLaunchSpeedMax: number;
      readonly cycleSec: number;
      readonly baseColorToken: SandColorToken;
      readonly crestColorToken: SandColorToken;
      readonly dustRimColorToken: RimColorToken;
    };
    readonly plume: {
      readonly riseSpeedMin: number;
      readonly riseSpeedMax: number;
      readonly spreadRadius: number;
      readonly startSize: number;
      readonly endSize: number;
      readonly windDriftFactor: number;
      readonly cycleSec: number;
      readonly opacity: number;
      readonly thumperOpacityScale: number;
      readonly dustColorToken: RimColorToken;
      readonly sunColorToken: SkyColorToken;
      readonly ambientColorToken: SkyColorToken;
      readonly fogClearColorToken: FogColorToken;
      readonly fogStormColorToken: FogColorToken;
    };
    readonly ridge: {
      readonly yOffset: number;
      readonly widthFactor: number;
      readonly lengthFactor: number;
      readonly heightAmplitude: number;
      readonly streakFreq: number;
      readonly streakSpeed: number;
      readonly crestColorToken: SandColorToken;
      readonly troughColorToken: SandColorToken;
      readonly slopeColorToken: SandColorToken;
      readonly warmRimColorToken: RimColorToken;
      readonly sunColorToken: SkyColorToken;
      readonly ambientColorToken: SkyColorToken;
      readonly fogClearColorToken: FogColorToken;
      readonly fogStormColorToken: FogColorToken;
    };
    readonly lab: {
      readonly planeSize: number;
      readonly planeSegments: number;
      readonly durationSec: number;
      readonly defaultProgress: number;
      readonly cameraPosition: readonly [number, number, number];
      readonly cameraTarget: readonly [number, number, number];
    };
    readonly tiers: Readonly<Record<QualityTierName, SandTierConfig>>;
  };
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
  shadowCascade: {
    enabled: true,
    mapSize: 2048,
    regionHalfExtent: REGION_SIZE * 0.6,
    near: 10,
    far: 320,
    bias: -0.0004,
    normalBias: 0.04,
  },
  exposure: 1.05,
  // W1 terrain lane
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
  // W2 atmosphere lane
  sky: {
    radiusFraction: 0.78,
    rayleighStrength: 1.0,
    mieStrength: 0.85,
    mieAnisotropy: 0.78,
    sunDiscCosAngle: 0.9994,
    sunDiscSoftness: 0.0005,
    sunDiscIntensity: 6.5,
    sunGlowPower: 14.0,
    sunGlowIntensity: 0.95,
    horizonPower: 2.6,
    stormHazeDesat: 0.52,
    groundBounceBlend: 0.65,
    zenithToken: 'zenith',
    horizonToken: 'horizon',
    sunToken: 'sun',
    groundToken: 'ground',
    ambientToken: 'ambient',
    envMapSunAngleDegThreshold: 2.0,
    envMapWeatherThreshold: 0.08,
    envMapIntensityThreshold: 0.2,
    sunProxyDistanceFraction: 0.62,
    sunProxyRadius: 42,
  },
  fog: {
    clearToken: 'clear',
    stormToken: 'storm',
    horizonToken: 'horizon',
    dustRimToken: 'dust',
    clearMinDensity: 0.0014,
    stormMaxDensity: 0.0115,
    densityCurvePower: 1.35,
    maxDistanceFactor: 0.94,
    heightBase: 0.0,
    heightFalloff: 0.032,
    heightScale: 1.0,
    inScatterStrength: 0.48,
    inScatterG: 0.72,
    stormFieldMultiplier: 1.65,
    stormNoiseScale: 0.022,
    stormNoiseStrength: 0.28,
    stormNoiseSpeed: 0.08,
    skyMatchHorizonBlend: 0.62,
    qualityFlags: {
      high: { enableNoise: true, enableInScatter: true },
      medium: { enableNoise: false, enableInScatter: true },
      low: { enableNoise: false, enableInScatter: false },
    },
  },
  dust: {
    wallCount: 6,
    layerCount: 3,
    sheetWidth: 68,
    sheetHeight: 24,
    activeThreshold: 0.08,
    baseOpacity: 0.14,
    maxOpacity: 0.42,
    scrollSpeed: 0.18,
    colorToken: 'storm',
    rimColorToken: 'dust',
  },
  post: {
    exposure: 1.05,
    toneMappingMode: 'ACES_FILMIC',
    bloomThreshold: 0.92,
    bloomIntensity: 0.34,
    bloomSmoothing: 0.22,
    bloomMipmapBlur: true,
    vignetteOffset: 0.36,
    vignetteDarkness: 0.44,
    ssaoSamples: 16,
    ssaoRings: 4,
    ssaoRadius: 0.12,
    ssaoIntensity: 1.4,
    ssaoLuminanceInfluence: 0.6,
    godRaysSamples: 40,
    godRaysDensity: 0.94,
    godRaysDecay: 0.92,
    godRaysWeight: 0.28,
    godRaysExposure: 0.32,
    godRaysClampMax: 0.9,
    heatHazeEnabled: false,
    multisampling: 0,
    renderPriority: 1,
    tiers: {
      high: {
        smaa: true,
        bloom: true,
        vignette: true,
        ssao: true,
        godrays: true,
      },
      medium: {
        smaa: true,
        bloom: true,
        vignette: true,
        ssao: false,
        godrays: false,
      },
      low: {
        smaa: false,
        bloom: false,
        vignette: false,
        ssao: false,
        godrays: false,
      },
    },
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
  sand: {
    maxHeight: 1.65,
    normalEpsilon: 0.25,
    maxEmitters: 16,
    maxRidges: 8,
    budgetMaxDrawCalls: 3,
    defaultSeed: 3037,
    kinds: {
      worm: {
        radiusScale: 1.0,
        strengthScale: 1.0,
        heightScale: 1.35,
        speed: 1.45,
        moundWeight: 0.85,
        craterDepth: 0.55,
        rimHeight: 0.65,
        cascadeAmp: 0.22,
      },
      thumper: {
        radiusScale: 1.0,
        strengthScale: 1.0,
        heightScale: 0.52,
        speed: 1.35,
        ringFrequency: 24.0,
        decay: 1.9,
      },
      vehicle: {
        radiusScale: 1.0,
        strengthScale: 1.0,
        heightScale: 0.16,
        speed: 0.4,
        grooveDepth: 0.65,
        bermHeight: 0.28,
      },
      storm: {
        radiusScale: 1.0,
        strengthScale: 0.0,
        heightScale: 0.0,
        speed: 0.0,
      },
    },
    grains: {
      gravity: 9.8,
      windDriftFactor: 0.55,
      size: 0.22,
      wormLaunchSpeedMin: 4.5,
      wormLaunchSpeedMax: 10.5,
      thumperLaunchSpeedMin: 2.2,
      thumperLaunchSpeedMax: 5.8,
      cycleSec: 2.2,
      baseColorToken: 'base',
      crestColorToken: 'crest',
      dustRimColorToken: 'dust',
    },
    plume: {
      riseSpeedMin: 1.4,
      riseSpeedMax: 3.4,
      spreadRadius: 2.8,
      startSize: 1.6,
      endSize: 9.2,
      windDriftFactor: 0.72,
      cycleSec: 4.2,
      opacity: 0.42,
      thumperOpacityScale: 0.45,
      dustColorToken: 'dust',
      sunColorToken: 'sun',
      ambientColorToken: 'ambient',
      fogClearColorToken: 'clear',
      fogStormColorToken: 'storm',
    },
    ridge: {
      yOffset: 0.04,
      widthFactor: 1.15,
      lengthFactor: 2.35,
      heightAmplitude: 1.35,
      streakFreq: 14.0,
      streakSpeed: 1.8,
      crestColorToken: 'crest',
      troughColorToken: 'trough',
      slopeColorToken: 'slope',
      warmRimColorToken: 'warm',
      sunColorToken: 'sun',
      ambientColorToken: 'ambient',
      fogClearColorToken: 'clear',
      fogStormColorToken: 'storm',
    },
    lab: {
      planeSize: 64,
      planeSegments: 160,
      durationSec: 12,
      defaultProgress: 0.42,
      cameraPosition: [22, 16, 26],
      cameraTarget: [0, 1.2, 0],
    },
    tiers: {
      high: {
        maxDisturbances: 32,
        grainCount: qualityConfig.high.particles,
        plumeCount: 160,
        ridgeSegmentsX: 24,
        ridgeSegmentsZ: 32,
      },
      medium: {
        maxDisturbances: 24,
        grainCount: qualityConfig.medium.particles,
        plumeCount: 96,
        ridgeSegmentsX: 16,
        ridgeSegmentsZ: 24,
      },
      low: {
        maxDisturbances: 12,
        grainCount: qualityConfig.low.particles,
        plumeCount: 48,
        ridgeSegmentsX: 12,
        ridgeSegmentsZ: 16,
      },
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
