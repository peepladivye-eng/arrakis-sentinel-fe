import fs from 'node:fs';
import path from 'node:path';
import { Group, InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { fxCopy } from '../config/copy/fx.en';
import {
  clampFxProgress,
  clampFxUnit,
  computeFraudLinkPulsePhase,
  computeQuarantineDomeState,
  computeRescueBeaconState,
  computeSpoofGlitchState,
  computeTamperPulseState,
  fxConfig,
  resolveFxColor,
} from '../config/fx.config';
import { labEntries } from '../lab/labRegistry';
import {
  buildFraudRingLinksGroup,
  buildFxLabFixtures,
  buildLedgerTamperPulseGroup,
  buildQuarantineDomeGroup,
  buildRescueBeaconGroup,
  buildSeededFraudLinks,
  buildSpoofGlitchGroup,
  countThreeDrawCalls,
  createRescueRouteCurve,
  disposeObject3DTree,
  FX_LAB_SEED,
} from '../scene/fx';
import { theme } from '../theme/theme';

const rootDir = path.resolve(__dirname, '..', '..');
const ownedPaths = [
  path.join(rootDir, 'src', 'scene', 'fx'),
  path.join(rootDir, 'src', 'config', 'fx.config.ts'),
  path.join(rootDir, 'src', 'config', 'copy', 'fx.en.ts'),
];

const HEX_COLOR_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const FUNC_COLOR_RE = /\b(?:rgba?|hsla?)\s*\(/gi;

function collectSourceFiles(targetPath: string): string[] {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return [targetPath];
  const results: string[] = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('fx.config tokens and tunable parameters', () => {
  it('references only valid theme color tokens', () => {
    const tokens = [
      fxConfig.spoofGlitch.colorToken,
      fxConfig.spoofGlitch.accentColorToken,
      fxConfig.ledgerTamperPulse.colorToken,
      fxConfig.ledgerTamperPulse.coreColorToken,
      fxConfig.fraudRingLinks.colorToken,
      fxConfig.fraudRingLinks.pulseColorToken,
      fxConfig.quarantineDome.colorToken,
      fxConfig.quarantineDome.ringColorToken,
      fxConfig.rescueBeacon.colorToken,
      fxConfig.rescueBeacon.accentColorToken,
      fxConfig.lab.planeColorToken,
      fxConfig.lab.gridMajorToken,
      fxConfig.lab.gridMinorToken,
      fxConfig.lab.backgroundToken,
      fxConfig.lab.ambientColorToken,
      fxConfig.lab.directionalColorToken,
    ];

    for (const token of tokens) {
      expect(token in theme.colors).toBe(true);
      expect(resolveFxColor(token)).toBe(theme.colors[token]);
    }
  });

  it('defines positive geometry, animation, and draw-call budget values', () => {
    expect(fxConfig.budget.maxDrawCalls).toBe(12);
    const expectedSum = Object.values(fxConfig.budget.expectedByEffect).reduce((a, b) => a + b, 0);
    expect(expectedSum).toBeLessThanOrEqual(fxConfig.budget.maxDrawCalls);

    expect(fxConfig.spoofGlitch.shellHeight).toBeGreaterThan(0);
    expect(fxConfig.spoofGlitch.ringOuterRadius).toBeGreaterThan(
      fxConfig.spoofGlitch.ringInnerRadius,
    );
    expect(fxConfig.ledgerTamperPulse.beamMaxHeight).toBeGreaterThan(0);
    expect(fxConfig.ledgerTamperPulse.ringMaxRadius).toBeGreaterThan(
      fxConfig.ledgerTamperPulse.ringMinRadius,
    );
    expect(fxConfig.fraudRingLinks.lineRadius).toBeGreaterThan(0);
    expect(fxConfig.quarantineDome.maxRadius).toBeGreaterThan(fxConfig.quarantineDome.minRadius);
    expect(fxConfig.rescueBeacon.beaconHeight).toBeGreaterThan(0);
    expect(fxConfig.rescueBeacon.ringMaxRadius).toBeGreaterThan(
      fxConfig.rescueBeacon.ringMinRadius,
    );
  });

  it('clamps unit and progress helpers safely across invalid inputs', () => {
    expect(clampFxUnit(-5)).toBe(0);
    expect(clampFxUnit(0.42)).toBe(0.42);
    expect(clampFxUnit(9)).toBe(1);
    expect(clampFxUnit(Number.NaN)).toBe(0);
    expect(clampFxProgress(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('fx animation state helpers', () => {
  it('computes SpoofGlitch visibility, flicker, and reduced motion deterministically', () => {
    expect(computeSpoofGlitchState(1.2, 0.8, false).visible).toBe(false);
    expect(computeSpoofGlitchState(1.2, 0, true).visible).toBe(false);

    const active = computeSpoofGlitchState(0.5, 0.9, true, false);
    expect(active.visible).toBe(true);
    expect(active.shellOpacity).toBeGreaterThan(0);
    expect(active.ringOpacity).toBeGreaterThan(0);

    const reduced = computeSpoofGlitchState(2.3, 0.8, true, true);
    expect(reduced.flicker).toBe(fxConfig.spoofGlitch.reducedMotionIntensityScale);
    expect(reduced.ringRotationY).toBe(0);
  });

  it('computes LedgerTamperPulse envelope from config bounds', () => {
    expect(computeTamperPulseState(0).visible).toBe(false);
    expect(computeTamperPulseState(1).visible).toBe(false);

    const mid = computeTamperPulseState(0.45);
    expect(mid.visible).toBe(true);
    expect(mid.beamOpacity).toBeCloseTo(fxConfig.ledgerTamperPulse.beamOpacity, 5);
    expect(mid.ringRadius).toBeGreaterThan(fxConfig.ledgerTamperPulse.ringMinRadius);
    expect(mid.ringRadius).toBeLessThan(fxConfig.ledgerTamperPulse.ringMaxRadius);
  });

  it('computes FraudRingLinks phase wrapping in [0, 1)', () => {
    for (let i = 0; i < 10; i += 1) {
      const p = computeFraudLinkPulsePhase(3.7, i, 0.8, false);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
    }
    const rmA = computeFraudLinkPulsePhase(1, 2, 0.9, true);
    const rmB = computeFraudLinkPulsePhase(99, 2, 0.9, true);
    expect(rmA).toBe(rmB);
  });

  it('computes QuarantineDome radius clamping and scale easing', () => {
    expect(computeQuarantineDomeState(5, 0).visible).toBe(false);
    expect(computeQuarantineDomeState(5, 1).visible).toBe(false);

    const clampedLow = computeQuarantineDomeState(0.01, 0.5);
    expect(clampedLow.radius).toBe(fxConfig.quarantineDome.minRadius);
    const clampedHigh = computeQuarantineDomeState(999, 0.5);
    expect(clampedHigh.radius).toBe(fxConfig.quarantineDome.maxRadius);

    const early = computeQuarantineDomeState(6, 0.08);
    const mid = computeQuarantineDomeState(6, 0.5);
    expect(mid.scale).toBeGreaterThan(early.scale);
    expect(mid.domeOpacity).toBeCloseTo(fxConfig.quarantineDome.domeOpacity, 5);
  });

  it('computes RescueBeacon arc progression and route curve lift', () => {
    expect(computeRescueBeaconState(0).visible).toBe(false);
    expect(computeRescueBeaconState(1).visible).toBe(false);

    const early = computeRescueBeaconState(0.2);
    const late = computeRescueBeaconState(0.75);
    expect(late.routeProgress).toBeGreaterThan(early.routeProgress);

    const curve = createRescueRouteCurve([0, 0, 0], [16, 0, 0]);
    const midPoint = curve.getPoint(0.5);
    expect(midPoint.y).toBeGreaterThan(fxConfig.rescueBeacon.routeArcHeightMin);
  });
});

describe('draw-call budget and instancing (<= 12 total)', () => {
  it('stays at or below 12 draw calls for the full FX lab scene', () => {
    const fixtures = buildFxLabFixtures(FX_LAB_SEED);
    const root = new Group();
    root.name = 'fx-lab-scene';

    const spoof = buildSpoofGlitchGroup(fixtures.spoofGlitch.position, true);
    const tamper = buildLedgerTamperPulseGroup(fixtures.ledgerTamperPulse.position, true);
    const ring = buildFraudRingLinksGroup(fixtures.fraudRingLinks);
    const dome = buildQuarantineDomeGroup(
      fixtures.quarantineDome.position,
      fixtures.quarantineDome.radius,
      true,
    );
    const rescue = buildRescueBeaconGroup(
      fixtures.rescueBeacon.from,
      fixtures.rescueBeacon.to,
      true,
    );

    root.add(spoof, tamper, ring, dome, rescue);

    expect(countThreeDrawCalls(spoof)).toBe(fxConfig.budget.expectedByEffect.spoofGlitch);
    expect(countThreeDrawCalls(tamper)).toBe(fxConfig.budget.expectedByEffect.ledgerTamperPulse);
    expect(countThreeDrawCalls(ring)).toBe(fxConfig.budget.expectedByEffect.fraudRingLinks);
    expect(countThreeDrawCalls(dome)).toBe(fxConfig.budget.expectedByEffect.quarantineDome);
    expect(countThreeDrawCalls(rescue)).toBe(fxConfig.budget.expectedByEffect.rescueBeacon);

    const totalCalls = countThreeDrawCalls(root);
    expect(totalCalls).toBe(11);
    expect(totalCalls).toBeLessThanOrEqual(fxConfig.budget.maxDrawCalls);

    disposeObject3DTree(root);
  });

  it('uses InstancedMesh for FraudRingLinks so draw calls stay constant as links scale', () => {
    const small = buildFraudRingLinksGroup(buildSeededFraudLinks(FX_LAB_SEED, 3, 0));
    const medium = buildFraudRingLinksGroup(buildSeededFraudLinks(FX_LAB_SEED, 8, 6));
    const large = buildFraudRingLinksGroup(buildSeededFraudLinks(FX_LAB_SEED, 16, 24));

    expect(countThreeDrawCalls(small)).toBe(2);
    expect(countThreeDrawCalls(medium)).toBe(2);
    expect(countThreeDrawCalls(large)).toBe(2);

    const instancedChildren = large.children.filter((c) => c instanceof InstancedMesh);
    expect(instancedChildren.length).toBe(2);
    expect((instancedChildren[0] as InstancedMesh).count).toBe(40);

    const empty = buildFraudRingLinksGroup([]);
    expect(countThreeDrawCalls(empty)).toBe(0);

    disposeObject3DTree(small);
    disposeObject3DTree(medium);
    disposeObject3DTree(large);
    disposeObject3DTree(empty);
  });

  it('emits zero draw calls when SpoofGlitch is not flagged or progress is inactive', () => {
    const spoofOff = buildSpoofGlitchGroup([0, 0, 0], false);
    const tamperOff = buildLedgerTamperPulseGroup([0, 0, 0], false);
    const domeOff = buildQuarantineDomeGroup([0, 0, 0], 5, false);
    const rescueOff = buildRescueBeaconGroup([0, 0, 0], [10, 0, 0], false);

    expect(countThreeDrawCalls(spoofOff)).toBe(0);
    expect(countThreeDrawCalls(tamperOff)).toBe(0);
    expect(countThreeDrawCalls(domeOff)).toBe(0);
    expect(countThreeDrawCalls(rescueOff)).toBe(0);

    disposeObject3DTree(spoofOff);
    disposeObject3DTree(tamperOff);
    disposeObject3DTree(domeOff);
    disposeObject3DTree(rescueOff);
  });
});

describe('seeded fixtures, lab registry, and hygiene rules', () => {
  it('generates deterministic fixtures for identical seeds and varies across seeds', () => {
    const a = buildFxLabFixtures(2027);
    const b = buildFxLabFixtures(2027);
    const c = buildFxLabFixtures(99);

    expect(a).toEqual(b);
    expect(a.spoofGlitch.position).not.toEqual(c.spoofGlitch.position);
    expect(a.fraudRingLinks.length).toBeGreaterThanOrEqual(8);
  });

  it('registers all FX lab pages in labRegistry', () => {
    const expectedIds = [
      fxCopy.fx.labs.showcase.id,
      fxCopy.fx.labs.spoofGlitch.id,
      fxCopy.fx.labs.ledgerTamperPulse.id,
      fxCopy.fx.labs.fraudRingLinks.id,
      fxCopy.fx.labs.quarantineDome.id,
      fxCopy.fx.labs.rescueBeacon.id,
    ];
    for (const id of expectedIds) {
      expect(labEntries.some((entry) => entry.id === id)).toBe(true);
    }
  });

  it('contains no color literals, no Math.random, and no store/Snapshot imports in Lane H files', () => {
    const files = ownedPaths.flatMap(collectSourceFiles);
    expect(files.length).toBeGreaterThanOrEqual(10);

    const violations: string[] = [];
    for (const file of files) {
      const rel = path.relative(rootDir, file);
      const content = fs.readFileSync(file, 'utf8');
      if (HEX_COLOR_RE.test(content)) violations.push(`${rel}: hex literal`);
      HEX_COLOR_RE.lastIndex = 0;
      if (FUNC_COLOR_RE.test(content)) violations.push(`${rel}: functional color literal`);
      FUNC_COLOR_RE.lastIndex = 0;
      if (/Math\.random\s*\(/.test(content)) violations.push(`${rel}: Math.random`);
      if (/from\s+['"][^'"]*api\/types['"]/.test(content)) violations.push(`${rel}: imports api/types`);
      if (/from\s+['"][^'"]*store['"]/.test(content)) violations.push(`${rel}: imports store`);
    }
    expect(violations).toEqual([]);
  });
});
