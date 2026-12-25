import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  entitySpecs,
  fallbackEntitySpec,
  getEntitySpec,
  getRouteColorToken,
  isKnownEntityKind,
  resolveTrustRing,
  resolveTrustTier,
  trustConfig,
} from '../config/entities.config';
import { labEntries } from '../lab/labRegistry';
import { cellToWorld, packGridToUint8, sampleGridNormalized } from '../scene/entities/coords';
import { buildEntitiesLabFixtures, ENTITIES_LAB_SEED } from '../scene/entities/fixtures';
import { createEntityGeometry, createTrustGlyphGeometry } from '../scene/entities/geometries';
import { theme } from '../theme/theme';

const rootDir = path.resolve(__dirname, '..', '..');
const ownedPaths = [
  path.join(rootDir, 'src', 'scene', 'entities'),
  path.join(rootDir, 'src', 'scene', 'overlays'),
  path.join(rootDir, 'src', 'config', 'entities.config.ts'),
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

describe('entities.config kind lookup & fallback', () => {
  it('resolves every known kind to a valid spec with a theme color token', () => {
    const expectedKinds = [
      'outpost',
      'refinery',
      'depot',
      'vendor',
      'harvester',
      'carrier',
      'sensor',
      'rescuer',
    ];
    for (const kind of expectedKinds) {
      expect(isKnownEntityKind(kind)).toBe(true);
      const spec = getEntitySpec(kind);
      expect(spec).toBe(entitySpecs[kind]);
      expect(spec.colorToken in theme.colors).toBe(true);
      expect(spec.scale.every((s) => s > 0)).toBe(true);
    }
  });

  it('falls back to the generic marker for unknown kinds and prototype keys', () => {
    for (const unknown of ['unknown_artifact', 'worm_boss', '', 'toString', 'constructor']) {
      expect(isKnownEntityKind(unknown)).toBe(false);
      expect(getEntitySpec(unknown)).toBe(fallbackEntitySpec);
      expect(getEntitySpec(unknown).geometry).toBe('generic');
    }
  });

  it('maps route owners to semantic color tokens with fallback', () => {
    expect(getRouteColorToken('harvester')).toBe('spice');
    expect(getRouteColorToken('spice')).toBe('spice');
    expect(getRouteColorToken('carrier')).toBe('water');
    expect(getRouteColorToken('water')).toBe('water');
    expect(getRouteColorToken('rescuer')).toBe('trust');
    expect(getRouteColorToken('unknown_owner')).toBe('text-dim');
  });
});

describe('trust-to-ring mapping', () => {
  it('maps trust ranges to jade/gold/red tokens and shape variants', () => {
    const trusted = resolveTrustRing(0.85);
    expect(trusted.tier).toBe('trusted');
    expect(trusted.colorToken).toBe('trust');
    expect(trusted.shape).toBe('check-shield');

    const atTrustedBoundary = resolveTrustRing(0.6);
    expect(atTrustedBoundary.tier).toBe('trusted');
    expect(atTrustedBoundary.shape).toBe('check-shield');

    const caution = resolveTrustRing(0.48);
    expect(caution.tier).toBe('caution');
    expect(caution.colorToken).toBe('warn');
    expect(caution.shape).toBe('triangle');

    const atCautionBoundary = resolveTrustRing(0.35);
    expect(atCautionBoundary.tier).toBe('caution');
    expect(atCautionBoundary.shape).toBe('triangle');

    const threat = resolveTrustRing(0.2);
    expect(threat.tier).toBe('threat');
    expect(threat.colorToken).toBe('threat');
    expect(threat.shape).toBe('crossed-shield');
  });

  it('scales ring thickness monotonically with trust and clamps invalid inputs', () => {
    const low = resolveTrustRing(0.0);
    const mid = resolveTrustRing(0.5);
    const high = resolveTrustRing(1.0);

    expect(low.thickness).toBeCloseTo(trustConfig.ring.minThickness, 5);
    expect(high.thickness).toBeCloseTo(trustConfig.ring.maxThickness, 5);
    expect(mid.thickness).toBeGreaterThan(low.thickness);
    expect(high.thickness).toBeGreaterThan(mid.thickness);
    expect(low.innerRadius).toBeGreaterThan(0);
    expect(high.innerRadius).toBeLessThan(high.outerRadius);

    expect(resolveTrustTier(-2)).toBe('threat');
    expect(resolveTrustTier(Number.NaN)).toBe('threat');
    expect(resolveTrustTier(4.2)).toBe('trusted');
    expect(resolveTrustRing(-2).trust).toBe(0);
    expect(resolveTrustRing(4.2).trust).toBe(1);
  });
});

describe('coordinate & grid helpers', () => {
  it('converts cell coordinates to world coordinates centered at origin', () => {
    expect(cellToWorld(32, 32, 64, 0.5)).toEqual([0, 0.5, 0]);
    expect(cellToWorld(0, 64, 64, 0, () => 2)).toEqual([-32, 2, 32]);
  });

  it('packs Float32Array and Uint8Array grids cleanly and samples normalized values', () => {
    const floatGrid = new Float32Array([0, 0.5, 1, 1.5]);
    const packed = packGridToUint8(floatGrid, new Uint8Array(4));
    expect(Array.from(packed)).toEqual([0, 128, 255, 255]);
    expect(sampleGridNormalized(packed, 1, 0, 2)).toBeCloseTo(128 / 255, 4);
    expect(sampleGridNormalized(floatGrid, 0, 1, 2)).toBe(1);
  });
});

describe('geometries, seeded fixtures & hygiene rules', () => {
  it('builds valid BufferGeometries for every entity kind and trust glyph shape', () => {
    const kinds = ['crawler', 'dot', 'dome', 'tower', 'tank', 'pylon', 'wing', 'generic'] as const;
    for (const kind of kinds) {
      const geom = createEntityGeometry(kind);
      expect(geom.getAttribute('position').count).toBeGreaterThan(0);
      expect(geom.getAttribute('normal').count).toBeGreaterThan(0);
      geom.dispose();
    }

    const shapes = ['check-shield', 'triangle', 'crossed-shield'] as const;
    for (const shape of shapes) {
      const geom = createTrustGlyphGeometry(shape);
      expect(geom.getAttribute('position').count).toBeGreaterThan(0);
      geom.dispose();
    }
  });

  it('generates deterministic fixtures covering every kind, status, and trust tier', () => {
    const a = buildEntitiesLabFixtures(ENTITIES_LAB_SEED);
    const b = buildEntitiesLabFixtures(ENTITIES_LAB_SEED);
    expect(a.entities).toEqual(b.entities);
    expect(Array.from(a.riskGrid)).toEqual(Array.from(b.riskGrid));

    const kinds = new Set(a.entities.map((e) => e.kind));
    for (const expected of Object.keys(entitySpecs)) {
      expect(kinds.has(expected)).toBe(true);
    }
    expect(Array.from(kinds).some((k) => !isKnownEntityKind(k))).toBe(true);

    const statuses = new Set(a.entities.map((e) => e.status));
    expect(statuses).toEqual(new Set(['ok', 'degraded', 'quarantined', 'lost']));

    const tiers = new Set(a.entities.map((e) => resolveTrustTier(e.trust)));
    expect(tiers).toEqual(new Set(['trusted', 'caution', 'threat']));

    for (let i = 0; i < a.riskGrid.length; i += 1) {
      expect(a.riskHiGrid[i] ?? 0).toBeGreaterThanOrEqual(a.riskGrid[i] ?? 0);
    }
  });

  it('contains no color literals, no Math.random, and no Snapshot/store imports in Stream C files', () => {
    const files = ownedPaths.flatMap(collectSourceFiles);
    expect(files.length).toBeGreaterThan(0);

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

  it('registers entities-and-overlays in labRegistry', () => {
    expect(labEntries.some((entry) => entry.id === 'entities-and-overlays')).toBe(true);
  });
});
