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

test('the attachment side of the fillet: shown with Appendix B factors, with the wall asked for, refused when thin', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const side = calc.locator('[data-role="attachment-side"]');
  const wall = calc.locator('[data-k="attachmentThickness"]');
  await calc.locator('[data-act="example"]').selectOption('HEAD_TRUNNION');
  await expect(side).toHaveCount(0);
  await calc.locator('[data-k="scfMethod"]').selectOption('APPENDIX_B');
  await calc.locator('[data-k="filletRadius"]').fill('10');
  await expect(side).toContainText('3.045 / 2.594');
  await expect(side.locator('[data-role="attachment-side-peak"]')).toHaveText('24.93');

  // On a cylinder the wall is asked for only now.
  await calc.locator('[data-act="example"]').selectOption('TRUNNION_10IN');
  await expect(wall).toBeHidden();
  await calc.locator('[data-k="scfMethod"]').selectOption('APPENDIX_B');
  await calc.locator('[data-k="filletRadius"]').fill('10');
  await expect(wall).toBeVisible();
  await expect(side).toContainText('Enter the trunnion\'s wall thickness');
  const governing = await calc.locator('.wrc__gov strong').textContent();
  await wall.fill('15');
  await expect(side.locator('[data-role="attachment-side-peak"]')).toHaveText('33.92');
  await expect(calc.locator('.wrc__gov strong')).toHaveText(governing); // the shell stress is not touched
  await expect(calc.locator('[data-slot="notes"]')).toContainText('not in the trunnion or its weld, apart from the peak in it at the weld fillet');
  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('data-role="report-attachment-side"');
  await wall.fill('9.27');
  await expect(side).toContainText('No stress is given');
  await expect(side.locator('[data-role="attachment-side-peak"]')).toHaveCount(0);
});
