import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { budgetsConfig, type BudgetsConfig } from '../src/config/budgets.config.ts';

export interface BudgetCheckItem {
  readonly label: string;
  readonly value: number;
  readonly limit: number;
  readonly unit: 'bytes' | 'calls';
  readonly ok: boolean;
}

export interface BudgetCheckResult {
  readonly name: 'initial-js-gzip' | 'tapes-gzip' | 'draw-call-budget';
  readonly ok: boolean;
  readonly summary: string;
  readonly items: readonly BudgetCheckItem[];
  readonly error?: string;
}

export interface BudgetsReport {
  readonly ok: boolean;
  readonly checks: readonly BudgetCheckResult[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${bytes} B`;
}

function normalizeLocalAssetPath(rawRef: string): string | null {
  const trimmed = rawRef.trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed) || trimmed.startsWith('//')) {
    return null;
  }
  const withoutQuery = trimmed.split(/[?#]/, 1)[0] ?? '';
  if (!withoutQuery || !/\.m?js$/i.test(withoutQuery)) {
    return null;
  }
  return withoutQuery.replace(/^\/+/, '');
}

/**
 * Extracts local initial JS asset paths referenced in a built index.html.
 * Counts module scripts and modulepreload links so eagerly loaded chunks are included.
 */
export function extractInitialJsAssets(html: string): string[] {
  const assets: string[] = [];
  const seen = new Set<string>();

  const scriptRegex = /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
  const scriptAltRegex = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*\btype=["']module["'][^>]*>/gi;
  const preloadRegex =
    /<link\b[^>]*\brel=["']modulepreload["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi;
  const preloadAltRegex =
    /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']modulepreload["'][^>]*>/gi;

  for (const regex of [scriptRegex, scriptAltRegex, preloadRegex, preloadAltRegex]) {
    for (const match of html.matchAll(regex)) {
      const normalized = normalizeLocalAssetPath(match[1] ?? '');
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        assets.push(normalized);
      }
    }
  }

  return assets;
}

function collectTapeFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTapeFiles(fullPath));
    } else if (/\.gz$/i.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

/**
 * Verifies total gzipped size of initial JS scripts referenced by dist/index.html.
 */
export function checkInitialJsBudget(
  rootDir: string,
  config: BudgetsConfig = budgetsConfig,
): BudgetCheckResult {
  const distPath = path.resolve(rootDir, config.distDir);
  const indexPath = path.join(distPath, 'index.html');
  const limit = config.initialJsGzipMaxBytes;

  if (!fs.existsSync(indexPath)) {
    return {
      name: 'initial-js-gzip',
      ok: false,
      summary: `Missing ${config.distDir}/index.html — run build before checking budgets.`,
      items: [],
      error: `File not found: ${indexPath}`,
    };
  }

  const html = fs.readFileSync(indexPath, 'utf8');
  const assets = extractInitialJsAssets(html);
  if (assets.length === 0) {
    return {
      name: 'initial-js-gzip',
      ok: false,
      summary: `No initial module JS scripts found in ${config.distDir}/index.html.`,
      items: [],
      error: 'No initial JS assets discovered.',
    };
  }

  const items: BudgetCheckItem[] = [];
  let totalGzipBytes = 0;

  for (const relAsset of assets) {
    const fullAssetPath = path.resolve(distPath, relAsset);
    if (!fs.existsSync(fullAssetPath)) {
      return {
        name: 'initial-js-gzip',
        ok: false,
        summary: `Referenced initial JS asset missing: ${relAsset}`,
        items,
        error: `File not found: ${fullAssetPath}`,
      };
    }

    const content = fs.readFileSync(fullAssetPath);
    const gzipBytes = gzipSync(content).byteLength;
    totalGzipBytes += gzipBytes;
    items.push({
      label: relAsset,
      value: gzipBytes,
      limit,
      unit: 'bytes',
      ok: gzipBytes <= limit,
    });
  }

  const ok = totalGzipBytes <= limit;
  const summary = ok
    ? `Initial JS gzip ${formatBytes(totalGzipBytes)} <= ${formatBytes(limit)} (${assets.length} file(s)).`
    : `Initial JS gzip ${formatBytes(totalGzipBytes)} exceeds ${formatBytes(limit)} limit (${assets.length} file(s)).`;

  return {
    name: 'initial-js-gzip',
    ok,
    summary,
    items,
  };
}

/**
 * Verifies no gzipped tape archive exceeds the configured size ceiling.
 */
export function checkTapesBudget(
  rootDir: string,
  config: BudgetsConfig = budgetsConfig,
): BudgetCheckResult {
  const tapesPath = path.resolve(rootDir, config.tapesDir);
  const limit = config.tapeGzipMaxBytes;

  if (!fs.existsSync(tapesPath)) {
    return {
      name: 'tapes-gzip',
      ok: false,
      summary: `Tapes directory not found: ${config.tapesDir}.`,
      items: [],
      error: `Directory not found: ${tapesPath}`,
    };
  }

  const files = collectTapeFiles(tapesPath);
  if (files.length === 0) {
    return {
      name: 'tapes-gzip',
      ok: true,
      summary: `No gzipped tapes found in ${config.tapesDir}.`,
      items: [],
    };
  }

  const items: BudgetCheckItem[] = [];
  const offending: string[] = [];

  for (const filePath of files) {
    const sizeBytes = fs.statSync(filePath).size;
    const relLabel = path.relative(rootDir, filePath).replaceAll('\\', '/');
    const ok = sizeBytes <= limit;
    items.push({
      label: relLabel,
      value: sizeBytes,
      limit,
      unit: 'bytes',
      ok,
    });
    if (!ok) {
      offending.push(`${relLabel} (${formatBytes(sizeBytes)})`);
    }
  }

  const ok = offending.length === 0;
  const summary = ok
    ? `All ${files.length} tape(s) <= ${formatBytes(limit)} gzip.`
    : `Tape budget exceeded (> ${formatBytes(limit)}): ${offending.join(', ')}.`;

  return {
    name: 'tapes-gzip',
    ok,
    summary,
    items,
  };
}

/**
 * Extracts a numeric draw-call budget from JSON or TS/JS source content.
 */
export function parseDrawCallBudgetContent(content: string, key: string): number | null {
  const trimmed = content.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const value = record[key];
        if (typeof value === 'number' && Number.isFinite(value)) {
          return value;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  const keyPattern = escapeRegex(key);
  const assignRegex = new RegExp(
    `(?:export\\s+)?(?:const|let|var)\\s+${keyPattern}(?:\\s*:\\s*[^=]+)?\\s*=\\s*([0-9_]+(?:\\.[0-9]+)?)`,
  );
  const match = content.match(assignRegex);
  if (!match || !match[1]) return null;

  const numeric = Number(match[1].replaceAll('_', ''));
  return Number.isFinite(numeric) ? numeric : null;
}

/**
 * Verifies the configured draw-call budget file declares a value <= config.drawCallMax.
 */
export function checkDrawCallBudgetFile(
  rootDir: string,
  config: BudgetsConfig = budgetsConfig,
): BudgetCheckResult {
  const filePath = path.resolve(rootDir, config.drawCallBudgetFile);
  const limit = config.drawCallMax;

  if (!fs.existsSync(filePath)) {
    return {
      name: 'draw-call-budget',
      ok: false,
      summary: `Draw-call budget file not found: ${config.drawCallBudgetFile}.`,
      items: [],
      error: `File not found: ${filePath}`,
    };
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  const value = parseDrawCallBudgetContent(raw, config.drawCallBudgetKey);
  if (value === null || value < 0) {
    return {
      name: 'draw-call-budget',
      ok: false,
      summary: `Could not parse non-negative numeric "${config.drawCallBudgetKey}" from ${config.drawCallBudgetFile}.`,
      items: [],
      error: `Missing or invalid "${config.drawCallBudgetKey}" value.`,
    };
  }

  const ok = value <= limit;
  const item: BudgetCheckItem = {
    label: `${config.drawCallBudgetFile}#${config.drawCallBudgetKey}`,
    value,
    limit,
    unit: 'calls',
    ok,
  };

  return {
    name: 'draw-call-budget',
    ok,
    summary: ok
      ? `Draw-call budget ${value} <= ${limit} (${config.drawCallBudgetFile}).`
      : `Draw-call budget ${value} exceeds ${limit} (${config.drawCallBudgetFile}).`,
    items: [item],
  };
}

/**
 * Runs all configured budget checks against rootDir using limits from budgets config.
 */
export function checkBudgets(
  rootDir: string,
  config: BudgetsConfig = budgetsConfig,
): BudgetsReport {
  const checks: readonly BudgetCheckResult[] = [
    checkInitialJsBudget(rootDir, config),
    checkTapesBudget(rootDir, config),
    checkDrawCallBudgetFile(rootDir, config),
  ];

  return {
    ok: checks.every((check) => check.ok),
    checks,
  };
}

function parseRootArg(argv: readonly string[], fallbackRoot: string): string {
  const idx = argv.indexOf('--root');
  if (idx === -1) return fallbackRoot;
  const value = argv[idx + 1];
  if (!value) {
    throw new Error('Missing path value after --root.');
  }
  return path.resolve(value);
}

function runCli(): void {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const defaultRoot = path.resolve(scriptDir, '..');
  const rootDir = parseRootArg(process.argv.slice(2), defaultRoot);

  const report = checkBudgets(rootDir, budgetsConfig);
  for (const check of report.checks) {
    const status = check.ok ? 'PASS' : 'FAIL';
    console.log(`[budgets] ${status} ${check.name}: ${check.summary}`);
  }

  if (!report.ok) {
    process.exitCode = 1;
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  runCli();
}
