import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

test.describe('FE-2 smoke test', () => {
  test('loads default tape, renders scene & core panels, advances on play, and switches policy', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/', { waitUntil: 'networkidle' });

    // Scene canvas present.
    await expect(page.getByTestId('scene-canvas')).toBeVisible();
    await expect(page.locator('canvas')).toBeVisible();

    // All registered planner core panels render.
    for (const id of [
      'top-bar',
      'threat-oracle',
      'water-ledger',
      'integrity',
      'timeline',
      'event-dock',
    ]) {
      await expect(page.getByTestId(`panel-${id}`)).toBeVisible();
    }

    // Play advances ticks.
    const tickEl = page.getByTestId('mock-tick');
    const beforeTick = Number(await tickEl.textContent());
    await page.keyboard.press('Space');
    await expect
      .poll(async () => Number(await tickEl.textContent()), { timeout: 5000 })
      .toBeGreaterThan(beforeTick);
    await page.keyboard.press('Space');

    // Scrub to tick 260 first, then test policy switch preserving the tick.
    await page.getByLabel('Simulation tick scrubber').fill('260');
    await expect(tickEl).toHaveText('260');
    await expect(page.getByTestId('panel-top-bar')).toContainText('10/10');

    // Policy switch to Baseline preserves tick 260 and shows 9/10 active harvesters.
    await page.getByRole('button', { name: 'Baseline' }).click();
    await expect(page.getByTestId('panel-top-bar')).toContainText('9/10');
    await expect(tickEl).toHaveText('260');

    // Switching back to Sentinel Full keeps all 10/10 harvesters at tick 260.
    await page.getByRole('button', { name: 'Sentinel Full' }).click();
    await expect(page.getByTestId('panel-top-bar')).toContainText('10/10');

    // Role switch changes layout by data only.
    await page.keyboard.press('v');
    await expect(page.getByTestId('shell-field')).toBeVisible();
    await expect(page.getByTestId('panel-field-unit')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('shows SourceErrorBanner with field path when a broken tape is loaded', async ({ page }) => {
    const brokenPayload = gzipSync(
      Buffer.from(
        JSON.stringify({
          meta: {
            seed: 1,
            policy: 'sentinel_full',
            ticks: 1,
            tape_hash: 'deadbeef',
            contract_version: '2.0.0',
          },
          world: {},
          frames: [],
        }),
        'utf8',
      ),
    );

    await page.route(
      (url) => url.pathname === '/tapes/broken-test.json.gz',
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/gzip',
          body: brokenPayload,
        });
      },
    );

    await page.goto('/?tape=/tapes/broken-test.json.gz', { waitUntil: 'networkidle' });

    const banner = page.getByTestId('source-error-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('VERSION_MISMATCH');
    await expect(page.getByTestId('source-error-path')).toContainText('meta.contract_version');
    await expect(page.getByTestId('source-error-tape-version')).toContainText('2.0.0');
  });
});
