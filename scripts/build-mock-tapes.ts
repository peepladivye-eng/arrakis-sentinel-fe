import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { POLICY_NAMES, type PolicyName } from '../src/api/types.ts';
import { buildMockTape } from '../src/mock/seeded/buildMockTape.ts';

function parseSeedArg(argv: string[]): number {
  const seedFlagIndex = argv.indexOf('--seed');
  if (seedFlagIndex === -1) return 2027;
  const raw = argv[seedFlagIndex + 1];
  if (!raw) {
    throw new Error('Missing integer value after --seed.');
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`Invalid --seed value "${raw}": expected an integer.`);
  }
  return parsed;
}

export function writeMockTapes(
  rootDir: string,
  seed = 2027,
  policies: readonly PolicyName[] = POLICY_NAMES,
): Array<{ policy: PolicyName; path: string; bytes: number; tapeHash: string }> {
  const outDir = path.join(rootDir, 'public', 'tapes');
  fs.mkdirSync(outDir, { recursive: true });

  const results: Array<{ policy: PolicyName; path: string; bytes: number; tapeHash: string }> = [];

  for (const policy of policies) {
    const tape = buildMockTape(policy, seed);
    const json = JSON.stringify(tape);
    const gz = gzipSync(Buffer.from(json, 'utf8'));
    const outPath = path.join(outDir, `mock-${policy}.json.gz`);
    fs.writeFileSync(outPath, gz);
    results.push({
      policy,
      path: outPath,
      bytes: gz.byteLength,
      tapeHash: tape.meta.tape_hash,
    });
  }

  return results;
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const rootDir = path.resolve(path.dirname(currentFile), '..');
  const seed = parseSeedArg(process.argv.slice(2));
  const written = writeMockTapes(rootDir, seed);
  for (const entry of written) {
    const rel = path.relative(rootDir, entry.path).replaceAll('\\', '/');
    const kb = (entry.bytes / 1024).toFixed(1);
    console.log(`Wrote ${rel} (${kb} KB) hash=${entry.tapeHash.slice(0, 16)}...`);
  }
}
