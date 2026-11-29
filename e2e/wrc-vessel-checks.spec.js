import { expect, test } from '@playwright/test';

// Canvas step A4 (roadmap stage A): spacing and range checks on the vessel layout.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('[data-empirical-subview="WRC"] [data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
});

test('attachments too close or not calculated are flagged on the layout, the buttons, the table and the report', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const list = calc.locator('[data-role="vessel-checks"]');
  const atts = calc.locator('.wrc__atts [data-attachment]');
  const nearest = calc.locator('.wrc__vessel [data-col="nearest"]');

  // The worked vessel: every gap over the limit, said once, visible with the layout folded.
  await expect(list.locator('li')).toHaveText(['✓ Spacing: every pair of placed attachments has an edge gap at least 2.5·√(Rm·T) = 236 mm.']);
  await expect(nearest).toHaveText(['N2, 1630 mm', 'L1, 1141 mm', 'N2, 1141 mm']);
  await expect(calc.locator('.wrc__vessel caption')).toContainText('amber under 2.5·√(Rm·T) = 236 mm');
  await expect(atts.locator('.wrc__attflag')).toHaveCount(0);

  // N2 typed in next to L1: 2850 mm, 170°, 10 mm edge to edge.
  await atts.nth(1).click();
  await calc.locator('[data-k="attachmentStation"]').fill('2850');
  await calc.locator('[data-k="attachmentAngle"]').fill('170');
  // Stage B4 adds the overlap of their estimated stress zones after it.
  await expect(list.locator('li')).toHaveText(['! N2 and L1 are 10 mm apart edge to edge, under 2.5·√(Rm·T) = 236 mm.', /^≈ N2 and L1: their estimated stress zones overlap/u]);
  await expect(list.locator('li').first()).toHaveAttribute('data-level', 'close');
  await expect(calc.locator('[data-slot="vesselChecks"]')).toContainText('WRC 537 has no rule for attachments close together');
  await expect(atts.nth(1)).toHaveAttribute('data-flag', 'close');
  await expect(atts.nth(2)).toContainText('too close');
  await expect(atts.nth(0)).not.toHaveAttribute('data-flag', /./u);
  await expect(nearest.nth(1).locator('.wrc__warn')).toHaveText('L1, 10 mm');
  // The drawing, once opened, is coloured and says why.
  await calc.locator('.wrc__unrolled summary').click();
  await expect(calc.locator('[data-move="1"]')).toHaveAttribute('data-flag', 'close');
  await expect(calc.locator('[data-move="2"]')).toHaveAttribute('aria-label', /too close to another attachment/u);
  await expect(calc.locator('[data-move="0"]')).not.toHaveAttribute('data-flag', /./u);

  // The report for N2 says so.
  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('Spacing rule used by this app (WRC 537 has none): edge gap at least 2.5·√(Rm·T) = 236 mm. <b>N2 is 10 mm from the nearest attachment, L1: too close.</b>');

  // N1 made too large for WRC 537: not calculated, red, with the calculator's reason, listed first.
  await atts.nth(0).click();
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('900');
  await expect(list.locator('li').first()).toHaveText(/^✕ N1 is not calculated: β = 0\.875·r0\/Rm = 0\.529 is outside 0\.05–0\.5/u);
  await expect(atts.nth(0)).toHaveAttribute('data-flag', 'bad');
  await expect(atts.nth(0)).toContainText('not calculated');
  await expect(calc.locator('[data-move="0"]')).toHaveAttribute('data-flag', 'bad');

  // Put back: the warnings go.
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('219.1');
  await atts.nth(1).click();
  await calc.locator('[data-k="attachmentStation"]').fill('2400');
  await calc.locator('[data-k="attachmentAngle"]').fill('90');
  await expect(list.locator('li')).toHaveText([/^✓ Spacing/u]);
  await expect(calc.locator('[data-flag]')).toHaveCount(0);
});

test('dragging an attachment onto another updates the warning as it moves', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('.wrc__unrolled summary').click();
  await calc.locator('[data-view="unrolled"]').scrollIntoViewIfNeeded();
  const from = await calc.locator('[data-move="1"] .vunroll__hit').boundingBox();
  const to = await calc.locator('[data-move="2"] .vunroll__hit').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  // Still held: already flagged.
  await expect(calc.locator('[data-move="1"]')).toHaveAttribute('data-flag', 'close');
  await expect(calc.locator('[data-role="vessel-checks"] li').first()).toHaveText('! N2 and L1 overlap: their footprints (pads where fitted) touch or cross.');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(calc.locator('[data-flag]')).toHaveCount(0);
});
