import { expect, test } from '@playwright/test';

// Canvas step A5 (roadmap stage A): loads entered in the vessel's global axes (owner decision 10).

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const wrcBoxes = (calc) => calc.locator('[data-load]');
const valuesOf = (boxes) => boxes.evaluateAll((els) => els.map((e) => e.value));

test('the CAESAR II check case: global loads convert to the WRC loads CAESAR II printed, and follow the nozzle round', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:CAESAR_GLOBAL');
  await expect(calc.locator('[data-act="loadAxes"]')).toHaveValue('GLOBAL');
  const global = calc.locator('[data-role="global-loads"]');
  await expect(global).toBeVisible();
  await expect(calc.locator('[data-axes="up"]')).toHaveValue('Y');
  await expect(calc.locator('[data-axes="axis"]')).toHaveValue('+Y');
  await expect(calc.locator('[data-axes="zero"]')).toHaveValue('+X');
  await expect(global.locator('[data-role="frame"]')).toContainText('shell axis (0.000, 1.000, 0.000), N1 at 0.0° (1.000, 0.000, 0.000)');
  await expect(global).toContainText('gives exactly the WRC loads CAESAR II printed');

  // Sustained, expansion and occasional: the WRC boxes show CAESAR II's own WRC loads, and cannot be typed in.
  const printed = [['-161', '-53', '-2109', '121', '33', '-775'], ['1085', '4936', '-1636', '3933', '3031', '8657'], ['1162', '107', '-330', '-1175', '1486', '-416']];
  for (const [k, want] of printed.entries()) {
    await calc.locator(`.wrc__cases [data-case="${k}"]`).click();
    for (const [j, value] of want.entries()) await expect(wrcBoxes(calc).nth(j)).toHaveValue(value);
  }
  await expect(wrcBoxes(calc).first()).toHaveJSProperty('readOnly', true);

  // A quarter turn round (clockwise looking along +Y from +X is −Z): the global loads stay, the WRC loads follow.
  await calc.locator('.wrc__cases [data-case="0"]').click();
  await calc.locator('[data-k="attachmentAngle"]').fill('90');
  await expect(calc.locator('[data-gload="Fz"]')).toHaveValue('53');
  await expect(wrcBoxes(calc).nth(0)).toHaveValue('-53');
  await expect(wrcBoxes(calc).nth(1)).toHaveValue('161');
  await expect(global.locator('[data-role="frame"]')).toContainText('N1 at 90.0° (0.000, 0.000, -1.000)');

  // Typing a global load converts it at once.
  await calc.locator('[data-gload="Fz"]').fill('-1000');
  await expect(wrcBoxes(calc).nth(0)).toHaveValue('1000');

  // The report lists the loads as entered, the axes and the conversion.
  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('data-role="report-global"');
  expect(report).toContain('Global axes: Y up, vertical shell along +Y from the station end, 0° towards +X.');
  expect(report).toContain('N1 (0.000, 0.000, -1.000)');
});

test('a case switched to global axes keeps its loads; the axes are shared and configurable', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await expect(calc.locator('[data-role="global-loads"]')).toBeHidden();
  // N1 is at the top of a horizontal vessel along +X: the default, CAESAR II with Y up.
  const before = await valuesOf(wrcBoxes(calc));
  await calc.locator('[data-act="loadAxes"]').selectOption('GLOBAL');
  await expect(calc.locator('[data-role="global-loads"]')).toBeVisible();
  await expect(calc.locator('[data-role="frame"]')).toContainText('Y up, horizontal shell along +X from the station end, 0° towards +Y.');
  // P = F·n with n = +Y, so Fy is P; the WRC loads are unchanged.
  await expect(calc.locator('[data-gload="Fy"]')).toHaveValue(before[0]);
  await expect.poll(() => valuesOf(wrcBoxes(calc))).toEqual(before);

  // Z up: the vessel stays horizontal, and 0° is still the top.
  await calc.locator('[data-axes="up"]').selectOption('Z');
  await expect(calc.locator('[data-axes="axis"]')).toHaveValue('+X');
  await expect(calc.locator('[data-axes="zero"]')).toHaveValue('+Z');
  await expect(calc.locator('[data-axes="zero"] option')).toHaveText(['+Y', '-Y', '+Z (up)', '-Z']);
  // The typed numbers are now read with Z up: Fz (500, from Vc) is the load into the shell.
  await expect(calc.locator('[data-gload="Fz"]')).toHaveValue(before[1]);
  await expect(wrcBoxes(calc).first()).toHaveValue(before[1]);
  await calc.locator('[data-axes="up"]').selectOption('Y');
  await expect.poll(() => valuesOf(wrcBoxes(calc))).toEqual(before);

  // Back to WRC axes: the boxes can be typed in again and keep the loads.
  await calc.locator('[data-act="loadAxes"]').selectOption('WRC');
  await expect(calc.locator('[data-role="global-loads"]')).toBeHidden();
  await expect(wrcBoxes(calc).first()).toHaveJSProperty('readOnly', false);
  await expect(wrcBoxes(calc).first()).toHaveValue(before[0]);
});
