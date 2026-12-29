import type { ThemeColor } from '../theme/theme';
import { worldConfig } from './world.config';

export type EntityGeometryKind =
  | 'crawler'
  | 'dot'
  | 'dome'
  | 'tower'
  | 'tank'
  | 'pylon'
  | 'wing'
  | 'generic';

export interface EntityPhysicalMeters {
  readonly widthM: number;
  readonly heightM: number;
  readonly lengthM: number;
}

export interface EntityGeometrySpec {
  geometry: EntityGeometryKind;
  /** Physical footprint and height in real-world meters (converted via `worldConfig.region.unitMeters`). */
  physicalMeters: EntityPhysicalMeters;
  /** World-space scale derived from `physicalMeters`, `worldConfig.region.unitMeters`, and `entityScaleConfig.visualScaleMultiplier`. */
  scale: [number, number, number];
  /** Vertical seating offset relative to the grounded terrain surface (0 for ground units). */
  yOffset: number;
  colorToken: ThemeColor;
  roughness: number;
  metalness: number;
  /** Body emissive intensity is strictly 0 so shapes read as realistic lit hardware, never glowing toys. */
  emissiveIntensity: number;
  /** Height of the small emissive status beacon in local unscaled geometry units. */
  beaconLocalY: number;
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

/**
 * Scale conversion between real-world meters and centered world units.
 * `worldConfig.region.unitMeters` defines meters per world unit (1000 m/wu).
 * `visualScaleMultiplier` scales realistic silhouettes slightly above 1:1 metric size
 * so structures remain distinguishable small forms at mid/overview (43-83 wu) while
 * shrinking to tiny specks at far-out distances (340+ wu).
 */
export const entityScaleConfig = {
  unitMeters: worldConfig.region.unitMeters,
  visualScaleMultiplier: 28,
} as const;

export function metersToWorldUnits(
  meters: number,
  unitMeters: number = entityScaleConfig.unitMeters,
): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  const safeUnitMeters = Number.isFinite(unitMeters) && unitMeters > 0 ? unitMeters : 1000;
  return meters / safeUnitMeters;
}

export function metersToRenderScale(
  meters: number,
  unitMeters: number = entityScaleConfig.unitMeters,
  visualScaleMultiplier: number = entityScaleConfig.visualScaleMultiplier,
): number {
  return metersToWorldUnits(meters, unitMeters) * visualScaleMultiplier;
}

function buildScaleFromMeters(
  m: EntityPhysicalMeters,
  unitMeters: number = entityScaleConfig.unitMeters,
): [number, number, number] {
  return [
    metersToRenderScale(m.widthM, unitMeters),
    metersToRenderScale(m.heightM, unitMeters),
    metersToRenderScale(m.lengthM, unitMeters),
  ];
}

export const entityMaterialConfig = {
  rimIntensity: 0.42,
  rimPower: 3.0,
  statusLight: {
    radius: 0.09,
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.1,
    yPadding: 0.06,
  },
  grounding: {
    /** Uses `worldConfig.detailAmp` bounded by `worldConfig.dunes.amplitude`. */
    detailAmp: Math.min(worldConfig.detailAmp, worldConfig.dunes.amplitude),
    /** Small sink guard in world units so contact pads never leave floating gaps on slopes. */
    seatBias: -0.02,
  },
  contactShadow: {
    yOffset: 0.025,
    radiusFactor: 1.35,
    minRadius: 0.35,
    opacity: 0.42,
    colorToken: 'rock' as const,
  },
  dustTrail: {
    puffsPerVehicle: 6,
    maxVehicles: 16,
    baseSize: 0.9,
    opacity: 0.28,
    driftSpeed: 1.4,
    riseSpeed: 0.32,
    spreadRadius: 0.55,
    colorToken: 'dust' as const,
  },
} as const;

export const entitySpecs: Readonly<Record<string, EntityGeometrySpec>> = {
  outpost: {
    geometry: 'dome',
    physicalMeters: { widthM: 28, heightM: 18, lengthM: 28 },
    scale: buildScaleFromMeters({ widthM: 28, heightM: 18, lengthM: 28 }),
    yOffset: 0,
    colorToken: 'water',
    roughness: 0.78,
    metalness: 0.22,
    emissiveIntensity: 0,
    beaconLocalY: 0.98,
  },
  refinery: {
    geometry: 'tower',
    physicalMeters: { widthM: 24, heightM: 30, lengthM: 24 },
    scale: buildScaleFromMeters({ widthM: 24, heightM: 30, lengthM: 24 }),
    yOffset: 0,
    colorToken: 'spice',
    roughness: 0.68,
    metalness: 0.38,
    emissiveIntensity: 0,
    beaconLocalY: 1.82,
  },
  depot: {
    geometry: 'tank',
    physicalMeters: { widthM: 22, heightM: 16, lengthM: 22 },
    scale: buildScaleFromMeters({ widthM: 22, heightM: 16, lengthM: 22 }),
    yOffset: 0,
    colorToken: 'text',
    roughness: 0.62,
    metalness: 0.46,
    emissiveIntensity: 0,
    beaconLocalY: 1.12,
  },
  vendor: {
    geometry: 'dome',
    physicalMeters: { widthM: 16, heightM: 12, lengthM: 16 },
    scale: buildScaleFromMeters({ widthM: 16, heightM: 12, lengthM: 16 }),
    yOffset: 0,
    colorToken: 'warn',
    roughness: 0.76,
    metalness: 0.18,
    emissiveIntensity: 0,
    beaconLocalY: 0.96,
  },
  harvester: {
    geometry: 'crawler',
    physicalMeters: { widthM: 12, heightM: 10, lengthM: 14 },
    scale: buildScaleFromMeters({ widthM: 12, heightM: 10, lengthM: 14 }),
    yOffset: 0.01,
    colorToken: 'spice',
    roughness: 0.58,
    metalness: 0.44,
    emissiveIntensity: 0,
    beaconLocalY: 0.76,
  },
  carrier: {
    geometry: 'dot',
    physicalMeters: { widthM: 10, heightM: 9, lengthM: 11 },
    scale: buildScaleFromMeters({ widthM: 10, heightM: 9, lengthM: 11 }),
    yOffset: 0.02,
    colorToken: 'water',
    roughness: 0.54,
    metalness: 0.36,
    emissiveIntensity: 0,
    beaconLocalY: 0.78,
  },
  sensor: {
    geometry: 'pylon',
    physicalMeters: { widthM: 7, heightM: 16, lengthM: 7 },
    scale: buildScaleFromMeters({ widthM: 7, heightM: 16, lengthM: 7 }),
    yOffset: 0,
    colorToken: 'trust',
    roughness: 0.48,
    metalness: 0.55,
    emissiveIntensity: 0,
    beaconLocalY: 1.72,
  },
  rescuer: {
    geometry: 'wing',
    physicalMeters: { widthM: 14, heightM: 9, lengthM: 14 },
    scale: buildScaleFromMeters({ widthM: 14, heightM: 9, lengthM: 14 }),
    yOffset: metersToRenderScale(24),
    colorToken: 'trust',
    roughness: 0.42,
    metalness: 0.58,
    emissiveIntensity: 0,
    beaconLocalY: 0.28,
  },
};

export const fallbackEntitySpec: EntityGeometrySpec = {
  geometry: 'generic',
  physicalMeters: { widthM: 10, heightM: 10, lengthM: 10 },
  scale: buildScaleFromMeters({ widthM: 10, heightM: 10, lengthM: 10 }),
  yOffset: 0.02,
  colorToken: 'text-dim',
  roughness: 0.68,
  metalness: 0.3,
  emissiveIntensity: 0,
  beaconLocalY: 1.15,
};

export const markerLegibilityConfig = {
  minPixelSize: worldConfig.markers.minPixelSize,
  fadeStartDistance: worldConfig.markers.fadeStartDistance,
  fadeEndDistance: worldConfig.markers.fadeEndDistance,
  defaultViewportHeightPx: 720,
  defaultFovDeg: worldConfig.camera.fov,
  /** Maximum magnification allowed by min-pixel clamping so distant markers stay refined. */
  maxClampScaleMultiplier: 6.0,
  lod: {
    /** Camera distance beyond which trust rings/glyphs collapse into fewer instanced dots. */
    trustCollapseDistance: 155,
    /** Camera distance beyond which hotspot pins/rings collapse into fewer instanced dots. */
    hotspotCollapseDistance: 145,
    /** Spatial cell size (world units) used for deterministic LOD clustering. */
    clusterCellSize: 10,
    dotBaseRadius: 0.45,
    dotYOffset: 0.22,
  },
} as const;

export const trustConfig = {
  thresholds: {
    trusted: 0.6,
    caution: 0.35,
  },
  ring: {
    outerRadius: 1.05,
    minThickness: 0.055,
    maxThickness: 0.145,
    yOffset: 0.075,
    decalSegments: 4,
    glyphRadius: 1.25,
    glyphSize: 0.26,
    glyphYOffset: 0.1,
    edgeFeather: 0.025,
  },
  tierStyle: {
    trusted: { colorToken: 'trust' as ThemeColor, shape: 'check-shield' as TrustRingShape },
    caution: { colorToken: 'warn' as ThemeColor, shape: 'triangle' as TrustRingShape },
    threat: { colorToken: 'threat' as ThemeColor, shape: 'crossed-shield' as TrustRingShape },
  },
} as const;

export const routeConfig = {
  width: 0.16,
  dashLength: 1.25,
  gapLength: 0.85,
  speed: 2.0,
  dimmedSpeed: 0.45,
  opacity: 0.88,
  dimmedOpacity: 0.26,
  yOffset: 0.11,
  maxSegmentStepCells: 0.85,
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
    yOffset: 0.045,
    decalSegments: 64,
    defaultOpacity: 0.8,
    isolineLow: 0.3,
    isolineHigh: 0.6,
    isolineWidth: 0.014,
    pulseSpeedHz: 0.55,
    pulseAmplitude: 0.24,
    upperBoundTintOpacity: 0.34,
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
    yOffset: 0.135,
    baseRadius: 0.68,
    radiusScale: 0.9,
    ringInnerRatio: 0.89,
    pinRadius: 0.16,
    pinBaseHeight: 0.65,
    maxHeight: 1.85,
    pulseSpeedHz: 0.7,
    highThreshold: 0.6,
    midThreshold: 0.3,
    emissiveIntensity: 0.22,
  },
  thumper: {
    yOffset: 0.095,
    defaultRadius: 5.5,
    ringInnerRatio: 0.92,
    pulseSpeedHz: 0.9,
    stakeHeight: 0.95,
    stakeTopRadius: 0.09,
    stakeBottomRadius: 0.19,
  },
  wormRipple: {
    yOffset: 0.125,
    ringInnerRatio: 0.91,
    defaultDurationSec: 2.4,
    defaultMaxRadius: 7.5,
    ringCount: 3,
    burstParticles: 28,
  },
} as const;

export const statusVisualConfig = {
  ok: { scaleMult: 1.0, ySink: 0, pulseHz: 0, tintToken: null as ThemeColor | null },
  degraded: { scaleMult: 0.98, ySink: 0, pulseHz: 0.6, tintToken: 'warn' as ThemeColor | null },
  quarantined: { scaleMult: 1.0, ySink: 0, pulseHz: 1.8, tintToken: 'threat' as ThemeColor | null },
  lost: { scaleMult: 0.85, ySink: -0.06, pulseHz: 0.25, tintToken: 'text-dim' as ThemeColor | null },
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
