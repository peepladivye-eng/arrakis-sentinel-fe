import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DesignTokens {
  colors: Record<string, string>;
  radius: {
    panel: number;
  };
  panel: {
    opacity: number;
    blur: number;
    borderOpacity: number;
    borderWidth: number;
    margin: number;
  };
  spacing: {
    margin: number;
  };
  motion: {
    fast: number;
    base: number;
    slow: number;
  };
  fonts: {
    display: string;
    sans: string;
    mono: string;
  };
  typography: {
    minTextPx: number;
  };
  semantic?: Record<string, string>;
  scene?: {
    sand: Record<string, string>;
    sky: Record<string, string>;
    fog: Record<string, string>;
    rim: Record<string, string>;
  };
}

function hexToRgbChannels(hex: string): string {
  const clean = hex.replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (expanded.length !== 6) {
    throw new Error(`Expected 6-digit hex color, received: ${hex}`);
  }
  const r = Number.parseInt(expanded.slice(0, 2), 16);
  const g = Number.parseInt(expanded.slice(2, 4), 16);
  const b = Number.parseInt(expanded.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const channels = hexToRgbChannels(hex).replaceAll(' ', ', ');
  return `rgba(${channels}, ${alpha})`;
}

export function generateTokensCss(tokens: DesignTokens): string {
  const lines: string[] = [
    '/* GENERATED FILE - DO NOT EDIT. Source: src/theme/tokens.json via scripts/build-tokens.ts */',
    ':root {',
  ];

  for (const [name, hex] of Object.entries(tokens.colors)) {
    lines.push(`  --${name}: ${hex};`);
    lines.push(`  --${name}-rgb: ${hexToRgbChannels(hex)};`);
  }

  const surface1 = tokens.colors['surface-1'];
  const textBone = tokens.colors['text'];
  if (!surface1 || !textBone) {
    throw new Error('tokens.json must define surface-1 and text colors.');
  }

  lines.push(`  --panel-bg: ${hexToRgba(surface1, tokens.panel.opacity)};`);
  lines.push(`  --panel-border: ${hexToRgba(textBone, tokens.panel.borderOpacity)};`);
  lines.push(`  --panel-opacity: ${tokens.panel.opacity};`);
  lines.push(`  --panel-blur: ${tokens.panel.blur}px;`);
  lines.push(`  --panel-border-width: ${tokens.panel.borderWidth}px;`);
  lines.push(`  --radius-panel: ${tokens.radius.panel}px;`);
  lines.push(`  --space-margin: ${tokens.spacing.margin}px;`);
  lines.push(`  --motion-fast: ${tokens.motion.fast}ms;`);
  lines.push(`  --motion-base: ${tokens.motion.base}ms;`);
  lines.push(`  --motion-slow: ${tokens.motion.slow}ms;`);
  lines.push(`  --font-display: ${tokens.fonts.display};`);
  lines.push(`  --font-sans: ${tokens.fonts.sans};`);
  lines.push(`  --font-mono: ${tokens.fonts.mono};`);
  lines.push(`  --text-min: ${tokens.typography.minTextPx}px;`);

  if (tokens.scene) {
    for (const [group, entries] of Object.entries(tokens.scene)) {
      for (const [name, hex] of Object.entries(entries)) {
        const kebab = name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        lines.push(`  --scene-${group}-${kebab}: ${hex};`);
        lines.push(`  --scene-${group}-${kebab}-rgb: ${hexToRgbChannels(hex)};`);
      }
    }
  }

  if (tokens.semantic) {
    for (const [name, value] of Object.entries(tokens.semantic)) {
      if (value.startsWith('#')) {
        lines.push(`  --semantic-${name}: ${value};`);
        lines.push(`  --semantic-${name}-rgb: ${hexToRgbChannels(value)};`);
      } else {
        lines.push(`  --semantic-${name}: ${value};`);
      }
    }
  }

  lines.push('}');
  lines.push('');
  return lines.join('\n');
}

export function generateThemeTs(tokens: DesignTokens): string {
  const payload = JSON.stringify(tokens, null, 2);
  return [
    '/* GENERATED FILE - DO NOT EDIT. Source: src/theme/tokens.json via scripts/build-tokens.ts */',
    `export const theme = ${payload} as const;`,
    '',
    'export type Theme = typeof theme;',
    'export type ThemeColor = keyof typeof theme.colors;',
    '',
  ].join('\n');
}

export function readTokens(rootDir: string): DesignTokens {
  const tokensPath = path.join(rootDir, 'src', 'theme', 'tokens.json');
  const raw = fs.readFileSync(tokensPath, 'utf8');
  return JSON.parse(raw) as DesignTokens;
}

export function buildTokenFiles(rootDir: string): void {
  const tokens = readTokens(rootDir);
  const cssPath = path.join(rootDir, 'src', 'styles', 'tokens.css');
  const tsPath = path.join(rootDir, 'src', 'theme', 'theme.ts');

  fs.mkdirSync(path.dirname(cssPath), { recursive: true });
  fs.mkdirSync(path.dirname(tsPath), { recursive: true });

  fs.writeFileSync(cssPath, generateTokensCss(tokens), 'utf8');
  fs.writeFileSync(tsPath, generateThemeTs(tokens), 'utf8');
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const rootDir = path.resolve(path.dirname(currentFile), '..');
  buildTokenFiles(rootDir);
  console.log('Generated src/styles/tokens.css and src/theme/theme.ts from src/theme/tokens.json');
}
