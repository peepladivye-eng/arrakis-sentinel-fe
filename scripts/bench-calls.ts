import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const DRAW_CALL_BUDGET = 150;
const PORT = Number(process.env.BENCH_PORT ?? 4174);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TARGET_PATH = process.env.BENCH_PATH ?? '/';
const TARGET_URL = `${BASE_URL}${TARGET_PATH}`;

interface BenchRenderStats {
  fps: number;
  frameMs: number;
  medianFrameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  framesSampled: number;
  sampleTarget: number;
  tier: string;
  manual: boolean;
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

      await page.goto(TARGET_URL, { waitUntil: 'networkidle' });

      // Ensure the Terrain lab entry is selected when running against /lab.
      if (TARGET_PATH === '/lab') {
        const terrainButton = page.getByRole('button', { name: 'Terrain & Scene Shell' });
        if ((await terrainButton.count()) > 0) {
          await terrainButton.click();
        }
      }

      // Wait until the tape has loaded (on /) and R3F QualityMonitor has sampled frames.
      if (TARGET_PATH === '/') {
        await page.waitForSelector('[data-testid="panel-top-bar"]', { timeout: 90_000 });
        await page.waitForSelector('[data-testid="panel-integrity"]', { timeout: 120_000 });
        await page.waitForTimeout(800);
      }

      await page.waitForFunction(
        () => {
          const w = window as unknown as { __ARRAKIS_RENDER_STATS__?: BenchRenderStats };
          return (
            w.__ARRAKIS_RENDER_STATS__ !== undefined &&
            w.__ARRAKIS_RENDER_STATS__.drawCalls > 0 &&
            w.__ARRAKIS_RENDER_STATS__.framesSampled >= 5
          );
        },
        undefined,
        { timeout: 30_000 },
      );

      const stats = await page.evaluate(() => {
        const w = window as unknown as { __ARRAKIS_RENDER_STATS__?: BenchRenderStats };
        return w.__ARRAKIS_RENDER_STATS__ ?? null;
      });

      const screenshotPath = process.env.BENCH_SCREENSHOT;
      if (screenshotPath) {
        fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
        await page.screenshot({ path: screenshotPath });
        console.log(`bench:calls screenshot saved to ${screenshotPath}`);
      }

      if (!stats) {
        throw new Error('renderer.info stats were not exposed on window.__ARRAKIS_RENDER_STATS__');
      }

      console.log('bench:calls renderer.info stats:', JSON.stringify(stats, null, 2));

      if (consoleErrors.length > 0) {
        console.error('bench:calls console errors:', consoleErrors);
        throw new Error(`Encountered ${consoleErrors.length} console/page error(s) on ${TARGET_PATH}`);
      }

      if (stats.drawCalls <= 0 || stats.drawCalls > DRAW_CALL_BUDGET) {
        throw new Error(
          `Draw call budget exceeded: ${stats.drawCalls} (expected 1..${DRAW_CALL_BUDGET})`,
        );
      }

      console.log(
        `bench:calls PASS â€” ${stats.drawCalls} draw calls <= ${DRAW_CALL_BUDGET} budget (${stats.triangles} triangles, tier=${stats.tier})`,
      );
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error('bench:calls FAIL â€”', error instanceof Error ? error.message : String(error));
    exitCode = 1;
  } finally {
    stopProcess(server);
  }

  process.exit(exitCode);
}

void run();

