import { expect, test } from '@playwright/test';

// Step E1: spherical shells and heads, WRC 537 section 3.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('a nozzle on a sphere: section 3 loads, charts, results, notes, report, and no cylinder drawings', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('SPHERE_NOZZLE');

  await expect(calc.locator('[data-k="shellType"]')).toHaveValue('SPHERE');
  await expect(calc.locator('[data-load-label]')).toHaveText(['P', 'V2', 'V1', 'M1', 'M2', 'MT']);
  await expect(calc.locator('#wrc-help-signs')).toContainText('WRC 537 Table 1 for a sphere');
  await expect(calc.locator('[data-act="loadAxes"] option[value="GLOBAL"]')).toBeDisabled();

  await expect(calc.locator('.wrc__tier').first()).toHaveText('WRC 537 section 3, nozzle charts SP-6 and SM-6 (γ = 15, τ = 2).');
  await expect(calc.locator('.wrc__gov strong')).toContainText('47.75');
  await expect(calc.locator('.wrc__gov b')).toHaveText('Au');
  await expect(calc.locator('.wrc__derived-set[data-shell="sphere"]')).toContainText('U = r0/√(Rm·T)');
  await expect(calc.locator('ul.wrc__notes')).toContainText('WRC 537 §3.5.1: only the shell is checked.');

  // The sketch, layout, stress map, 3-D preview and FE cross-check are for cylinders.
  await expect(calc.locator('[data-role="sphere-canvas-note"]')).toBeVisible();
  await expect(calc.locator('[data-role="preview3d"]')).toBeHidden();
  await expect(calc.locator('[data-role="vessel-fe"]')).toBeHidden();

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('WRC Bulletin 537 (2013), sphere or hemispherical head, section 3.');
  expect(report).toContain('<th class="n">σ<sub>x</sub> radial</th><th class="n">σ<sub>y</sub> tangential</th>');
  expect(report).toContain('data-role="report-sphere-curves"');
  expect(report).toContain('SP-6');
  expect(report).not.toContain('class="sketch"');
});

test('an ellipsoidal head with a solid trunnion uses the rigid charts; outside a curve it is refused; back to a cylinder', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('HEAD_TRUNNION');
  await expect(calc.locator('[data-k="headInsideRadius"]')).toBeVisible();
  await expect(calc.locator('.wrc__tier').first()).toHaveText('WRC 537 section 3, rigid attachment: Figures SR-2 (P) and SR-3 (M).');
  await expect(calc.locator('.wrc__gov strong')).toContainText('151.74');
  await expect(calc.locator('ul.wrc__notes')).toContainText('Ellipsoidal head: WRC 537 §3.5.3');

  // A trunnion far too big for the head: U is past every plotted curve, so nothing is read.
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('1500');
  await expect(calc.locator('.wrc__tier--bad')).toHaveText('Not calculated');
  await expect(calc.locator('.wrc__reasons li').first()).toContainText('U');

  await calc.locator('[data-k="shellType"]').selectOption('CYLINDER');
  await expect(calc.locator('[data-load-label]').nth(1)).not.toHaveText('V2');
  await expect(calc.locator('[data-role="sphere-canvas-note"]')).toBeHidden();
  await expect(calc.locator('[data-act="loadAxes"] option[value="GLOBAL"]')).toBeEnabled();
});

test('load directions, any shell: as entered by default, the worst of every direction on choice, with the pressure', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const choice = calc.locator('[data-k="loadDirections"]');
  const governing = calc.locator('.wrc__gov strong');
  const notes = calc.locator('ul.wrc__notes');
  // A head: with pressure, P reversed is far worse than as entered.
  await calc.locator('[data-act="example"]').selectOption('HEAD_TRUNNION');
  await expect(choice).toHaveValue('AS_ENTERED');
  await calc.locator('[data-k="designPressure"]').fill('0.5');
  await expect(governing).toContainText('147.65');
  await choice.selectOption('WORST');
  await expect(governing).toContainText('180.00');
  await expect(notes).toContainText('Load directions: the worst of every direction (not a WRC 537 rule).');
  await expect(notes).toContainText('P reversed from the loads entered');
  await expect(calc.locator('[data-load="P"]')).toHaveValue('8000'); // the loads typed stay as typed
  await choice.selectOption('AS_ENTERED');
  await expect(governing).toContainText('147.65');
  // The same choice on a cylinder.
  await calc.locator('[data-act="example"]').selectOption('TRUNNION_10IN');
  await expect(choice).toBeVisible();
  await calc.locator('[data-k="designPressure"]').fill('2');
  await expect(governing).toContainText('136.17');
  await choice.selectOption('WORST');
  await expect(governing).toContainText('136.22');
  await expect(notes).toContainText('Vl reversed from the loads entered');
});

test('the maximum curves of §3.5.2 on a sphere: off by default, raised on choice, named in the notes and the report', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const group = calc.locator('[data-role="maximum-curves"]');
  const choice = calc.locator('[data-k="maximumCurves"]');
  const governing = calc.locator('.wrc__gov strong');
  await calc.locator('[data-act="example"]').selectOption('TRUNNION_10IN');
  await expect(group).toBeHidden(); // a cylinder has no such curves
  await calc.locator('[data-act="example"]').selectOption('SPHERE_NOZZLE');
  await expect(group).toBeVisible();
  await expect(choice).toHaveValue('REGULAR');
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('120');
  await expect(governing).toContainText('185.12');
  await choice.selectOption('MAXIMUM');
  await expect(governing).toContainText('188.09');
  await expect(calc.locator('ul.wrc__notes')).toContainText('Maximum curves (WRC 537 §3.5.2)');
  await expect(calc.locator('ul.wrc__notes')).toContainText('Raised here:');
  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('data-role="report-maximum-curves"');
  expect(report).toContain('data-role="report-raised"');
  await page.reload();
  await expect(choice).toHaveValue('MAXIMUM'); // kept with the case
  await choice.selectOption('REGULAR');
  await expect(governing).toContainText('185.12');
});

test('an ellipsoidal head: the radius worked out from the head (ASME VIII-2 4.3.7.1), used in one step, undone in one', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const helper = calc.locator('[data-role="head-radius"]');
  await calc.locator('[data-act="example"]').selectOption('SPHERE_NOZZLE');
  await expect(helper).toBeHidden(); // only for an ellipsoidal head
  await calc.locator('[data-act="example"]').selectOption('HEAD_TRUNNION');
  await expect(helper).toBeVisible();
  await expect(helper.locator('[data-act="useHeadRadius"]')).toBeDisabled();
  await calc.locator('[data-k="headInsideDiameter"]').fill('2400');
  await expect(helper).toContainText('k = D/(2h) = 2.000');
  await expect(helper).toContainText('L = D·(0.44·k + 0.02) = 2160.0 mm');
  await helper.locator('[data-act="useHeadRadius"]').click();
  await expect(calc.locator('[data-k="headInsideRadius"]')).toHaveValue('2160');
  await expect(helper).toContainText('L is in use as the radius.');
  await calc.locator('[data-act="undo"]').click();
  await expect(calc.locator('[data-k="headInsideRadius"]')).toHaveValue('1800');
  await calc.locator('[data-act="redo"]').click();
  await expect(calc.locator('[data-k="headInsideRadius"]')).toHaveValue('2160');
  await expect(calc.locator('ul.wrc__notes')).toContainText('ASME VIII-2 4.3.7.1\'s equivalent crown radius L');
  // Far out on the head: past the crown, warned.
  await calc.locator('[data-k="headAttachmentOffset"]').fill('950');
  await expect(helper).toContainText('past the crown');
  await expect(calc.locator('ul.wrc__notes')).toContainText('past the crown');
  // A head outside ASME's range: no L.
  await calc.locator('[data-k="headInsideDepth"]').fill('400');
  await expect(helper).toContainText('outside ASME VIII-2 4.3.7.1\'s range');
  await expect(helper.locator('[data-act="useHeadRadius"]')).toBeDisabled();
});
