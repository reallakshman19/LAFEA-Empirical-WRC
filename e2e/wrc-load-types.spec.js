import { expect, test } from '@playwright/test';

// Step E4: the load type of a load case sets the limits of its code check.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('a load type sets the code-check limits per case, is kept, and is in the report', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('GAMMA5_ORACLE');
  await calc.locator('[data-k="designPressure"]').fill('5');
  await calc.locator('[data-k="allowableS"]').fill('40');
  const type = calc.locator('[data-casetype]');
  await expect(type).toHaveValue('');
  await expect(calc.locator('[data-k="occasionalFactor"]')).toHaveValue('1');
  const check = calc.locator('[data-slot="check"]');
  await expect(check.locator('h3')).toContainText('PASS');
  await expect(check).toContainText('SPS = 3 S');

  // Sustained: the total is checked against 1.5S as primary, and fails.
  await type.selectOption('SUSTAINED');
  await expect(check.locator('h3')).toContainText('FAIL');
  await expect(check.locator('[data-role="load-type"]')).toHaveText('Sustained case');
  await expect(check).toContainText('PL + Pb, total (sustained: load bending is primary)');

  // Occasional: the same limits × k.
  await type.selectOption('OCCASIONAL');
  await expect(check).toContainText('1 × 1.5 S');
  await expect(check).toContainText('k = 1.00');
  const note = check.locator('[data-role="occasional-factor"]');
  await expect(note).toHaveCount(0);
  // 1.2 typed: as before, and the check says what it does and whose rule it is.
  await calc.locator('[data-k="occasionalFactor"]').fill('1.2');
  await expect(check).toContainText('1.2 × 1.5 S');
  await expect(check).toContainText('k = 1.20');
  await expect(note).toContainText('raises the limits on S and 1.5S of this occasional case by 20 %');

  // A second case, operating: one row, PL + Pb + Q against SPS; the envelope shows the types.
  await calc.locator('[data-act="addCase"]').click();
  await expect(type).toHaveValue('OCCASIONAL');
  await type.selectOption('OPERATING');
  await expect(check.locator('tbody tr')).toHaveCount(1);
  await expect(check).toContainText('PL + Pb + Q, total (operating: secondary range)');
  const envelope = calc.locator('.wrc__envelope');
  await expect(envelope).toContainText('Occasional');
  await expect(envelope).toContainText('Operating / expansion');

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('Load type: Occasional');
  expect(report).toContain('Load type: Operating / expansion');

  await page.reload();
  await expect(calc.locator('[data-casetype]')).toHaveValue('OPERATING');
  await calc.locator('.wrc__cases button[data-case="0"]').click();
  await expect(calc.locator('[data-casetype]')).toHaveValue('OCCASIONAL');
});

test('the shear on its own: off by default, its own row and limit on choice, in the note, the report and the file', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const check = calc.locator('[data-slot="check"]');
  await calc.locator('[data-act="example"]').selectOption('TRUNNION_10IN');
  await calc.locator('[data-k="allowableS"]').fill('100');
  await calc.locator('[data-load="Vc"]').fill('200000');
  await calc.locator('[data-load="Vl"]').fill('200000');
  await expect(calc.locator('[data-k="shearCheck"]')).toHaveValue('OFF');
  await expect(calc.locator('[data-k="shearFactor"]')).toBeHidden();
  await expect(check.locator('tbody tr')).toHaveCount(3);
  await expect(check.locator('h3')).toContainText('PASS');

  await calc.locator('[data-k="shearCheck"]').selectOption('ON');
  await expect(calc.locator('[data-k="shearFactor"]')).toHaveValue('0.6');
  await expect(check.locator('tbody tr')).toHaveCount(4);
  await expect(check).toContainText('τ, shear alone (highest around the attachment)');
  await expect(check).toContainText('0.6 S');
  await expect(check.locator('h3')).toContainText('PASS');
  await expect(calc.locator('ul.wrc__notes')).toContainText('the two shear forces peak together between the eight points');
  await calc.locator('[data-k="shearFactor"]').fill('0.5');
  await expect(check.locator('h3')).toContainText('FAIL');

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('data-role="report-shear-check"');
  await page.reload();
  await expect(calc.locator('[data-k="shearCheck"]')).toHaveValue('ON');
  await expect(calc.locator('[data-k="shearFactor"]')).toHaveValue('0.5');
});
