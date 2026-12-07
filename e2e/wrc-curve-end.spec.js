import { expect, test } from '@playwright/test';

// Step E5: past the end of a curve, refuse (the default) or hold the curve at its last plotted point.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('a curve past its end is refused by default, held and labelled on request, and kept', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const setting = calc.locator('[data-k="curveEnd"]');
  await expect(setting).toHaveValue('REFUSE');
  // β = 0.875 × 350 / 494 = 0.620, past 0.5.
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('700');
  const status = calc.locator('[data-slot="status"]');
  await expect(status).toContainText('Not calculated');
  await expect(status).toContainText('β = 0.875·r0/Rm = 0.620 is outside 0.05–0.5');

  await setting.selectOption('HOLD');
  await expect(status.locator('.wrc__tier')).toHaveClass(/wrc__tier--warn/);
  await expect(status.locator('.wrc__tier')).toContainText('Past the end of a WRC 537 curve: read at its last plotted point');
  await expect(calc.locator('[data-slot="notes"] li').first()).toContainText('Held at the curve end: β = 0.875·r0/Rm = 0.620 is above the plotted range 0.05–0.50, so every Table 5 curve was read at β = 0.50');

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('Past the end of a curve: held at the last plotted point (judgement)');
  expect(report).toContain('Held at the curve end (step E5, judgement):');

  await page.reload();
  await expect(calc.locator('[data-k="curveEnd"]')).toHaveValue('HOLD');
  await expect(calc.locator('[data-slot="status"] .wrc__tier')).toContainText('Past the end of a WRC 537 curve');
});

test('a sphere curve past its U range is held at its own end', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-k="shellType"]').selectOption('SPHERE');
  await calc.locator('[data-k="attachmentType"]').selectOption('TRUNNION');
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('420');
  const status = calc.locator('[data-slot="status"]');
  await expect(status).toContainText('Not calculated');
  await calc.locator('[data-k="curveEnd"]').selectOption('HOLD');
  await expect(status.locator('.wrc__tier')).toContainText('Past the end of a WRC 537 curve');
  await expect(calc.locator('[data-slot="notes"] li').first()).toContainText('is outside the plotted range of 8 curves, each read at its last plotted point: SR-2 Nx (U 0.05–2.20, read at 2.20)');
});
