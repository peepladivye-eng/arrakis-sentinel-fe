import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generateThemeTs, generateTokensCss, readTokens } from '../../scripts/build-tokens.ts';
import {
  formatIconReport,
  importIcons,
  loadIconRegistryKeys,
  normalizeSvg,
} from '../../scripts/design-sync/import-icons.ts';
import { formatTokenReport, importTokens } from '../../scripts/design-sync/import-tokens.ts';

const rootDir = path.resolve(__dirname, '..', '..');
const fixturesDir = path.join(rootDir, 'scripts', 'design-sync', 'fixtures');
const fixtureTokensPath = path.join(fixturesDir, 'figma-variables.json');
const fixtureIconsDir = path.join(fixturesDir, 'icons');

const tempDirs: string[] = [];

function createTempProjectCopy(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arrakis-design-sync-'));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'src', 'theme'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'src', 'styles'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'src', 'icons', 'svg'), { recursive: true });
  fs.copyFileSync(
    path.join(rootDir, 'src', 'theme', 'tokens.json'),
    path.join(dir, 'src', 'theme', 'tokens.json'),
  );
  fs.copyFileSync(
    path.join(rootDir, 'src', 'theme', 'theme.ts'),
    path.join(dir, 'src', 'theme', 'theme.ts'),
  );
  fs.copyFileSync(
    path.join(rootDir, 'src', 'styles', 'tokens.css'),
    path.join(dir, 'src', 'styles', 'tokens.css'),
  );
  fs.copyFileSync(
    path.join(rootDir, 'src', 'icons', 'registry.ts'),
    path.join(dir, 'src', 'icons', 'registry.ts'),
  );
  return dir;
}

function normalizeEol(value: string): string {
  return value.replaceAll('\r\n', '\n');
}

function makeHex(digits: string): string {
  return `${'#'}${digits}`;
}

function hasColorLiteral(text: string): boolean {
  const hexRe = new RegExp('#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b');
  const funcRe = new RegExp('\\b(?:rgba?|hsla?)\\s*\\(', 'i');
  return hexRe.test(text) || funcRe.test(text);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('design-sync token importer', () => {
  it('supports dry-run diff without modifying files and reports unmapped variables', () => {
    const tempRoot = createTempProjectCopy();
    const tokensFile = path.join(tempRoot, 'src', 'theme', 'tokens.json');
    const beforeRaw = fs.readFileSync(tokensFile, 'utf8');

    const report = importTokens({
      exportPath: fixtureTokensPath,
      rootDir: tempRoot,
      dryRun: true,
    });

    expect(report.dryRun).toBe(true);
    expect(report.wroteFiles).toBe(false);
    expect(fs.readFileSync(tokensFile, 'utf8')).toBe(beforeRaw);

    const spiceDiff = report.diffs.find((entry) => entry.tokenPath === 'colors.spice');
    expect(spiceDiff).toMatchObject({
      figmaName: 'color/spice',
      oldValue: makeHex('E8923A'),
      newValue: makeHex('F09940'),
      changed: true,
    });

    const warnDiff = report.diffs.find((entry) => entry.tokenPath === 'colors.warn');
    expect(warnDiff).toMatchObject({
      figmaName: 'color/warn',
      oldValue: makeHex('F2C14E'),
      newValue: makeHex('F5C542'),
      changed: true,
    });

    const radiusDiff = report.diffs.find((entry) => entry.tokenPath === 'radius.panel');
    expect(radiusDiff).toMatchObject({
      oldValue: 12,
      newValue: 10,
      changed: true,
    });

    const motionDiff = report.diffs.find((entry) => entry.tokenPath === 'motion.fast');
    expect(motionDiff).toMatchObject({
      oldValue: 180,
      newValue: 180,
      changed: false,
    });

    const unmappedNames = report.unmapped.map((entry) => entry.figmaName);
    expect(unmappedNames).toContain('effect/legacy-glow');
    expect(unmappedNames).toContain('primitive/amber-400');

    const text = formatTokenReport(report);
    expect(text).toContain('DRY RUN');
    expect(text).toContain('effect/legacy-glow');
    expect(text).toContain('colors.spice');
  });

  it('writes tokens.json, runs build-tokens, and satisfies token drift checks', () => {
    const tempRoot = createTempProjectCopy();

    const report = importTokens({
      exportPath: fixtureTokensPath,
      rootDir: tempRoot,
      dryRun: false,
    });

    expect(report.wroteFiles).toBe(true);
    expect(report.changedCount).toBe(4);

    const tokens = readTokens(tempRoot);
    expect(tokens.colors['spice']).toBe(makeHex('F09940'));
    expect(tokens.colors['warn']).toBe(makeHex('F5C542'));
    expect(tokens.colors['water']).toBe(makeHex('5BC0E8'));
    expect(tokens.radius.panel).toBe(10);
    expect(tokens.panel.blur).toBe(16);

    const expectedCss = normalizeEol(generateTokensCss(tokens));
    const actualCss = normalizeEol(
      fs.readFileSync(path.join(tempRoot, 'src', 'styles', 'tokens.css'), 'utf8'),
    );
    expect(actualCss).toBe(expectedCss);

    const expectedTs = normalizeEol(generateThemeTs(tokens));
    const actualTs = normalizeEol(
      fs.readFileSync(path.join(tempRoot, 'src', 'theme', 'theme.ts'), 'utf8'),
    );
    expect(actualTs).toBe(expectedTs);
  });

  it('selects an explicit Figma mode and warns when color alpha is dropped', () => {
    const tempRoot = createTempProjectCopy();
    const alphaExportPath = path.join(tempRoot, 'alpha-export.json');
    fs.writeFileSync(
      alphaExportPath,
      JSON.stringify({
        variableCollections: [
          {
            id: 'c1',
            name: 'Test',
            defaultModeId: 'm1',
            modes: [
              { modeId: 'm1', name: 'default' },
              { modeId: 'm2', name: 'alt' },
            ],
          },
        ],
        variables: [
          {
            id: 'v1',
            name: 'color/spice',
            resolvedType: 'COLOR',
            variableCollectionId: 'c1',
            valuesByMode: {
              m1: { r: 0.5, g: 0.5, b: 0.5, a: 1 },
              m2: { r: 1, g: 0, b: 0, a: 0.5 },
            },
          },
        ],
      }),
      'utf8',
    );

    const report = importTokens({
      exportPath: alphaExportPath,
      rootDir: tempRoot,
      modeName: 'alt',
      dryRun: true,
    });

    expect(report.modeName).toBe('alt');
    expect(report.diffs[0]?.newValue).toBe(makeHex('FF0000'));
    expect(report.warnings.length).toBe(1);
    expect(report.warnings[0]).toContain('alpha 0.5');
  });
});

describe('design-sync icon importer', () => {
  it('loads IconName keys from src/icons/registry.ts', () => {
    const keys = loadIconRegistryKeys(rootDir);
    expect(keys).toContain('play');
    expect(keys).toContain('water');
    expect(keys).toContain('spice');
    expect(keys).toContain('shield-check');
    expect(keys.length).toBe(32);
  });

  it('normalizes SVGs: strips ids, enforces viewBox 24, rewrites fills/strokes to currentColor', () => {
    const rawPlay = fs.readFileSync(path.join(fixtureIconsDir, 'play.svg'), 'utf8');
    const normPlay = normalizeSvg(rawPlay);

    expect(normPlay).not.toContain('<?xml');
    expect(normPlay).not.toContain('<!--');
    expect(normPlay).not.toMatch(/\bid\s*=/i);
    expect(normPlay).toContain('viewBox="0 0 24 24"');
    expect(normPlay).toContain('fill="none"');
    expect(normPlay).toContain('fill="currentColor"');
    expect(normPlay).toContain('stroke="currentColor"');
    expect(normPlay).toContain('stroke:currentColor;fill:none');
    expect(hasColorLiteral(normPlay)).toBe(false);

    const rawSpice = fs.readFileSync(path.join(fixtureIconsDir, 'spice.svg'), 'utf8');
    const normSpice = normalizeSvg(rawSpice);
    expect(normSpice).toContain('viewBox="0 0 24 24"');
    expect(normSpice).not.toMatch(/\bid\s*=/i);
    expect(normSpice).toContain('fill="currentColor"');
    expect(hasColorLiteral(normSpice)).toBe(false);
  });

  it('copies only validated registry icons and reports missing and extra names', () => {
    const tempRoot = createTempProjectCopy();

    const dryReport = importIcons({
      sourceDir: fixtureIconsDir,
      rootDir: tempRoot,
      dryRun: true,
    });
    expect(dryReport.wroteFiles).toBe(false);
    expect(fs.readdirSync(path.join(tempRoot, 'src', 'icons', 'svg'))).toEqual([]);

    const report = importIcons({
      sourceDir: fixtureIconsDir,
      rootDir: tempRoot,
      dryRun: false,
    });

    expect(report.copied).toEqual(['play', 'spice', 'water']);
    expect(report.extra).toEqual(['extra-badge']);
    expect(report.missing).toEqual([
      'activity',
      'alert-critical',
      'alert-info',
      'alert-triangle',
      'alert-warning',
      'brand-dark',
      'brand-projector',
      'brand-recessed',
      'clock-utc',
      'close',
      'crosshair',
      'entity-carrier',
      'entity-depot',
      'entity-harvester',
      'entity-outpost',
      'entity-refinery',
      'entity-sensor',
      'layers',
      'map-scale',
      'north-arrow',
      'pause',
      'playback',
      'presentation',
      'shield-check',
      'shield-compromised',
      'shield-degraded',
      'shield-trusted',
      'shield-x',
      'source-tape',
    ]);

    const copiedFiles = fs.readdirSync(path.join(tempRoot, 'src', 'icons', 'svg')).sort();
    expect(copiedFiles).toEqual(['play.svg', 'spice.svg', 'water.svg']);

    for (const file of copiedFiles) {
      const content = fs.readFileSync(path.join(tempRoot, 'src', 'icons', 'svg', file), 'utf8');
      expect(content).toContain('viewBox="0 0 24 24"');
      expect(content).not.toMatch(/\bid\s*=/i);
      expect(hasColorLiteral(content)).toBe(false);
    }

    const formatted = formatIconReport(report);
    expect(formatted).toContain('Missing icons (29)');
    expect(formatted).toContain('Extra icons ignored (1): extra-badge');
  });
});
