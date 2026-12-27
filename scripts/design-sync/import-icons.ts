import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { designSyncConfig } from './figma-map.config.ts';

export interface IconImportReport {
  readonly dryRun: boolean;
  readonly sourceDir: string;
  readonly targetDir: string;
  readonly registryKeys: readonly string[];
  readonly copied: readonly string[];
  readonly missing: readonly string[];
  readonly extra: readonly string[];
  readonly wroteFiles: boolean;
}

export interface ImportIconsOptions {
  readonly sourceDir: string;
  readonly rootDir: string;
  readonly registryKeys?: readonly string[];
  readonly dryRun?: boolean;
}

const PRESERVED_PAINT_VALUES = new Set(['none', 'currentcolor', 'transparent', 'inherit']);

function isPreservedPaint(value: string): boolean {
  return PRESERVED_PAINT_VALUES.has(value.trim().toLowerCase());
}

/**
 * Extracts union literal keys from `export type IconName = 'a' | 'b';` in src/icons/registry.ts.
 * Avoids importing Vite/React modules when running from Node CLI scripts.
 */
export function loadIconRegistryKeys(rootDir: string): string[] {
  const registryPath = path.join(rootDir, designSyncConfig.iconRegistryRelPath);
  if (!fs.existsSync(registryPath)) {
    throw new Error(`Icon registry not found: ${registryPath}`);
  }
  const source = fs.readFileSync(registryPath, 'utf8');
  const unionMatch = source.match(/export\s+type\s+IconName\s*=\s*([^;]+);/);
  if (!unionMatch?.[1]) {
    throw new Error(`Could not find "export type IconName = ..." in ${registryPath}`);
  }
  const keys = Array.from(unionMatch[1].matchAll(/['"]([^'"]+)['"]/g), (m) => m[1] ?? '').filter(
    (key) => key.length > 0,
  );
  if (keys.length === 0) {
    throw new Error(`No IconName keys parsed from ${registryPath}`);
  }
  return Array.from(new Set(keys)).sort((a, b) => a.localeCompare(b));
}

function normalizeStyleDeclarations(styleBody: string): string {
  const declarations = styleBody
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const normalized = declarations.map((decl) => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) return decl;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const rawVal = decl.slice(colonIdx + 1).trim();
    if ((prop === 'fill' || prop === 'stroke') && !isPreservedPaint(rawVal)) {
      return `${prop}:currentColor`;
    }
    return decl;
  });

  return normalized.join(';');
}

function normalizeRootSvgTag(openTag: string, viewBox: string): string {
  let tag = openTag;
  const selfClosing = tag.trimEnd().endsWith('/>');
  tag = selfClosing ? tag.trimEnd().slice(0, -2) : tag.trimEnd().slice(0, -1);

  if (/\bviewBox\s*=\s*["'][^"']*["']/i.test(tag)) {
    tag = tag.replace(/\bviewBox\s*=\s*["'][^"']*["']/i, `viewBox="${viewBox}"`);
  } else {
    tag = `${tag} viewBox="${viewBox}"`;
  }

  return `${tag}${selfClosing ? '/>' : '>'}`;
}

/**
 * Normalizes an SVG icon for the Arrakis Sentinel icon registry:
 * - Removes all `id="..."` attributes
 * - Normalizes non-preserved `fill` and `stroke` attributes (and inline styles) to `currentColor`
 * - Enforces the configured root `viewBox` (default `0 0 24 24`)
 */
export function normalizeSvg(
  rawSvg: string,
  viewBox: string = designSyncConfig.iconViewBox,
): string {
  let output = rawSvg.trim();

  // Strip XML declaration and DOCTYPE if present from design-tool exports.
  output = output.replace(/<\?xml[\s\S]*?\?>/gi, '');
  output = output.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  output = output.replace(/<!--[\s\S]*?-->/g, '');
  output = output.trim();

  // Remove id attributes on any element.
  output = output.replace(/\s+id\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');

  // Rewrite fill attributes to currentColor unless preserved (e.g. none, currentColor).
  output = output.replace(
    /\bfill\s*=\s*(["'])([^"']*)\1/gi,
    (_match, quote: string, value: string) =>
      isPreservedPaint(value) ? `fill=${quote}${value}${quote}` : `fill=${quote}currentColor${quote}`,
  );

  // Rewrite stroke attributes to currentColor unless preserved.
  output = output.replace(
    /\bstroke\s*=\s*(["'])([^"']*)\1/gi,
    (_match, quote: string, value: string) =>
      isPreservedPaint(value)
        ? `stroke=${quote}${value}${quote}`
        : `stroke=${quote}currentColor${quote}`,
  );

  // Rewrite inline style fill/stroke values to currentColor unless preserved.
  output = output.replace(
    /\bstyle\s*=\s*(["'])([^"']*)\1/gi,
    (_match, quote: string, styleBody: string) =>
      `style=${quote}${normalizeStyleDeclarations(styleBody)}${quote}`,
  );

  // Enforce configured viewBox on the root <svg> element.
  const svgOpenMatch = output.match(/<svg\b[^>]*>/i);
  if (!svgOpenMatch) {
    throw new Error('Input file does not contain a root <svg> element.');
  }
  const normalizedOpenTag = normalizeRootSvgTag(svgOpenMatch[0], viewBox);
  output = output.replace(svgOpenMatch[0], normalizedOpenTag);

  return `${output.trim()}\n`;
}

export function importIcons(options: ImportIconsOptions): IconImportReport {
  const dryRun = options.dryRun ?? false;
  const targetDir = path.join(options.rootDir, designSyncConfig.iconTargetDirRelPath);
  const registryKeys = options.registryKeys
    ? [...options.registryKeys].sort((a, b) => a.localeCompare(b))
    : loadIconRegistryKeys(options.rootDir);

  if (!fs.existsSync(options.sourceDir) || !fs.statSync(options.sourceDir).isDirectory()) {
    throw new Error(`Icon source folder not found: ${options.sourceDir}`);
  }

  const registrySet = new Set(registryKeys);
  const entries = fs
    .readdirSync(options.sourceDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.svg'))
    .map((entry) => ({
      fileName: entry.name,
      stem: entry.name.replace(/\.svg$/i, ''),
      fullPath: path.join(options.sourceDir, entry.name),
    }))
    .sort((a, b) => a.stem.localeCompare(b.stem));

  const seenStems = new Set<string>();
  const copied: string[] = [];
  const extra: string[] = [];

  if (!dryRun) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  for (const entry of entries) {
    seenStems.add(entry.stem);
    if (!registrySet.has(entry.stem)) {
      extra.push(entry.stem);
      continue;
    }

    const raw = fs.readFileSync(entry.fullPath, 'utf8');
    const normalized = normalizeSvg(raw, designSyncConfig.iconViewBox);
    if (!dryRun) {
      fs.writeFileSync(path.join(targetDir, `${entry.stem}.svg`), normalized, 'utf8');
    }
    copied.push(entry.stem);
  }

  const missing = registryKeys.filter((key) => !seenStems.has(key));

  return {
    dryRun,
    sourceDir: options.sourceDir,
    targetDir,
    registryKeys,
    copied,
    missing,
    extra,
    wroteFiles: !dryRun && copied.length > 0,
  };
}

export function formatIconReport(report: IconImportReport): string {
  const lines: string[] = [];
  const header = report.dryRun ? 'Icon Sync (DRY RUN)' : 'Icon Sync';
  lines.push(`${header} — target: ${designSyncConfig.iconTargetDirRelPath}`);
  lines.push(`Registry keys: ${report.registryKeys.length}`);
  lines.push(`Matched/normalized: ${report.copied.length}`);

  if (report.copied.length > 0) {
    lines.push(`  + ${report.copied.join(', ')}`);
  }

  if (report.missing.length > 0) {
    lines.push(`Missing icons (${report.missing.length}): ${report.missing.join(', ')}`);
  } else {
    lines.push('Missing icons: none.');
  }

  if (report.extra.length > 0) {
    lines.push(`Extra icons ignored (${report.extra.length}): ${report.extra.join(', ')}`);
  } else {
    lines.push('Extra icons: none.');
  }

  lines.push(
    report.dryRun
      ? 'Dry run: no files copied.'
      : `Copied ${report.copied.length} normalized SVG(s) to ${designSyncConfig.iconTargetDirRelPath}.`,
  );
  return lines.join('\n');
}

interface ParsedIconCliArgs {
  sourceDir: string;
  dryRun: boolean;
}

function parseCliArgs(argv: string[]): ParsedIconCliArgs {
  let sourceDir: string | undefined;
  let dryRun = false;

  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!sourceDir) {
      sourceDir = arg;
    } else {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
  }

  if (!sourceDir) {
    throw new Error('Usage: node scripts/design-sync/import-icons.ts <svg-folder> [--dry-run]');
  }

  return { sourceDir: path.resolve(sourceDir), dryRun };
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const rootDir = path.resolve(path.dirname(currentFile), '..', '..');
  const args = parseCliArgs(process.argv.slice(2));
  const report = importIcons({
    sourceDir: args.sourceDir,
    rootDir,
    dryRun: args.dryRun,
  });
  console.log(formatIconReport(report));
}
