import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateThemeTs, generateTokensCss, readTokens } from '../../scripts/build-tokens';

const rootDir = path.resolve(__dirname, '..', '..');

function normalizeEol(value: string): string {
  return value.replaceAll('\r\n', '\n');
}

describe('token generation drift check', () => {
  it('src/styles/tokens.css matches src/theme/tokens.json', () => {
    const tokens = readTokens(rootDir);
    const expected = normalizeEol(generateTokensCss(tokens));
    const actual = normalizeEol(
      fs.readFileSync(path.join(rootDir, 'src', 'styles', 'tokens.css'), 'utf8'),
    );
    expect(actual).toBe(expected);
  });

  it('src/theme/theme.ts matches src/theme/tokens.json', () => {
    const tokens = readTokens(rootDir);
    const expected = normalizeEol(generateThemeTs(tokens));
    const actual = normalizeEol(
      fs.readFileSync(path.join(rootDir, 'src', 'theme', 'theme.ts'), 'utf8'),
    );
    expect(actual).toBe(expected);
  });
});
