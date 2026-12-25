import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..', '..');
const srcDir = path.join(rootDir, 'src');

const ALLOWED_RELATIVE_PATHS = new Set([path.join('src', 'styles', 'tokens.css')]);
const ALLOWED_PREFIXES = [path.join('src', 'theme') + path.sep];
const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.svg']);

const HEX_COLOR_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const FUNC_COLOR_RE = /\b(?:rgba?|hsla?)\s*\(/gi;

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (SCAN_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

function isAllowed(relativePath: string): boolean {
  if (ALLOWED_RELATIVE_PATHS.has(relativePath)) return true;
  return ALLOWED_PREFIXES.some((prefix) => relativePath.startsWith(prefix));
}

describe('no color literals outside src/theme and generated files (F1)', () => {
  it('finds zero hex or functional color literals in src/', () => {
    const violations: string[] = [];

    for (const file of collectFiles(srcDir)) {
      const rel = path.relative(rootDir, file);
      if (isAllowed(rel)) continue;

      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/);

      lines.forEach((line, index) => {
        const hexMatches = line.match(HEX_COLOR_RE);
        if (hexMatches) {
          violations.push(`${rel}:${index + 1} hex literal (${hexMatches.join(', ')})`);
        }
        const funcMatches = line.match(FUNC_COLOR_RE);
        if (funcMatches) {
          violations.push(`${rel}:${index + 1} functional color (${funcMatches.join(', ')})`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
