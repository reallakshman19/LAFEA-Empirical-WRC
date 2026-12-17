import { expect, test } from '@playwright/test';

// Step L1 (decision 24): paste a table of loads for every attachment and load case at once.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('[data-empirical-subview="WRC"] [data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
});

const WRC_TABLE = [
  'Attachment\tCase\tType\tP\tVc\tVl\tMc\tMl\tMt',
  'N1\tOperating\tOPE\t-2500\t600\t-900\t1800\t-2700\t1200',
  'N2\tWind\tOCC\t1200\t300\t-400\t900\t700\t-300',
  'L1\tCase 1\tSUS\t-1500\t400\t0\t600\t-800\t0',
].join('\n');

test('a pasted table fills every attachment at once, gives the result typing would, and one undo takes it back', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const paste = calc.locator('[data-role="loads-paste"]');
  const text = paste.locator('[data-paste="text"]');
  const apply = paste.locator('[data-act="pasteApply"]');
  const gov = calc.locator('.wrc__gov strong');
  const atts = calc.locator('.wrc__atts [data-attachment]');
  await paste.locator('summary').click();
  await expect(paste.locator('[data-paste="forceUnit"]')).toHaveValue('N');
  await expect(paste.locator('[data-paste="momentUnit"]')).toHaveValue('N·m');
  await expect(apply).toBeDisabled();

  await text.fill(WRC_TABLE);
  await expect(paste.locator('[data-role="paste-summary"]')).toHaveText('Ready: 3 load cases (2 updated, 1 added) on N1, N2, L1.');
  await expect(paste.locator('[data-role="paste-preview"] tbody tr')).toHaveCount(3);
  await apply.click();
  await expect(paste.locator('[data-role="paste-done"]')).toContainText('Pasted 3 load cases (2 updated, 1 added) on N1, N2, L1.');
  await expect(text).toHaveValue('');
  await expect(apply).toBeDisabled();

  // N1 (selected): its case replaced, with its type.
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-2500');
  await expect(calc.locator('[data-load="Mt"]')).toHaveValue('1200');
  await expect(calc.locator('[data-casetype]')).toHaveValue('OPERATING');
  const pasted = await gov.textContent();
  // N2: a case added; L1: its case replaced.
  await atts.nth(1).click();
  await expect(calc.locator('.wrc__cases button[data-case]')).toHaveText(['Operating', 'Wind']);
  await calc.locator('.wrc__cases button[data-case="1"]').click();
  await expect(calc.locator('[data-load="P"]')).toHaveValue('1200');
  await expect(calc.locator('[data-casetype]')).toHaveValue('OCCASIONAL');
  await atts.nth(2).click();
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-1500');
  await expect(calc.locator('[data-casetype]')).toHaveValue('SUSTAINED');

  // One undo takes the whole paste back.
  await calc.locator('[data-act="undo"]').click();
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-5000');
  await atts.nth(1).click();
  await expect(calc.locator('.wrc__cases button[data-case]')).toHaveText(['Operating']);
  await atts.nth(0).click();
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-2000');

  // Typing N1's pasted loads by hand gives the same governing stress.
  for (const [key, value] of Object.entries({ P: '-2500', Vc: '600', Vl: '-900', Mc: '1800', Ml: '-2700', Mt: '1200' })) {
    await calc.locator(`[data-load="${key}"]`).fill(value);
  }
  await calc.locator('[data-casetype]').selectOption('OPERATING');
  await expect(gov).toHaveText(pasted);
});

test('a table with a problem is refused, names its line, and changes nothing', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const paste = calc.locator('[data-role="loads-paste"]');
  const before = await calc.locator('.wrc__vessel tbody').textContent();
  await paste.locator('summary').click();
  await paste.locator('[data-paste="text"]').fill(`${WRC_TABLE}\nN9\tOperating\t\t0\t0\t0\t0\t0\t0`);
  await expect(paste.locator('[data-role="paste-problems"] li')).toHaveText(['Line 5: there is no attachment named "N9". The attachments are N1, N2, L1.']);
  await expect(paste.locator('[data-act="pasteApply"]')).toBeDisabled();
  await expect(calc.locator('.wrc__vessel tbody')).toHaveText(before);
  // Clear empties the box and the preview.
  await paste.locator('[data-act="pasteClear"]').click();
  await expect(paste.locator('[data-paste="text"]')).toHaveValue('');
  await expect(paste.locator('[data-slot="pastePreview"]')).toBeEmpty();
});

test('global loads with units in the header, and the type from a CAESAR II tag', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const paste = calc.locator('[data-role="loads-paste"]');
  await paste.locator('summary').click();
  await paste.locator('[data-paste="text"]').fill([
    'Node\tLoad case\tFx (kN)\tFy (kN)\tFz (kN)\tMx (kN.m)\tMy (kN.m)\tMz (kN.m)',
    'N1\tL3 (SUS) W+P1\t1\t-2\t0.5\t3\t-1\t2',
  ].join('\n'));
  await expect(paste.locator('[data-role="paste-preview"] tbody td').nth(4)).toHaveText('Sustained (from the name)');
  await paste.locator('[data-act="pasteApply"]').click();
  await calc.locator('.wrc__cases button[data-case="1"]').click();
  await expect(calc.locator('[data-act="loadAxes"]')).toHaveValue('GLOBAL');
  await expect(calc.locator('[data-gload="Fx"]')).toHaveValue('1000');
  await expect(calc.locator('[data-gload="Mx"]')).toHaveValue('3000');
  // N1 sits at 0°, the top of a horizontal shell along X: P is the global Fy.
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-2000');
  await expect(calc.locator('[data-casetype]')).toHaveValue('SUSTAINED');
});
