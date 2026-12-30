import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REF_ROOT = 'C:/Users/Lenovo/Desktop/Divye/NSUT/arrakis-worktrees/_backend-ref';

interface CopySpec {
  readonly source: string;
  readonly target: string;
}

const policies = ['baseline', 'sentinel_no_trust', 'sentinel_full'] as const;

const copies: CopySpec[] = policies.flatMap((policy) => [
  {
    source: path.join(REF_ROOT, 'world-service', 'artifacts', 'tapes', `${policy}.json.gz`),
    target: `world-${policy}.json.gz`,
  },
  {
    source: path.join(REF_ROOT, 'integrity-service', 'artifacts', 'tapes', `${policy}.json.gz`),
    target: `integrity-${policy}.json.gz`,
  },
]);

const currentFile = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(currentFile), '..', '..');
const outDir = path.join(rootDir, 'public', 'tapes');
fs.mkdirSync(outDir, { recursive: true });

for (const copy of copies) {
  if (!fs.existsSync(copy.source)) {
    throw new Error(`Backend tape not found: ${copy.source}`);
  }
  const targetPath = path.join(outDir, copy.target);
  fs.copyFileSync(copy.source, targetPath);
  const kb = (fs.statSync(targetPath).size / 1024).toFixed(1);
  console.log(`Vendored ${copy.target} (${kb} KB)`);
}
