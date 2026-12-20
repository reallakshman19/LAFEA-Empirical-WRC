/** The check of the nozzle's or trunnion's own wall (src/app/wrc/wrc-nozzle-wall.js): off until it has its own allowable. */
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('the own wall: asked for by its allowable, in the verdict, in the report, gone when blank', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const own = calc.locator('[data-role="nozzle-wall"]');
  const wall = calc.locator('[data-k="attachmentThickness"]');
  const allowable = calc.locator('[data-k="nozzleAllowable"]');
  await calc.locator('[data-act="example"]').selectOption('TRUNNION_10IN');
  await calc.locator('[data-k="allowableS"]').fill('300');
  await expect(calc.locator('[data-slot="check"]')).toContainText('Code check: PASS');
  await expect(wall).toBeHidden();
  await expect(own).toHaveCount(0);
  const governing = await calc.locator('.wrc__gov strong').textContent();

  // Its allowable brings the wall thickness box; a missing wall is said and no verdict is shown.
  await allowable.fill('150');
  if (await calc.locator('[data-k="trunnionConstruction"]').inputValue() !== 'HOLLOW') await calc.locator('[data-k="trunnionConstruction"]').selectOption('HOLLOW');
  await expect(wall).toBeVisible();
  await wall.fill('');
  await expect(calc.locator('.wrc__reasons')).toContainText('own wall needs its wall thickness');
  await expect(calc.locator('[data-slot="check"]')).toBeEmpty();

  await wall.fill('9.27');
  await expect(own.locator('[data-role="nozzle-wall-verdict"]')).toHaveText('PASS');
  await expect(own).toContainText('the extra local bending right at the joint');
  await expect(calc.locator('.wrc__gov strong')).toHaveText(governing); // the shell stress is not touched
  await expect(calc.locator('tr[data-check="WALL"]')).toContainText('S of the trunnion');
  await expect(calc.locator('[data-slot="notes"]')).toContainText('apart from the section check of the trunnion\'s own wall');

  // A wall that fails fails the whole check, while the shell's own lines pass.
  await allowable.fill('2');
  await expect(own.locator('[data-role="nozzle-wall-verdict"]')).toHaveText('FAIL');
  await expect(calc.locator('[data-slot="check"]')).toContainText('Code check: FAIL');
  await expect(calc.locator('[data-role="wrc-summary"]')).toContainText('code check FAIL');
  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('data-role="report-nozzle-wall"');

  // Saved with the attachment; a lug has no such box; blank turns it off.
  await page.reload();
  await expect(calc.locator('[data-k="nozzleAllowable"]')).toHaveValue('2');
  await expect(own.locator('[data-role="nozzle-wall-verdict"]')).toHaveText('FAIL');
  await allowable.fill('');
  await expect(own).toHaveCount(0);
  await expect(wall).toBeHidden();
  await expect(calc.locator('[data-slot="check"]')).toContainText('Code check: PASS');
  await calc.locator('[data-act="example"]').selectOption('LUG_200X100');
  await expect(allowable).toBeHidden();
});
