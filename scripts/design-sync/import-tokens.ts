import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTokenFiles, type DesignTokens } from '../build-tokens.ts';
import { designSyncConfig, figmaTokenMap } from './figma-map.config.ts';

export interface FigmaRgbaColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a?: number;
}

export interface FigmaVariableAlias {
  readonly type: 'VARIABLE_ALIAS';
  readonly id: string;
}

export type FigmaRawValue = FigmaRgbaColor | FigmaVariableAlias | string | number | boolean;

export interface FigmaMode {
  readonly modeId: string;
  readonly name: string;
}

export interface FigmaCollection {
  readonly id: string;
  readonly name: string;
  readonly defaultModeId: string;
  readonly modes: readonly FigmaMode[];
}

export interface FigmaVariable {
  readonly id: string;
  readonly name: string;
  readonly resolvedType: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
  readonly variableCollectionId?: string;
  readonly valuesByMode: Readonly<Record<string, FigmaRawValue>>;
}

export interface FigmaVariablesExport {
  readonly variableCollections?:
    | Readonly<Record<string, FigmaCollection>>
    | readonly FigmaCollection[];
  readonly variables?: Readonly<Record<string, FigmaVariable>> | readonly FigmaVariable[];
  readonly meta?: {
    readonly variableCollections?:
      | Readonly<Record<string, FigmaCollection>>
      | readonly FigmaCollection[];
    readonly variables?: Readonly<Record<string, FigmaVariable>> | readonly FigmaVariable[];
  };
}

export interface TokenDiffEntry {
  readonly figmaName: string;
  readonly tokenPath: string;
  readonly oldValue: string | number;
  readonly newValue: string | number;
  readonly changed: boolean;
}

export interface UnmappedVariableEntry {
  readonly figmaName: string;
  readonly resolvedType: string;
  readonly rawValue: string;
}

export interface TokenImportReport {
  readonly dryRun: boolean;
  readonly exportPath: string;
  readonly tokensPath: string;
  readonly modeName: string | null;
  readonly diffs: readonly TokenDiffEntry[];
  readonly changedCount: number;
  readonly unmapped: readonly UnmappedVariableEntry[];
  readonly warnings: readonly string[];
  readonly wroteFiles: boolean;
}

export interface ImportTokensOptions {
  readonly exportPath: string;
  readonly rootDir: string;
  readonly map?: Readonly<Record<string, string>>;
  readonly modeName?: string;
  readonly dryRun?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isVariableAlias(value: unknown): value is FigmaVariableAlias {
  return isRecord(value) && value['type'] === 'VARIABLE_ALIAS' && typeof value['id'] === 'string';
}

function isRgbaColor(value: unknown): value is FigmaRgbaColor {
  return (
    isRecord(value) &&
    typeof value['r'] === 'number' &&
    typeof value['g'] === 'number' &&
    typeof value['b'] === 'number'
  );
}

function isHexDigit(code: number): boolean {
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 70) || // A-F
    (code >= 97 && code <= 102) // a-f
  );
}

function normalizeHexString(input: string): string | null {
  const trimmed = input.trim();
  const body = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (body.length !== designSyncConfig.hexDigitsShort && body.length !== designSyncConfig.hexDigitsFull) {
    return null;
  }
  for (let i = 0; i < body.length; i += 1) {
    if (!isHexDigit(body.charCodeAt(i))) {
      return null;
    }
  }
  const expanded =
    body.length === designSyncConfig.hexDigitsShort
      ? body
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : body;
  return `#${expanded.toUpperCase()}`;
}

function channelToHex(channel: number): string {
  const clamped = Math.max(0, Math.min(1, channel));
  return Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

function rgbaToHex(color: FigmaRgbaColor): { hex: string; hasAlpha: boolean } {
  const channels = [color.r, color.g, color.b];
  for (const ch of channels) {
    if (!Number.isFinite(ch) || ch < 0 || ch > 1) {
      throw new Error(`Invalid Figma RGBA channel value: ${ch}. Expected finite float in [0, 1].`);
    }
  }
  if (color.a !== undefined && (!Number.isFinite(color.a) || color.a < 0 || color.a > 1)) {
    throw new Error(`Invalid Figma RGBA alpha value: ${color.a}. Expected finite float in [0, 1].`);
  }
  const hex = `#${channelToHex(color.r)}${channelToHex(color.g)}${channelToHex(color.b)}`;
  const hasAlpha = color.a !== undefined && color.a < 1;
  return { hex, hasAlpha };
}

function extractCollections(data: FigmaVariablesExport): Map<string, FigmaCollection> {
  const source = data.meta?.variableCollections ?? data.variableCollections;
  const map = new Map<string, FigmaCollection>();
  if (!source) return map;
  const list = Array.isArray(source) ? source : Object.values(source);
  for (const collection of list) {
    if (collection && typeof collection.id === 'string') {
      map.set(collection.id, collection);
    }
  }
  return map;
}

function extractVariables(data: FigmaVariablesExport): FigmaVariable[] {
  const source = data.meta?.variables ?? data.variables;
  if (!source) {
    throw new Error('Figma Variables export must contain a "variables" array or object (or under "meta.variables").');
  }
  return Array.isArray(source) ? [...source] : Object.values(source);
}

function pickModeId(
  variable: FigmaVariable,
  collections: Map<string, FigmaCollection>,
  requestedModeName?: string,
): { modeId: string; modeName: string | null } {
  const modeIds = Object.keys(variable.valuesByMode);
  if (modeIds.length === 0) {
    throw new Error(`Figma variable "${variable.name}" has no mode values.`);
  }
  const collection = variable.variableCollectionId
    ? collections.get(variable.variableCollectionId)
    : undefined;

  if (requestedModeName && collection) {
    const matched = collection.modes.find(
      (mode) => mode.name.toLowerCase() === requestedModeName.toLowerCase(),
    );
    if (matched && matched.modeId in variable.valuesByMode) {
      return { modeId: matched.modeId, modeName: matched.name };
    }
  }

  if (collection && collection.defaultModeId in variable.valuesByMode) {
    const defaultMode = collection.modes.find((mode) => mode.modeId === collection.defaultModeId);
    return { modeId: collection.defaultModeId, modeName: defaultMode?.name ?? collection.defaultModeId };
  }

  const firstModeId = modeIds[0];
  if (!firstModeId) {
    throw new Error(`Figma variable "${variable.name}" has no mode values.`);
  }
  const firstMode = collection?.modes.find((mode) => mode.modeId === firstModeId);
  return { modeId: firstModeId, modeName: firstMode?.name ?? firstModeId };
}

function resolveVariableValue(
  variable: FigmaVariable,
  variablesById: Map<string, FigmaVariable>,
  collections: Map<string, FigmaCollection>,
  requestedModeName: string | undefined,
  seenIds: Set<string>,
): { raw: FigmaRawValue; modeName: string | null } {
  if (seenIds.has(variable.id)) {
    throw new Error(`Circular VARIABLE_ALIAS detected involving "${variable.name}" (${variable.id}).`);
  }
  seenIds.add(variable.id);

  const { modeId, modeName } = pickModeId(variable, collections, requestedModeName);
  const raw = variable.valuesByMode[modeId];
  if (raw === undefined) {
    throw new Error(`Figma variable "${variable.name}" has undefined value for mode "${modeId}".`);
  }

  if (isVariableAlias(raw)) {
    const target = variablesById.get(raw.id);
    if (!target) {
      throw new Error(
        `Figma variable "${variable.name}" aliases unknown variable id "${raw.id}".`,
      );
    }
    return resolveVariableValue(target, variablesById, collections, requestedModeName, seenIds);
  }

  return { raw, modeName };
}

function formatRawValue(raw: FigmaRawValue): string {
  if (isRgbaColor(raw)) {
    const alphaPart = raw.a !== undefined && raw.a < 1 ? ` (a=${raw.a})` : '';
    return `${rgbaToHex(raw).hex}${alphaPart}`;
  }
  if (isVariableAlias(raw)) {
    return `alias:${raw.id}`;
  }
  return String(raw);
}

function getNestedValue(obj: Record<string, unknown>, dotPath: string): unknown {
  const parts = dotPath.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (!isRecord(current) || !(part in current)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function setNestedValue(obj: Record<string, unknown>, dotPath: string, value: string | number): void {
  const parts = dotPath.split('.');
  let current: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (!part) {
      throw new Error(`Invalid empty segment in token path "${dotPath}".`);
    }
    const next = current[part];
    if (!isRecord(next)) {
      throw new Error(`Token path "${dotPath}" does not exist in src/theme/tokens.json (at "${part}").`);
    }
    current = next;
  }
  const leaf = parts[parts.length - 1];
  if (!leaf) {
    throw new Error(`Invalid empty leaf segment in token path "${dotPath}".`);
  }
  current[leaf] = value;
}

function convertValueForTokenPath(
  figmaName: string,
  tokenPath: string,
  raw: FigmaRawValue,
  existing: string | number,
  warnings: string[],
): string | number {
  if (typeof existing === 'number') {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      throw new Error(
        `Figma variable "${figmaName}" maps to numeric token "${tokenPath}", but got ${typeof raw}.`,
      );
    }
    return raw;
  }

  if (tokenPath.startsWith('colors.')) {
    if (isRgbaColor(raw)) {
      const { hex, hasAlpha } = rgbaToHex(raw);
      if (hasAlpha) {
        warnings.push(
          `Variable "${figmaName}" has alpha ${raw.a}; emitted opaque hex ${hex} because tokens.json color entries are 6-digit hex.`,
        );
      }
      return hex;
    }
    if (typeof raw === 'string') {
      const normalized = normalizeHexString(raw);
      if (!normalized) {
        throw new Error(
          `Figma variable "${figmaName}" maps to color token "${tokenPath}", but "${raw}" is not a valid 3- or 6-digit hex color.`,
        );
      }
      return normalized;
    }
    throw new Error(
      `Figma variable "${figmaName}" maps to color token "${tokenPath}", expected COLOR or hex string.`,
    );
  }

  if (typeof raw !== 'string') {
    throw new Error(
      `Figma variable "${figmaName}" maps to string token "${tokenPath}", but got ${typeof raw}.`,
    );
  }
  return raw;
}

export function importTokens(options: ImportTokensOptions): TokenImportReport {
  const tokenMap = options.map ?? figmaTokenMap;
  const dryRun = options.dryRun ?? false;
  const tokensPath = path.join(options.rootDir, designSyncConfig.tokensJsonRelPath);

  if (!fs.existsSync(options.exportPath)) {
    throw new Error(`Figma Variables export not found: ${options.exportPath}`);
  }
  if (!fs.existsSync(tokensPath)) {
    throw new Error(`tokens.json not found: ${tokensPath}`);
  }

  const figmaData = JSON.parse(fs.readFileSync(options.exportPath, 'utf8')) as FigmaVariablesExport;
  const existingTokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8')) as DesignTokens;
  const nextTokens = structuredClone(existingTokens) as unknown as Record<string, unknown>;

  const collections = extractCollections(figmaData);
  const variables = extractVariables(figmaData);
  const variablesById = new Map<string, FigmaVariable>();
  for (const variable of variables) {
    variablesById.set(variable.id, variable);
  }

  const diffs: TokenDiffEntry[] = [];
  const unmapped: UnmappedVariableEntry[] = [];
  const warnings: string[] = [];
  let resolvedModeName: string | null = null;

  const sortedVariables = [...variables].sort((a, b) => a.name.localeCompare(b.name));

  for (const variable of sortedVariables) {
    const tokenPath = tokenMap[variable.name];
    const { raw, modeName } = resolveVariableValue(
      variable,
      variablesById,
      collections,
      options.modeName,
      new Set<string>(),
    );
    if (resolvedModeName === null && modeName !== null) {
      resolvedModeName = modeName;
    }

    if (!tokenPath) {
      unmapped.push({
        figmaName: variable.name,
        resolvedType: variable.resolvedType,
        rawValue: formatRawValue(raw),
      });
      continue;
    }

    const existing = getNestedValue(nextTokens, tokenPath);
    if (typeof existing !== 'string' && typeof existing !== 'number') {
      throw new Error(
        `Mapped target "${tokenPath}" for Figma variable "${variable.name}" does not exist as a string or number in tokens.json.`,
      );
    }

    const newValue = convertValueForTokenPath(variable.name, tokenPath, raw, existing, warnings);
    const changed = existing !== newValue;
    diffs.push({
      figmaName: variable.name,
      tokenPath,
      oldValue: existing,
      newValue,
      changed,
    });

    if (changed) {
      setNestedValue(nextTokens, tokenPath, newValue);
    }
  }

  let wroteFiles = false;
  if (!dryRun) {
    fs.writeFileSync(tokensPath, `${JSON.stringify(nextTokens, null, 2)}\n`, 'utf8');
    buildTokenFiles(options.rootDir);
    wroteFiles = true;
  }

  return {
    dryRun,
    exportPath: options.exportPath,
    tokensPath,
    modeName: resolvedModeName,
    diffs,
    changedCount: diffs.filter((entry) => entry.changed).length,
    unmapped,
    warnings,
    wroteFiles,
  };
}

export function formatTokenReport(report: TokenImportReport): string {
  const lines: string[] = [];
  const header = report.dryRun ? 'Token Sync (DRY RUN)' : 'Token Sync';
  lines.push(`${header} — mode: ${report.modeName ?? 'default'}`);
  lines.push(`Mapped: ${report.diffs.length} (${report.changedCount} changed)`);

  const changed = report.diffs.filter((d) => d.changed);
  if (changed.length > 0) {
    lines.push('Diff (old -> new):');
    for (const entry of changed) {
      lines.push(`  ~ ${entry.tokenPath} (${entry.figmaName}): ${entry.oldValue} -> ${entry.newValue}`);
    }
  } else {
    lines.push('Diff: no token value changes.');
  }

  if (report.unmapped.length > 0) {
    lines.push(`Unmapped variables (${report.unmapped.length}):`);
    for (const item of report.unmapped) {
      lines.push(`  ! ${item.figmaName} [${item.resolvedType}] = ${item.rawValue}`);
    }
  } else {
    lines.push('Unmapped variables: none.');
  }

  if (report.warnings.length > 0) {
    lines.push(`Warnings (${report.warnings.length}):`);
    for (const warning of report.warnings) {
      lines.push(`  ? ${warning}`);
    }
  }

  lines.push(
    report.wroteFiles
      ? 'Updated src/theme/tokens.json and ran scripts/build-tokens.ts.'
      : 'Dry run: no files written.',
  );
  return lines.join('\n');
}

interface ParsedTokenCliArgs {
  exportPath: string;
  dryRun: boolean;
  modeName?: string;
}

function parseCliArgs(argv: string[]): ParsedTokenCliArgs {
  let exportPath: string | undefined;
  let dryRun = false;
  let modeName: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg) continue;
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--mode') {
      const next = argv[i + 1];
      if (!next) {
        throw new Error('Missing value after --mode.');
      }
      modeName = next;
      i += 1;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!exportPath) {
      exportPath = arg;
    } else {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
  }

  if (!exportPath) {
    throw new Error(
      'Usage: node scripts/design-sync/import-tokens.ts <figma-variables.json> [--dry-run] [--mode <name>]',
    );
  }

  return { exportPath: path.resolve(exportPath), dryRun, modeName };
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const rootDir = path.resolve(path.dirname(currentFile), '..', '..');
  const args = parseCliArgs(process.argv.slice(2));
  const report = importTokens({
    exportPath: args.exportPath,
    rootDir,
    dryRun: args.dryRun,
    modeName: args.modeName,
  });
  console.log(formatTokenReport(report));
}
