import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const PORT = Number(process.env.WORLD_SHOTS_PORT ?? 4175);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.resolve(process.cwd(), 'docs', 'shots');
const QUALITY_TIER = process.env.WORLD_SHOTS_TIER ?? 'high';

interface ShotSpec {
  name: string;
  preset: string;
  tick?: number;
}

const SHOTS: readonly ShotSpec[] = [
  { name: 'overview', preset: 'overview' },
  { name: 'mid', preset: 'mid' },
  { name: 'low-horizon', preset: 'low-horizon' },
  { name: 'far-out', preset: 'far-out' },
  { name: 'storm', preset: 'storm', tick: 120 },
  { name: 'worm', preset: 'worm', tick: 150 },
];

interface WorldLabWindowState {
  ready: boolean;
  preset: string;
  tier: string;
  tick: number;
  drawCalls: number;
  triangles: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server still booting
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for Vite dev server at ${url}`);
}

function startDevServer(): ChildProcess {
  const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(
    process.execPath,
    [viteBin, '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  child.stderr.on('data', (chunk: Buffer) => {
    const text = chunk.toString();
    if (text.trim()) {
      process.stderr.write(`[vite] ${text}`);
    }
  });
  return child;
}

function stopProcess(child: ChildProcess): void {
  if (child.killed || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid !== undefined) {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

async function run(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const server = startDevServer();
  let exitCode = 0;

  try {
    await waitForServer(BASE_URL);

    const browser = await chromium.launch({
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    });

    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const consoleErrors: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => {
        consoleErrors.push(err.message);
      });

      for (const shot of SHOTS) {
        const params = new URLSearchParams({
          lab: 'world',
          preset: shot.preset,
          tier: QUALITY_TIER,
        });
        if (shot.tick !== undefined) {
          params.set('tick', String(shot.tick));
        }

        const url = `${BASE_URL}/lab?${params.toString()}`;
        await page.goto(url, { waitUntil: 'networkidle' });

        await page.waitForFunction(
          (expectedPreset: string) => {
            const w = window as unknown as { __ARRAKIS_WORLD_LAB__?: WorldLabWindowState };
            return (
              w.__ARRAKIS_WORLD_LAB__?.ready === true &&
              w.__ARRAKIS_WORLD_LAB__.preset === expectedPreset &&
              w.__ARRAKIS_WORLD_LAB__.drawCalls > 0
            );
          },
          shot.preset,
          { timeout: 120_000 },
        );

        // Allow camera look/frame buffers to settle cleanly before capture.
        await page.waitForTimeout(600);

        const outPath = path.join(OUT_DIR, `${shot.name}.png`);
        await page.screenshot({ path: outPath });
        const stat = fs.statSync(outPath);
        if (stat.size <= 0) {
          throw new Error(`Generated screenshot is empty: ${outPath}`);
        }
        console.log(`shots:world saved ${shot.name}.png (${stat.size} bytes)`);
      }

      if (consoleErrors.length > 0) {
        console.error('shots:world console errors:', consoleErrors);
        throw new Error(`Encountered ${consoleErrors.length} console/page error(s).`);
      }

      console.log(`shots:world PASS Ã¢â‚¬â€ captured ${SHOTS.length} PNGs into ${OUT_DIR}`);
    } finally {
      await browser.close();
    }
  } catch (error) {
      if (consoleErrors.length > 0) { console.error('collected console/page errors:', consoleErrors); }
    console.error('shots:world FAIL Ã¢â‚¬â€', error instanceof Error ? error.message : String(error));
    exitCode = 1;
  } finally {
    stopProcess(server);
  }

  process.exit(exitCode);
}

void run();
