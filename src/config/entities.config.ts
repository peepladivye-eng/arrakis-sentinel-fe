import type { ThemeColor } from '../theme/theme';

export type EntityGeometryKind =
  | 'crawler'
  | 'dot'
  | 'dome'
  | 'tower'
  | 'tank'
  | 'pylon'
  | 'wing'
  | 'generic';

export interface EntityGeometrySpec {
  geometry: EntityGeometryKind;
  scale: [number, number, number];
  yOffset: number;
  colorToken: ThemeColor;
  roughness: number;
  metalness: number;
  emissiveIntensity: number;
}

export type TrustTier = 'trusted' | 'caution' | 'threat';
export type TrustRingShape = 'check-shield' | 'triangle' | 'crossed-shield';

export interface TrustRingSpec {
  tier: TrustTier;
  colorToken: ThemeColor;
  shape: TrustRingShape;
  trust: number;
  thickness: number;
  outerRadius: number;
  innerRadius: number;
}

export const entitySpecs: Readonly<Record<string, EntityGeometrySpec>> = {
  outpost: {
    geometry: 'dome',
    scale: [1.35, 1.0, 1.35],
    yOffset: 0,
    colorToken: 'water',
    roughness: 0.65,
    metalness: 0.18,
    emissiveIntensity: 0.18,
  },
  refinery: {
    geometry: 'tower',
    scale: [1.15, 1.45, 1.15],
    yOffset: 0,
    colorToken: 'spice',
    roughness: 0.58,
    metalness: 0.25,
    emissiveIntensity: 0.24,
  },
  depot: {
    geometry: 'tank',
    scale: [1.15, 0.95, 1.15],
    yOffset: 0,
    colorToken: 'text',
    roughness: 0.52,
    metalness: 0.35,
    emissiveIntensity: 0.08,
  },
  vendor: {
    geometry: 'dome',
    scale: [0.95, 0.8, 0.95],
    yOffset: 0,
    colorToken: 'warn',
    roughness: 0.62,
    metalness: 0.16,
    emissiveIntensity: 0.2,
  },
  harvester: {
    geometry: 'crawler',
    scale: [1.05, 0.95, 1.15],
    yOffset: 0.05,
    colorToken: 'spice',
    roughness: 0.48,
    metalness: 0.3,
    emissiveIntensity: 0.28,
  },
  carrier: {
    geometry: 'dot',
    scale: [0.85, 0.85, 0.85],
    yOffset: 0.1,
    colorToken: 'water',
    roughness: 0.42,
    metalness: 0.2,
    emissiveIntensity: 0.35,
  },
  sensor: {
    geometry: 'pylon',
    scale: [0.8, 1.15, 0.8],
    yOffset: 0,
    colorToken: 'trust',
    roughness: 0.4,
    metalness: 0.45,
    emissiveIntensity: 0.4,
  },
  rescuer: {
    geometry: 'wing',
    scale: [1.15, 0.9, 1.15],
    yOffset: 1.4,
    colorToken: 'trust',
    roughness: 0.35,
    metalness: 0.5,
    emissiveIntensity: 0.32,
  },
};

export const fallbackEntitySpec: EntityGeometrySpec = {
  geometry: 'generic',
  scale: [0.85, 0.85, 0.85],
  yOffset: 0.15,
  colorToken: 'text-dim',
  roughness: 0.55,
  metalness: 0.2,
  emissiveIntensity: 0.15,
};

export const trustConfig = {
  thresholds: {
    trusted: 0.6,
    caution: 0.35,
  },
  ring: {
    outerRadius: 1.45,
    minThickness: 0.1,
    maxThickness: 0.38,
    yOffset: 0.08,
    glyphRadius: 1.85,
    glyphSize: 0.52,
    glyphYOffset: 0.14,
  },
  tierStyle: {
    trusted: { colorToken: 'trust' as ThemeColor, shape: 'check-shield' as TrustRingShape },
    caution: { colorToken: 'warn' as ThemeColor, shape: 'triangle' as TrustRingShape },
    threat: { colorToken: 'threat' as ThemeColor, shape: 'crossed-shield' as TrustRingShape },
  },
} as const;

export const routeConfig = {
  width: 0.36,
  dashLength: 1.25,
  gapLength: 0.75,
  speed: 2.2,
  dimmedSpeed: 0.45,
  opacity: 0.92,
  dimmedOpacity: 0.28,
  yOffset: 0.16,
  colorTokenByOwner: {
    harvester: 'spice',
    spice: 'spice',
    carrier: 'water',
    water: 'water',
    rescuer: 'trust',
    vendor: 'warn',
  } as Readonly<Record<string, ThemeColor>>,
  fallbackColorToken: 'text-dim' as ThemeColor,
} as const;

export const overlayConfig = {
  risk: {
    yOffset: 0.04,
    defaultOpacity: 0.85,
    isolineLow: 0.3,
    isolineHigh: 0.6,
    isolineWidth: 0.022,
    pulseSpeedHz: 0.55,
    pulseAmplitude: 0.28,
    upperBoundTintOpacity: 0.38,
  },
  storm: {
    minIntensity: 0.06,
    maxHeight: 5.5,
    basePointSize: 18,
    driftSpeed: 2.4,
    swirlStrength: 0.55,
    defaultWind: [-0.85, 0.52] as readonly [number, number],
  },
  hotspot: {
    yOffset: 0.22,
    baseRadius: 0.75,
    maxHeight: 3.4,
    pulseSpeedHz: 0.7,
    highThreshold: 0.6,
    midThreshold: 0.3,
  },
  thumper: {
    yOffset: 0.08,
    defaultRadius: 6,
    pulseSpeedHz: 0.9,
    stakeHeight: 1.5,
  },
  wormRipple: {
    yOffset: 0.11,
    defaultDurationSec: 2.4,
    defaultMaxRadius: 7.5,
    ringCount: 3,
    burstParticles: 28,
  },
} as const;

export const statusVisualConfig = {
  ok: { scaleMult: 1.0, ySink: 0, pulseHz: 0, tintToken: null as ThemeColor | null },
  degraded: { scaleMult: 0.96, ySink: 0, pulseHz: 0.6, tintToken: 'warn' as ThemeColor | null },
  quarantined: { scaleMult: 1.02, ySink: 0, pulseHz: 1.8, tintToken: 'threat' as ThemeColor | null },
  lost: { scaleMult: 0.72, ySink: -0.22, pulseHz: 0.25, tintToken: 'text-dim' as ThemeColor | null },
} as const;

export function isKnownEntityKind(kind: string): boolean {
  return Object.prototype.hasOwnProperty.call(entitySpecs, kind);
}

export function getEntitySpec(kind: string): EntityGeometrySpec {
  if (isKnownEntityKind(kind)) {
    const spec = entitySpecs[kind];
    if (spec) return spec;
  }
  return fallbackEntitySpec;
}

export function getRouteColorToken(owner: string): ThemeColor {
  const key = owner.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(routeConfig.colorTokenByOwner, key)) {
    return routeConfig.colorTokenByOwner[key] ?? routeConfig.fallbackColorToken;
  }
  return routeConfig.fallbackColorToken;
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function resolveTrustTier(trust: number): TrustTier {
  const clamped = clampUnit(trust);
  if (clamped >= trustConfig.thresholds.trusted) return 'trusted';
  if (clamped >= trustConfig.thresholds.caution) return 'caution';
  return 'threat';
}

export function resolveTrustRing(trust: number): TrustRingSpec {
  const clamped = clampUnit(trust);
  const tier = resolveTrustTier(clamped);
  const style = trustConfig.tierStyle[tier];
  const thickness =
    trustConfig.ring.minThickness +
    (trustConfig.ring.maxThickness - trustConfig.ring.minThickness) * clamped;
  const outerRadius = trustConfig.ring.outerRadius;
  return {
    tier,
    colorToken: style.colorToken,
    shape: style.shape,
    trust: clamped,
    thickness,
    outerRadius,
    innerRadius: Math.max(0.05, outerRadius - thickness),
  };
}
