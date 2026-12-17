import { expect, test } from '@playwright/test';

// Decision 25, batch 3c: pasting loads into the shoe's load cases, and their allowable loads.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
});

const shoeOf = (page) => page.locator('[data-empirical-subview="SHOE"]');
const shoeCase = (page) => page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());
const REPORT = 'Case\tFx (N)\tFy (N)\tFz (N)\nL1 (SUS) W+P\t0\t-21000\t500\nL2 (EXP) L2-L1\t-7000\t-20000\t3000\nL3 (OCC) WIND\t9000\t-26000\t8500';

test('a restraint report pastes in as load cases (sizes in kN, kinds from the tags), and one undo takes it back', async ({ page }) => {
  const shoe = shoeOf(page);
  const box = shoe.locator('[data-role="shoe-paste"]');
  await box.locator('summary').click();
  await box.locator('[data-paste="text"]').fill(REPORT);
  await box.locator('[data-act="pasteReplace"]').click();
  await expect(box.locator('[data-role="shoe-paste-done"]')).toContainText('3 load cases from the table');
  const c = await shoeCase(page);
  expect(c.cases.map((x) => [x.name, x.kind, x.W, x.WL, x.WC])).toEqual([
    ['L1 (SUS) W+P', 'SUSTAINED', 21, 0, 0.5],
    ['L2 (EXP) L2-L1', 'THERMAL', 20, 7, 3],
    ['L3 (OCC) WIND', 'OCCASIONAL', 26, 9, 8.5],
  ]);
  await expect(shoe.locator('[data-case-result]')).toHaveCount(3);
  await expect(shoe.locator('[data-case="1.WL"]')).toHaveValue('7');

  await shoe.locator('[data-act="undo"]').click();
  expect((await shoeCase(page)).cases.map((x) => x.name)).toEqual(['Sustained', 'Thermal', 'Occasional']);
});

test('a bad table changes nothing and says why; add-or-update keeps the other cases', async ({ page }) => {
  const shoe = shoeOf(page);
  const box = shoe.locator('[data-role="shoe-paste"]');
  await box.locator('summary').click();
  await box.locator('[data-paste="text"]').fill('Case\tW\tWL\nA\t1\t2');
  await box.locator('[data-act="pasteMerge"]').click();
  await expect(box.locator('[data-role="shoe-paste-problems"]')).toContainText('no WC column');
  expect((await shoeCase(page)).cases).toHaveLength(3);

  await box.locator('[data-paste="unit"]').selectOption('N');
  await box.locator('[data-paste="text"]').fill('Case\tType\tW\tWL\tWC\nthermal\tEXP\t30000\t9000\t5000\nSeismic\tOCC\t25000\t12000\t12000');
  await box.locator('[data-act="pasteMerge"]').click();
  await expect(box.locator('[data-role="shoe-paste-done"]')).toContainText('1 load case updated, 1 added.');
  const c = await shoeCase(page);
  expect(c.cases.map((x) => [x.name, x.W])).toEqual([['Sustained', 20], ['thermal', 30], ['Occasional', 25], ['Seismic', 25]]);
});

test('the allowable loads are exact in the page: the worst ratio is 1 at each limit shown', async ({ page }) => {
  const shoe = shoeOf(page);
  const limits = shoe.locator('[data-role="shoe-limits"]');
  await limits.locator('summary').click();
  const rows = limits.locator('[data-limit-case]');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toHaveAttribute('data-status', 'OK');
  const check = await page.evaluate(async () => {
    const { checkLoadCase, prepareShoeCase, normalizeShoeCase } = await import('/src/app/shoe/shoe-case.js');
    const c = normalizeShoeCase(window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());
    const prepared = prepareShoeCase(c);
    const rowsEl = [...document.querySelectorAll('[data-empirical-subview="SHOE"] [data-limit-case]')];
    return rowsEl.map((row, i) => {
      const lc = c.cases[i];
      const k = Number(row.dataset.factor);
      const atFactor = checkLoadCase(prepared, { ...lc, W: lc.W * k, WL: lc.WL * k, WC: lc.WC * k }, { wrc: false }).worst.ratio;
      const wl = Number(row.querySelector('[data-limit="WL"]').dataset.value);
      const atWL = checkLoadCase(prepared, { ...lc, WL: wl }, { wrc: false }).worst.ratio;
      return [atFactor, atWL];
    });
  });
  for (const [atFactor, atWL] of check) {
    expect(atFactor).toBeCloseTo(1, 8);
    expect(atFactor).toBeLessThanOrEqual(1);
    expect(atWL).toBeCloseTo(1, 8);
  }

  // A heavier case updates the table at once while it is open.
  await shoe.locator('[data-case="2.WL"]').fill('200');
  await expect(rows.nth(2).locator('[data-limit="W"]')).toHaveAttribute('data-status', 'OTHERS_FAIL');
  const factor = Number(await rows.nth(2).getAttribute('data-factor'));
  expect(factor).toBeLessThan(1);
});
