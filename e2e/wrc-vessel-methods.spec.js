import { expect, test } from '@playwright/test';

// Roadmap stage B, step B2: the method for each attachment, and why.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('[data-empirical-subview="WRC"] [data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
});

test('each attachment shows its method; a lug with torsion is FE only on the table, buttons, list, drawing and report', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const method = calc.locator('.wrc__vessel td[data-col="method"]');
  await expect(method).toHaveCount(3);
  await expect(method.locator('.wrc__method')).toHaveText(['WRC 537 round', 'WRC 537 round', 'WRC 537 rectangular']);
  await expect(method.nth(0).locator('small')).toHaveText('γ 62.0 (interpolated, judgement), β 0.129');
  await expect(method.nth(2)).toHaveAttribute('title', /^Lug: WRC 537 §4\.2\.2/u);
  await expect(calc.locator('[data-move="0"]')).toHaveAttribute('data-method', 'WRC_ROUND');

  // Torsion on the lug: WRC 537 has no method for it, the shell FE model has.
  await calc.locator('.wrc__atts [data-attachment="2"]').click();
  await calc.locator('[data-load="Mt"]').fill('300');
  await expect(method.nth(2)).toHaveAttribute('data-method', 'FE_ONLY');
  await expect(method.nth(2).locator('.wrc__method')).toHaveText('FE only');
  await expect(method.nth(2).locator('small')).toHaveText('torsion Mt');
  await expect(calc.locator('.wrc__atts [data-attachment="2"]')).toHaveAttribute('data-flag', 'fe');
  await expect(calc.locator('.wrc__atts [data-attachment="2"] .wrc__attflag')).toHaveText('FE only');
  await expect(calc.locator('[data-role="vessel-checks"] li[data-level="fe"]')).toHaveText('◇ L1: WRC 537 has no result (torsion Mt); FE only.');
  await expect(calc.locator('[data-move="2"]')).toHaveAttribute('data-flag', 'fe');
  await expect(calc.locator('[data-move="2"]')).toHaveAttribute('aria-label', /FE only: no WRC 537 result\. Method: FE only\./u);

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="downloadVessel"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('<th>Type and size</th><th>Method</th>');
  expect(report).toContain('<td data-method="FE_ONLY"><span class="fe">FE only</span><br><small>torsion Mt</small></td>');

  // Torsion back to 0: WRC 537 rectangular again.
  await calc.locator('[data-load="Mt"]').fill('0');
  await expect(method.nth(2).locator('.wrc__method')).toHaveText('WRC 537 rectangular');
  await expect(calc.locator('.wrc__atts [data-attachment="2"]')).not.toHaveAttribute('data-flag', /./u);
});
