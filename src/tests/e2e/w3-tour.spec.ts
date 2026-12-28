import { expect, test } from '@playwright/test';

test.describe('W3-mount guided tour', () => {
  test('starts tour, changes caption at least 4 times, keeps canvas present, and logs no console errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    // Wait for initial scene and top bar to load.
    await expect(page.getByTestId('scene-canvas')).toBeVisible();
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByTestId('panel-top-bar')).toBeVisible();

    // Start the guided tour using the configured keymap binding (T).
    await page.keyboard.press('t');

    const tourBar = page.getByTestId('panel-tour-bar');
    await expect(tourBar).toBeVisible();

    const captionEl = tourBar.locator('p');
    const seenCaptions = new Set<string>();
    const initialCaption = (await captionEl.textContent())?.trim() ?? '';
    expect(initialCaption.length).toBeGreaterThan(0);
    seenCaptions.add(initialCaption);

    const nextButton = tourBar.getByRole('button', { name: 'Next tour step' });
    let captionChanges = 0;

    // Step forward through the tour and verify caption changes >= 4 times.
    for (let step = 0; step < 6; step += 1) {
      const prev = (await captionEl.textContent())?.trim() ?? '';
      await nextButton.click();
      await expect
        .poll(async () => (await captionEl.textContent())?.trim() ?? '', { timeout: 5000 })
        .not.toBe(prev);
      const nextCaption = (await captionEl.textContent())?.trim() ?? '';
      seenCaptions.add(nextCaption);
      captionChanges += 1;
      await expect(page.locator('canvas')).toBeVisible();
    }

    expect(captionChanges).toBeGreaterThanOrEqual(4);
    expect(seenCaptions.size).toBeGreaterThanOrEqual(5);

    // Verify draw calls remain <= 150 with scripted FX mounted during the tour.
    const drawCalls = await page.evaluate(() => {
      const w = window as unknown as { __ARRAKIS_RENDER_STATS__?: { drawCalls: number } };
      return w.__ARRAKIS_RENDER_STATS__?.drawCalls ?? 0;
    });
    if (drawCalls > 0) {
      expect(drawCalls).toBeLessThanOrEqual(150);
    }

    // Stop tour with T and ensure TourBar closes cleanly while canvas remains present.
    await page.keyboard.press('t');
    await expect(tourBar).toBeHidden();
    await expect(page.locator('canvas')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
