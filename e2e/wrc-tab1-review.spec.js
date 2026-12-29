import { expect, test } from '@playwright/test';

// The tab 1 usability review (docs/WRC-TAB1-REVIEW.md): its cases 1A and 1B entered through the page, and what was fixed.

const TABLE = [
  'Attachment\tCase\tType\tP\tVL\tVC\tML\tMC\tMT',
  'N1\tSustained\tSUS\t-12\t6\t4\t8\t6\t4',
  'N1\tOperating\tOPE\t-18\t9\t7\t14\t10\t6',
  'N1\tOccasional\tOCC\t-20\t12\t10\t16\t13\t7',
].join('\n');

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const calcOf = (page) => page.locator('[data-empirical-subview="WRC"]');
/** Case 1A as the review entered it, its loads pasted beside the load cases. */
async function enter1A(page) {
  const calc = calcOf(page);
  const k = (key) => calc.locator(`[data-k="${key}"]`);
  for (const [key, value] of Object.entries({ shellOutsideDiameter: '1219', shellThickness: '16', corrosionAllowance: '3' })) await k(key).fill(value);
  await k('attachmentNps').selectOption('8');
  await k('attachmentSchedule').selectOption('B36.10M:8.18');
  for (const [key, value] of Object.entries({ weldLeg: '8', padOutsideDiameter: '380', padThickness: '10', cylinderLength: '6000', attachmentStation: '2000', designPressure: '1.5', designTemperature: '150', allowableS: '138' })) await k(key).fill(value);
  await k('attachmentGrade').selectOption('A106 Gr.B');
  await k('forceUnit').selectOption('kN');
  await k('momentUnit').selectOption('kN·m');
  const paste = calc.locator('[data-role="loads-paste"]');
  await paste.locator('summary').click();
  await expect(paste.locator('[data-paste="text"]')).toBeFocused();
  await paste.locator('[data-paste="text"]').fill(TABLE);
  await paste.locator('[data-act="pasteApply"]').click();
  return { calc, k, paste };
}
const envelope = (calc) => calc.locator('.wrc__envelope tbody tr').evaluateAll((rows) => rows.map((r) => [...r.cells].map((c) => c.textContent.trim().replace(/\s+/gu, ' '))));

test('case 1A: the paste sits with the load cases and the untouched Case 1 goes; × 1.2 is case 1B, one undo', async ({ page }) => {
  const { calc, k, paste } = await enter1A(page);
  await expect(calc.locator('fieldset', { has: page.locator('[data-slot="caseTabs"]') }).locator('[data-role="loads-paste"]')).toHaveCount(1);
  await expect(paste.locator('[data-role="paste-done"]')).toContainText('The starting Case 1 of N1, never changed, is replaced.');
  await expect(calc.locator('.wrc__cases button[data-case]')).toHaveText(['Sustained', 'Operating', 'Occasional']);
  // The review's own stresses; the ratios with the ASME limits at the pad's edge (docs/STRESS-CATEGORIES.md, section 6).
  expect(await envelope(calc)).toEqual([
    ['Sustained', 'Sustained', '183.38', 'Du pad edge', expect.any(String), '0.62 pass'],
    ['Operating', 'Operating / expansion', '255.46', 'Du pad edge', expect.any(String), '0.62 pass'],
    ['Occasional', 'Occasional', '304.77', 'Du pad edge', expect.any(String), '1.07 FAIL'],
  ]);
  // The occasional factor is 1 unless typed (section 9 there); with 1.2 typed the case passes as it did.
  await expect(k('occasionalFactor')).toHaveValue('1');
  await k('occasionalFactor').fill('1.2');
  expect((await envelope(calc)).map((r) => r.at(-1))).toEqual(['0.62 pass', '0.62 pass', '0.89 pass']);
  await k('occasionalFactor').fill('1');
  const limits = calc.locator('[data-role="pad-edge-limits"]'); const total = calc.locator('.wrc__check tr[data-location="PAD_EDGE"]').last();
  await calc.locator('.wrc__cases button[data-case="0"]').click();
  await expect(total).toContainText('PL + Pb + Q, total (sustained, pad edge: ASME secondary limit)');
  await expect(total).toContainText('414.0 (SPS = 3 S)');
  await expect(limits).toContainText('not yet compared with the printed table');
  await expect(limits).toContainText('A pass close to these limits is not proof');
  await calc.locator('.wrc__cases button[data-case="1"]').click();
  await expect(limits).toHaveCount(0); // an operating case is held to SPS as before
  await calc.locator('.wrc__cases button[data-case="0"]').click();

  // Case 1B: another nozzle, moved, no pad, and every load up by 20 % with one number.
  await k('attachmentStation').fill('2500');
  await k('attachmentNps').selectOption('10');
  await k('attachmentSchedule').selectOption('B36.10M:9.27');
  await k('padOutsideDiameter').fill('');
  await k('padThickness').fill('');
  const factor = calc.locator('[data-scale="factor"]');
  const note = calc.locator('[data-role="scale-note"]');
  await calc.locator('[data-act="scaleApply"]').click();
  await expect(note).toHaveText('Enter the number to multiply by, for example 1.2 for 20 % more.');
  await factor.fill('1.2');
  await factor.press('Enter');
  await expect(note).toHaveText('Loads multiplied by 1.2: 3 load cases of N1. Undo takes it back.');
  await expect(factor).toHaveValue('');
  expect((await envelope(calc)).map((r) => [r[2], r.at(-1)])).toEqual([['283.73', '1.37 FAIL'], ['419.78', '1.01 FAIL'], ['513.42', '2.48 FAIL']]);
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-14.4');
  await calc.locator('[data-act="undo"]').click();
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-12');
  await calc.locator('.wrc__cases button[data-case="2"]').click();
  await expect(calc.locator('[data-load="Ml"]')).toHaveValue('16');
  await expect(k('attachmentNps')).toHaveValue('10');
  // One case only.
  await calc.locator('[data-scale="scope"]').selectOption('CASE');
  await factor.fill('0.5');
  await calc.locator('[data-act="scaleApply"]').click();
  await expect(calc.locator('[data-load="Ml"]')).toHaveValue('8');
  await calc.locator('.wrc__cases button[data-case="0"]').click();
  await expect(calc.locator('[data-load="Ml"]')).toHaveValue('8');
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-12');
});

test('the nozzle wall says it is not corroded and what the shell\'s allowance would do; one press takes it off', async ({ page }) => {
  const { calc, k } = await enter1A(page);
  await calc.locator('.wrc__cases button[data-case="1"]').click();
  const caution = calc.locator('[data-role="nozzle-wall-uncorroded"]');
  await expect(caution).toContainText('The nozzle\'s wall is checked at its full 8.18 mm: no corrosion allowance is entered for it, while the shell\'s is 3.00 mm. With that taken off it too, its ratio would be 0.93 (passes), not 0.60.');
  await expect(calc.locator('[data-source="attachmentCorrosion"]')).toHaveText('Blank: nothing is taken off this wall; the shell\'s is 3 mm');
  await caution.getByRole('button', { name: 'Take 3.00 mm off this wall too' }).click();
  await expect(caution).toHaveCount(0);
  await expect(k('attachmentCorrosion')).toHaveValue('3');
  await expect(calc.locator('[data-source="attachmentCorrosion"]')).toHaveText('Source: The same as the shell\'s allowance');
  await expect(calc.locator('tr[data-check="WALL"]')).toContainText('128.21');
  await expect(calc.locator('tr[data-check="WALL"]')).toContainText('0.93 pass');
  await expect(calc.locator('[data-role="nozzle-wall"] caption')).toContainText('Wall 5.18 mm (8.18 mm less 3.00 mm corrosion)');
  expect((await envelope(calc)).map((r) => r[2]), 'the shell stresses stay').toEqual(['183.38', '255.46', '304.77']);
  // Kept with the case; 0 is an answer too.
  await page.reload();
  await expect(k('attachmentCorrosion')).toHaveValue('3');
  await k('attachmentCorrosion').fill('0');
  await expect(calc.locator('tr[data-check="WALL"]')).toContainText('0.60 pass');
  await expect(caution).toHaveCount(0);
  await k('attachmentCorrosion').fill('8.18');
  await expect(calc.locator('.wrc__reasons')).toContainText('less than its wall thickness');
});

test('a new attachment has the size but asks for its loads; a duplicate says it takes them', async ({ page }) => {
  const { calc } = await enter1A(page);
  await calc.locator('[data-act="addAttachment"]').click();
  const cases = calc.locator('.wrc__cases button[data-case]');
  await expect(cases).toHaveText(['Case 1']);
  for (const key of ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']) await expect(calc.locator(`[data-load="${key}"]`)).toHaveValue('');
  await expect(calc.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: load case Case 1: P, Vc, Vl, Mc, Ml, Mt.');
  await expect(calc.locator('.wrc__gov')).toHaveCount(0);
  // Two loads typed, the rest set to 0 with one press.
  const zero = calc.locator('[data-act="zeroBlanks"]');
  await calc.locator('[data-load="P"]').fill('5');
  await calc.locator('[data-load="Ml"]').fill('2');
  await zero.click();
  await expect(zero).toBeHidden();
  await expect(calc.locator('[data-load="Mt"]')).toHaveValue('0');
  await expect(calc.locator('[data-load="Ml"]')).toHaveValue('2');
  await expect(calc.locator('.wrc__gov strong')).toBeVisible();

  await calc.locator('.wrc__atts [data-attachment="0"]').click();
  await calc.getByRole('button', { name: 'Duplicate N1 with its loads' }).click();
  await expect(calc.locator('[data-k="attachmentName"]')).toHaveValue('N3');
  await expect(cases).toHaveText(['Sustained', 'Operating', 'Occasional']);
  await expect(calc.locator('[data-load="P"]')).toHaveValue('-12');
});

test('the FE table keeps the name of the case it was solved for, and its stress categories fit their box', async ({ page }) => {
  test.setTimeout(480_000);
  const calc = calcOf(page);
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await calc.locator('.wrc__atts [data-attachment="1"]').click();
  await calc.locator('[data-act="runFe"]').click();
  await expect(calc.locator('[data-role="fe-solving"]')).toContainText('Solving N2, case "Operating"');
  const caption = calc.locator('.wrc__fetable caption');
  await expect(caption).toContainText('all six loads of case "Operating" of N2', { timeout: 200_000 });
  await expect(calc.locator('[data-role="fe-stale"]')).toHaveCount(0);
  // The place of each stress category was cut at the right edge ("by", "D,"), on a laptop too.
  await calc.locator('[data-k="allowableS"]').fill('138');
  await calc.locator('[data-casetype]').selectOption('SUSTAINED');
  const places = calc.locator('[data-role="category-table"]');
  await expect(places.locator('tbody tr')).toHaveCount(3);
  await expect(places).toContainText('by formula');
  await expect(calc.locator('[data-role="convergence"] [data-convergence-plot]')).toHaveCount(13, { timeout: 240_000 });
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await places.evaluate((table) => table.parentElement.scrollWidth - table.parentElement.clientWidth), `cut off at ${width} px`).toBeLessThanOrEqual(0);
  }
  await expect(calc.locator('[data-role="fe-stale"]')).toHaveCount(0);
  // Another attachment: the table still says whose it is.
  await calc.locator('.wrc__atts [data-attachment="0"]').click();
  await expect(caption).toContainText('case "Operating" of N2');
  await expect(calc.locator('[data-role="fe-stale"]')).toHaveText('An earlier run, for N2, case "Operating", on the inputs it had then. The selected case is N1, case "Operating": run it again to compare that one.');
  // Another case of the same attachment, then back: the note goes with the match.
  await calc.locator('.wrc__atts [data-attachment="1"]').click();
  await expect(calc.locator('[data-role="fe-stale"]')).toHaveCount(0);
  await calc.locator('[data-act="addCase"]').click();
  await calc.locator('[data-load="P"]').fill('-9000');
  await expect(caption).toContainText('case "Operating" of N2');
  await expect(calc.locator('[data-role="fe-stale"]')).toContainText('The selected case is N2, case "Case 2"');
  // The same case with another load: its inputs changed, not the selection.
  await calc.locator('.wrc__cases button[data-case="0"]').click();
  await expect(calc.locator('[data-role="fe-stale"]')).toHaveCount(0);
  await calc.locator('[data-load="P"]').fill('-9000');
  await expect(calc.locator('[data-role="fe-stale"]')).toHaveText('Inputs have changed since this run of N2, case "Operating". Run it again to compare the case as it is now.');
});
