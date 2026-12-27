/**
 * Local presentational types for scene FX components (AGENTS.md S2).
 * Never import the store or Snapshot types here.
 */

export type FxVec3 = readonly [number, number, number];

export interface FraudRingLink {
  from: FxVec3;
  to: FxVec3;
  strength: number;
}

export interface SpoofGlitchProps {
  position: FxVec3;
  intensity: number;
  flagged: boolean;
  reducedMotion?: boolean;
}

export interface LedgerTamperPulseProps {
  position: FxVec3;
  progress: number;
  reducedMotion?: boolean;
}

export interface FraudRingLinksProps {
  links: readonly FraudRingLink[];
  reducedMotion?: boolean;
}

export interface QuarantineDomeProps {
  position: FxVec3;
  radius: number;
  progress: number;
  reducedMotion?: boolean;
}

export interface RescueBeaconProps {
  from: FxVec3;
  to: FxVec3;
  progress: number;
  reducedMotion?: boolean;
}

export interface FxLabFixtures {
  seed: number;
  spoofGlitch: {
    position: FxVec3;
    intensity: number;
    flagged: boolean;
  };
  ledgerTamperPulse: {
    position: FxVec3;
  };
  fraudRingLinks: readonly FraudRingLink[];
  quarantineDome: {
    position: FxVec3;
    radius: number;
  };
  rescueBeacon: {
    from: FxVec3;
    to: FxVec3;
  };
}
