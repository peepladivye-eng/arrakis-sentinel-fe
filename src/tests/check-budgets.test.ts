import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkBudgets,
  checkDrawCallBudgetFile,
  checkInitialJsBudget,
  checkTapesBudget,
  extractInitialJsAssets,
  parseDrawCallBudgetContent,
} from '../../scripts/check-budgets';
import { budgetsConfig, type BudgetsConfig } from '../config/budgets.config';

const tempDirs: string[] = [];

function makeTempRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arrakis-budgets-'));
  tempDirs.push(dir);
  return dir;
}

function writeFile(root: string, relPath: string, content: string | Buffer): void {
  const full = path.join(root, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('check-budgets script', () => {
  it('extracts deduplicated local module scripts and modulepreload links from HTML', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <script type="module" crossorigin src="/assets/index-abc.js"></script>
          <script src="/assets/dup.js?v=1" type="module"></script>
          <link rel="modulepreload" href="/assets/vendor-123.js" />
          <link href="/assets/dup.js" rel="modulepreload" />
          <script type="module" src="https://example.com/ignored.js"></script>
          <link rel="stylesheet" href="/assets/style.css" />
        </head>
      </html>
    `;

    expect(extractInitialJsAssets(html)).toEqual([
      'assets/index-abc.js',
      'assets/dup.js',
      'assets/vendor-123.js',
    ]);
  });

  it('passes when all three budgets meet configured fixture limits', () => {
    const root = makeTempRoot();
    const cfg: BudgetsConfig = {
      initialJsGzipMaxBytes: 500,
      tapeGzipMaxBytes: 400,
      drawCallMax: 150,
      distDir: 'dist',
      tapesDir: 'public/tapes',
      drawCallBudgetFile: 'src/config/quality.config.ts',
      drawCallBudgetKey: 'drawCallBudget',
    };

    writeFile(
      root,
      'dist/index.html',
      '<script type="module" src="/assets/main.js"></script>',
    );
    writeFile(root, 'dist/assets/main.js', 'console.log("hello arrakis");');
    writeFile(root, 'public/tapes/demo.json.gz', gzipSync(Buffer.from('{"frames":[]}')));
    writeFile(root, 'src/config/quality.config.ts', 'export const drawCallBudget = 150;\n');

    const report = checkBudgets(root, cfg);
    expect(report.ok).toBe(true);
    expect(report.checks.every((c) => c.ok)).toBe(true);
  });

  it('fails initial JS gzip budget when over configured limit', () => {
    const root = makeTempRoot();
    const cfg: BudgetsConfig = {
      ...budgetsConfig,
      initialJsGzipMaxBytes: 50,
    };

    writeFile(
      root,
      'dist/index.html',
      '<script type="module" src="/assets/big.js"></script>',
    );
    // High-entropy deterministic payload so gzip stays well above 50 bytes.
    const bytes = Buffer.alloc(1024);
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = (i * 73 + i * i * 17) & 0xff;
    }
    writeFile(root, 'dist/assets/big.js', bytes);

    const result = checkInitialJsBudget(root, cfg);
    expect(result.ok).toBe(false);
    expect(result.summary).toMatch(/exceeds/);
  });

  it('fails initial JS budget when dist/index.html or referenced asset is missing', () => {
    const root = makeTempRoot();
    expect(checkInitialJsBudget(root, budgetsConfig).ok).toBe(false);

    writeFile(root, 'dist/index.html', '<script type="module" src="/assets/missing.js"></script>');
    expect(checkInitialJsBudget(root, budgetsConfig).ok).toBe(false);
  });

  it('fails tape budget when any gzipped tape exceeds configured limit', () => {
    const root = makeTempRoot();
    const cfg: BudgetsConfig = {
      ...budgetsConfig,
      tapeGzipMaxBytes: 100,
    };

    writeFile(root, 'public/tapes/small.json.gz', Buffer.alloc(50, 1));
    writeFile(root, 'public/tapes/too-big.json.gz', Buffer.alloc(120, 2));

    const result = checkTapesBudget(root, cfg);
    expect(result.ok).toBe(false);
    expect(result.summary).toContain('public/tapes/too-big.json.gz');
  });

  it('parses TS and JSON draw-call budget files and enforces config limit', () => {
    expect(parseDrawCallBudgetContent('export const drawCallBudget = 120;', 'drawCallBudget')).toBe(
      120,
    );
    expect(parseDrawCallBudgetContent('{"drawCallBudget": 149}', 'drawCallBudget')).toBe(149);
    expect(parseDrawCallBudgetContent('export const other = 10;', 'drawCallBudget')).toBeNull();

    const root = makeTempRoot();
    writeFile(root, 'budget.json', JSON.stringify({ drawCallBudget: 151 }));
    const failRes = checkDrawCallBudgetFile(root, {
      ...budgetsConfig,
      drawCallBudgetFile: 'budget.json',
      drawCallMax: 150,
    });
    expect(failRes.ok).toBe(false);
    expect(failRes.summary).toContain('151');

    // Raising the config limit proves the checker reads limits from config, not literals
    const passRes = checkDrawCallBudgetFile(root, {
      ...budgetsConfig,
      drawCallBudgetFile: 'budget.json',
      drawCallMax: 160,
    });
    expect(passRes.ok).toBe(true);
  });

  it('passes real repository tapes and draw-call budget file against budgetsConfig', () => {
    const repoRoot = path.resolve(__dirname, '..', '..');
    expect(checkTapesBudget(repoRoot, budgetsConfig).ok).toBe(true);
    expect(checkDrawCallBudgetFile(repoRoot, budgetsConfig).ok).toBe(true);
  });
});
