import { theme, type ThemeColor } from '../theme/theme';

/**
 * Configuration for scripted event scene effects (Lane H).
 * Every color references a semantic token from src/theme/tokens.json (AGENTS.md F1).
 * Every size, duration, opacity, speed, and geometry segment lives here (F4).
 */
export const fxConfig = {
  budget: {
    maxDrawCalls: 12,
    expectedByEffect: {
      spoofGlitch: 2,
      ledgerTamperPulse: 2,
      fraudRingLinks: 2,
      quarantineDome: 2,
      rescueBeacon: 3,
    },
  },
  spoofGlitch: {
    colorToken: 'warn' as ThemeColor,
    accentColorToken: 'threat' as ThemeColor,
    shellRadius: 0.95,
    shellHeight: 3.1,
    shellRadialSegments: 16,
    ringInnerRadius: 1.05,
    ringOuterRadius: 1.48,
    ringSegments: 32,
    ringYOffset: 0.08,
    flickerFreqHz: 9.5,
    secondaryFlickerFreqHz: 17.3,
    rotationSpeedRadPerSec: 1.35,
    baseOpacity: 0.78,
    shellBaseOpacity: 0.48,
    minIntensity: 0,
    maxIntensity: 1,
    reducedMotionIntensityScale: 0.75,
    reducedMotionPhase: 0.35,
  },
  ledgerTamperPulse: {
    colorToken: 'threat' as ThemeColor,
    coreColorToken: 'warn' as ThemeColor,
    beamBaseRadius: 0.48,
    beamTopRadius: 1.35,
    beamMaxHeight: 16,
    beamRadialSegments: 24,
    ringInnerRatio: 0.76,
    ringOuterRatio: 1.0,
    ringMinRadius: 0.9,
    ringMaxRadius: 10.5,
    ringSegments: 48,
    ringYOffset: 0.09,
    beamOpacity: 0.72,
    ringOpacity: 0.9,
    fadeInEnd: 0.12,
    fadeOutStart: 0.65,
    scanSpeed: 2.8,
  },
  fraudRingLinks: {
    colorToken: 'threat' as ThemeColor,
    pulseColorToken: 'warn' as ThemeColor,
    lineRadius: 0.11,
    lineRadialSegments: 6,
    beadRadius: 0.28,
    beadDetail: 1,
    yOffset: 0.45,
    arcLift: 0.22,
    pulseSpeedHz: 0.55,
    pulsePhaseSpread: 0.27,
    baseOpacity: 0.55,
    minStrength: 0.15,
    maxStrength: 1.0,
    minLinkLength: 0.01,
    defaultMaxInstances: 64,
    reducedMotionPhase: 0.5,
  },
  quarantineDome: {
    colorToken: 'threat' as ThemeColor,
    ringColorToken: 'warn' as ThemeColor,
    widthSegments: 28,
    heightSegments: 16,
    ringInnerRatio: 0.9,
    ringOuterRatio: 1.06,
    ringSegments: 48,
    ringYOffset: 0.07,
    minRadius: 0.8,
    maxRadius: 24,
    domeOpacity: 0.34,
    fresnelPower: 2.4,
    gridFrequency: 10.0,
    scanSpeedHz: 0.45,
    ringOpacity: 0.82,
    fadeInEnd: 0.2,
    fadeOutStart: 0.85,
  },
  rescueBeacon: {
    colorToken: 'trust' as ThemeColor,
    accentColorToken: 'water' as ThemeColor,
    routeRadius: 0.16,
    routeTubularSegments: 40,
    routeRadialSegments: 8,
    routeArcHeightMin: 2.2,
    routeArcHeightFactor: 0.18,
    routeArcHeightMax: 9.0,
    routeYOffset: 0.35,
    routeDashDensity: 14.0,
    routeOpacity: 0.86,
    beaconRadiusTop: 0.18,
    beaconRadiusBottom: 0.62,
    beaconHeight: 7.5,
    beaconRadialSegments: 18,
    beaconOpacity: 0.6,
    ringInnerRatio: 0.68,
    ringOuterRatio: 1.0,
    ringMinRadius: 1.1,
    ringMaxRadius: 3.4,
    ringSegments: 32,
    ringYOffset: 0.1,
    ringOpacity: 0.82,
    pulseSpeedHz: 0.9,
  },
  lab: {
    defaultSeed: 2027,
    gridSize: 64,
    groundSegments: 16,
    progressStep: 0.01,
    defaultProgress: 0.48,
    defaultPlaySpeed: 0.28,
    cameraPosition: [0, 26, 36] as const,
    cameraFov: 38,
    cameraNear: 0.5,
    cameraFar: 280,
    minDistance: 8,
    maxDistance: 100,
    maxPolarAngleRatio: 0.48,
    ambientIntensity: 0.55,
    directionalIntensity: 1.15,
    directionalPosition: [28, 36, 20] as const,
    planeColorToken: 'surface-1' as ThemeColor,
    planeRoughness: 0.92,
    planeMetalness: 0.04,
    gridMajorToken: 'line' as ThemeColor,
    gridMinorToken: 'surface-2' as ThemeColor,
    backgroundToken: 'bg' as ThemeColor,
    ambientColorToken: 'text-dim' as ThemeColor,
    directionalColorToken: 'text' as ThemeColor,
  },
  /** Integration metadata for Lane W3 sand dynamics FX (budget separate from Lane H). */
  sandFx: {
    maxDrawCalls: 3,
    expectedByComponent: {
      sandGrains: 1,
      dustPlume: 1,
      tremorRidge: 1,
    },
    reusesFxSeededRng: true,
    reusesFxBuilders: true,
  },
} as const;

export type FxConfig = typeof fxConfig;

export interface SpoofGlitchFrameState {
  visible: boolean;
  clampedIntensity: number;
  flicker: number;
  shellOpacity: number;
  ringOpacity: number;
  ringScale: number;
  ringRotationY: number;
}

export interface TamperPulseFrameState {
  visible: boolean;
  progress: number;
  beamOpacity: number;
  beamScaleY: number;
  ringRadius: number;
  ringOpacity: number;
}

export interface QuarantineDomeFrameState {
  visible: boolean;
  progress: number;
  radius: number;
  scale: number;
  domeOpacity: number;
  ringOpacity: number;
}

export interface RescueBeaconFrameState {
  visible: boolean;
  progress: number;
  routeProgress: number;
  beaconHeightScale: number;
  beaconOpacity: number;
  ringRadius: number;
  ringOpacity: number;
}

export function resolveFxColor(token: ThemeColor): string {
  return theme.colors[token];
}

export function clampFxUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function clampFxProgress(value: number): number {
  return clampFxUnit(value);
}

function envelopeFade(progress: number, fadeInEnd: number, fadeOutStart: number): number {
  if (progress <= 0 || progress >= 1) return 0;
  if (progress < fadeInEnd) {
    return fadeInEnd > 0 ? progress / fadeInEnd : 1;
  }
  if (progress > fadeOutStart) {
    const span = 1 - fadeOutStart;
    return span > 0 ? (1 - progress) / span : 0;
  }
  return 1;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

export function computeSpoofGlitchState(
  elapsedSec: number,
  intensity: number,
  flagged: boolean,
  reducedMotion = false,
): SpoofGlitchFrameState {
  const clampedIntensity = clampFxUnit(intensity);
  if (!flagged || clampedIntensity <= 0) {
    return {
      visible: false,
      clampedIntensity,
      flicker: 0,
      shellOpacity: 0,
      ringOpacity: 0,
      ringScale: 1,
      ringRotationY: 0,
    };
  }

  const cfg = fxConfig.spoofGlitch;
  const safeTime = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const primaryWave = 0.5 + 0.5 * Math.sin(safeTime * cfg.flickerFreqHz * Math.PI * 2);
  const secondaryWave =
    0.5 + 0.5 * Math.sin(safeTime * cfg.secondaryFlickerFreqHz * Math.PI * 2 + 1.1);
  const rawFlicker = 0.35 + 0.65 * (primaryWave * 0.65 + secondaryWave * 0.35);
  const flicker = reducedMotion ? cfg.reducedMotionIntensityScale : rawFlicker;

  return {
    visible: true,
    clampedIntensity,
    flicker,
    shellOpacity: cfg.shellBaseOpacity * clampedIntensity * flicker,
    ringOpacity: cfg.baseOpacity * clampedIntensity * (0.5 + 0.5 * flicker),
    ringScale: 0.92 + 0.24 * clampedIntensity + (reducedMotion ? 0 : 0.1 * primaryWave),
    ringRotationY: reducedMotion ? 0 : safeTime * cfg.rotationSpeedRadPerSec,
  };
}

export function computeTamperPulseState(progress: number): TamperPulseFrameState {
  const p = clampFxProgress(progress);
  if (p <= 0 || p >= 1) {
    return {
      visible: false,
      progress: p,
      beamOpacity: 0,
      beamScaleY: 0.01,
      ringRadius: fxConfig.ledgerTamperPulse.ringMinRadius,
      ringOpacity: 0,
    };
  }

  const cfg = fxConfig.ledgerTamperPulse;
  const fade = envelopeFade(p, cfg.fadeInEnd, cfg.fadeOutStart);
  const eased = easeOutCubic(p);

  return {
    visible: true,
    progress: p,
    beamOpacity: cfg.beamOpacity * fade,
    beamScaleY: 0.25 + 0.75 * easeOutCubic(Math.min(1, p * 2.2)),
    ringRadius: cfg.ringMinRadius + (cfg.ringMaxRadius - cfg.ringMinRadius) * eased,
    ringOpacity: cfg.ringOpacity * (1 - p) * (0.55 + 0.45 * fade),
  };
}

export function computeFraudLinkPulsePhase(
  elapsedSec: number,
  index: number,
  strength: number,
  reducedMotion = false,
): number {
  const cfg = fxConfig.fraudRingLinks;
  const clampedStrength = Math.max(cfg.minStrength, Math.min(cfg.maxStrength, clampFxUnit(strength)));
  if (reducedMotion) {
    return (cfg.reducedMotionPhase + index * cfg.pulsePhaseSpread) % 1;
  }
  const safeTime = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const speed = cfg.pulseSpeedHz * (0.7 + 0.6 * clampedStrength);
  const raw = (safeTime * speed + index * cfg.pulsePhaseSpread) % 1;
  return raw < 0 ? raw + 1 : raw;
}

export function computeQuarantineDomeState(
  radius: number,
  progress: number,
): QuarantineDomeFrameState {
  const cfg = fxConfig.quarantineDome;
  const p = clampFxProgress(progress);
  const safeRadius = Number.isFinite(radius)
    ? Math.max(cfg.minRadius, Math.min(cfg.maxRadius, radius))
    : cfg.minRadius;

  if (p <= 0 || p >= 1) {
    return {
      visible: false,
      progress: p,
      radius: safeRadius,
      scale: 0.01,
      domeOpacity: 0,
      ringOpacity: 0,
    };
  }

  const fade = envelopeFade(p, cfg.fadeInEnd, cfg.fadeOutStart);
  const scaleEase = easeOutCubic(Math.min(1, p / Math.max(0.05, cfg.fadeInEnd)));

  return {
    visible: true,
    progress: p,
    radius: safeRadius,
    scale: Math.max(0.05, scaleEase),
    domeOpacity: cfg.domeOpacity * fade,
    ringOpacity: cfg.ringOpacity * fade,
  };
}

export function computeRescueBeaconState(progress: number): RescueBeaconFrameState {
  const cfg = fxConfig.rescueBeacon;
  const p = clampFxProgress(progress);
  if (p <= 0 || p >= 1) {
    return {
      visible: false,
      progress: p,
      routeProgress: 0,
      beaconHeightScale: 0.01,
      beaconOpacity: 0,
      ringRadius: cfg.ringMinRadius,
      ringOpacity: 0,
    };
  }

  const fade = envelopeFade(p, 0.1, 0.9);
  const pulse = (p * 3) % 1;

  return {
    visible: true,
    progress: p,
    routeProgress: easeOutCubic(Math.min(1, p * 1.15)),
    beaconHeightScale: 0.4 + 0.6 * fade,
    beaconOpacity: cfg.beaconOpacity * fade,
    ringRadius: cfg.ringMinRadius + (cfg.ringMaxRadius - cfg.ringMinRadius) * pulse,
    ringOpacity: cfg.ringOpacity * (1 - pulse) * fade,
  };
}
