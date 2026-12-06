import { expect, test } from '@playwright/test';

// Step E2: the "Pressure stress" choice, thin shell (the default) or thick wall (Lamé) at each surface.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('thin shell by default; Lamé moves the pressure stress to each surface, is kept, and is in the report', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('GAMMA5_ORACLE');
  const method = calc.locator('[data-k="pressureStressMethod"]');
  await expect(method).toHaveValue('THIN');
  await expect(calc.locator('.wrc__gov strong')).toContainText('72.67');

  // γ = 5 is a thick shell (Rm/T = 5), where the two choices differ.
  await calc.locator('[data-k="designPressure"]').fill('10');
  await expect(calc.locator('.wrc__gov strong')).toContainText('111.34');
  await expect(calc.locator('.wrc__gov b')).toHaveText('Du');
  await expect(calc.locator('ul.wrc__notes')).toContainText('adds thin-shell membrane stress p·Rm/T');

  await method.selectOption('LAME');
  await expect(calc.locator('.wrc__gov strong')).toContainText('103.70');
  await expect(calc.locator('.wrc__gov b')).toHaveText('Cl');
  await expect(calc.locator('ul.wrc__notes')).toContainText('adds the thick-wall (Lamé) stress at each surface');
  await expect(calc.locator('ul.wrc__notes')).toContainText('is not added to the stress intensity');

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('Pressure stress: Thick wall (Lamé), at each surface.');
  expect(report).toContain('Thick-wall (Lamé) pressure stress added, hoop at the outside / inside points');

  // The choice is part of the saved vessel.
  await page.reload();
  await expect(calc.locator('[data-k="pressureStressMethod"]')).toHaveValue('LAME');
  await expect(calc.locator('.wrc__gov strong')).toContainText('103.70');
});
