import { expect, test } from '@playwright/test';

// Step E3: the "Kn and Kb" choice, typed (the default) or from the fillet radius by WRC 537 Appendix B.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('typed by default; from the fillet radius Kn and Kb are worked out, shown, used, kept and reported', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('GAMMA5_ORACLE');
  const method = calc.locator('[data-k="scfMethod"]');
  const radius = calc.locator('[data-k="filletRadius"]');
  await expect(method).toHaveValue('TYPED');
  await expect(calc.locator('[data-k="Kn"]')).toBeVisible();
  await expect(radius).toBeHidden();
  await expect(calc.locator('.wrc__gov strong')).toContainText('72.67');

  await method.selectOption('APPENDIX_B');
  await expect(radius).toBeVisible();
  await expect(calc.locator('[data-k="Kn"]')).toBeHidden();
  await expect(calc.locator('.wrc__reasons')).toContainText('fillet radius must be a positive number');

  // r = T = 20 mm: r/T = 1, Kn = 1.512, Kb = 1.290.
  await radius.fill('20');
  await expect(calc.locator('.wrc__gov strong')).toContainText('89.85');
  const chips = calc.locator('[data-slot="derived"]');
  await expect(chips).toContainText('r/T');
  await expect(chips).toContainText('1.512');
  await expect(chips).toContainText('1.290');
  await expect(calc.locator('ul.wrc__notes')).toContainText('from WRC 537 Appendix B (eqs. B.54 and B.56, Figure B-2)');
  await expect(calc.locator('ul.wrc__notes')).toContainText('brittle materials and fatigue');

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('Fillet radius between the attachment and the shell (WRC 537 Figure B-4)');
  expect(report).toContain('Stress concentration factors from WRC 537 Appendix B');

  // The choice and the radius are part of the saved attachment.
  await page.reload();
  await expect(calc.locator('[data-k="scfMethod"]')).toHaveValue('APPENDIX_B');
  await expect(calc.locator('[data-k="filletRadius"]')).toHaveValue('20');
  await expect(calc.locator('.wrc__gov strong')).toContainText('89.85');
});
