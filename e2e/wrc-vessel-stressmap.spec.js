import { expect, test } from '@playwright/test';

// Roadmap stage B, step B3: the estimated stress map on the unrolled shell (owner decision 11).

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('[data-empirical-subview="WRC"] [data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
});

test('the stress map is drawn under the attachments, labelled as an estimate, follows them, and can be hidden', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('.wrc__unrolled summary').click();
  const map = calc.locator('[data-role="stress-map"]');
  await expect(map.locator('rect').first()).toBeAttached();
  await expect(calc.locator('[data-role="stress-map-legend"]')).toContainText('Estimated stress intensity (MPa)');
  await expect(calc.locator('[data-role="stress-map-legend"] .vmap__key')).toHaveCount(8);
  await expect(calc.locator('[data-role="stress-map-legend"]')).toContainText('130–150');
  await expect(calc.locator('[data-role="stress-map-caption"]')).toContainText("Stress map: this app's estimate, not WRC 537");

  // Moving N2 redraws the map with it.
  const before = await map.innerHTML();
  await calc.locator('.wrc__atts [data-attachment="1"]').click();
  await calc.locator('[data-k="attachmentAngle"]').fill('170');
  await expect.poll(() => map.innerHTML()).not.toBe(before);

  // US units: the legend follows.
  await calc.locator('[data-k="units"]').selectOption('US');
  await expect(calc.locator('[data-role="stress-map-legend"]')).toContainText('Estimated stress intensity (psi)');

  // Hidden on request; the layout is as before.
  await calc.locator('[data-act="mapToggle"]').uncheck();
  await expect(map).toHaveCount(0);
  await expect(calc.locator('[data-role="stress-map-legend"]')).toHaveCount(0);
  await expect(calc.locator('[data-move="0"]')).toBeVisible();
  await calc.locator('[data-act="mapToggle"]').check();
  await expect(map).toHaveCount(1);

  // The vessel report carries it, with the same warning.
  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="downloadVessel"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('data-role="stress-map"');
  expect(report).toContain("The stress map in the layout is this app's estimate between the eight WRC 537 points");
});
