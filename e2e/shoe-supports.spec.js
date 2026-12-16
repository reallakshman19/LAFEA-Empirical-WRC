import { expect, test } from '@playwright/test';

// Decision 25, batch 6a: many supports at once in the pipe-shoe calculator.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
});

const shoeOf = (page) => page.locator('[data-empirical-subview="SHOE"]');
const shoeCase = (page) => page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());
const REPORT = [
  'Node\tCase\tFx\tFy\tFz',
  '100\tL1 (SUS)\t0\t-21000\t500',
  '\tL2 (EXP)\t-7000\t-20000\t3000',
  '110\tL1 (SUS)\t0\t-18000\t0',
  '\tL3 (OCC)\t30000\t-25000\t21000',
  '120\tL1 (SUS)\t0\t-9000\t0',
].join('\n');

async function pasteSupports(page) {
  const box = shoeOf(page).locator('[data-role="shoe-supports"]');
  await box.locator('summary').click();
  await expect(box.locator('[data-role="shoe-supports-none"]')).toBeVisible();
  await box.locator('[data-spaste="unit"]').selectOption('N');
  await box.locator('[data-spaste="text"]').fill(REPORT);
  await box.locator('[data-act="supportsPaste"]').click();
  return box;
}

test('a restraint report gives every support its verdict, the same as checking it alone, and survives a reload', async ({ page }) => {
  const box = await pasteSupports(page);
  await expect(box.locator('[data-role="shoe-supports-done"]')).toContainText('3 supports, 5 load cases read');
  const summary = box.locator('[data-role="shoe-supports-summary"]');
  await expect(summary).toHaveAttribute('data-passing', '2');
  await expect(summary).toHaveAttribute('data-failing', '1');
  await expect(summary).toContainText('Worst: "110"');
  const rows = box.locator('[data-support]');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toHaveAttribute('data-pass', 'false');

  // The same as the calculator on that support's loads alone.
  const same = await page.evaluate(async () => {
    const { runShoeCase } = await import('/src/app/shoe/shoe-case.js');
    const c = window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase();
    return [...document.querySelectorAll('[data-empirical-subview="SHOE"] [data-support]')].map((row) => {
      const single = runShoeCase({ ...c, cases: c.supports[Number(row.dataset.support)].cases });
      return [Number(row.dataset.ratio), single.worst.ratio, row.dataset.pass, String(single.pass)];
    });
  });
  for (const [shown, alone, pass, alonePass] of same) { expect(shown).toBe(alone); expect(pass).toBe(alonePass); }

  await box.locator('[data-spaste="worstFirst"]').check();
  await expect(rows.first()).toHaveAttribute('data-support', '1');

  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  expect((await shoeCase(page)).supports.map((s) => s.tag)).toEqual(['100', '110', '120']);
});

test('Open puts a support\'s loads in the load cases, and one undo takes it back; a bad table changes nothing', async ({ page }) => {
  const box = await pasteSupports(page);
  await box.locator('[data-support="1"] [data-act="openSupport"]').click();
  await expect(box.locator('[data-role="shoe-supports-opened"]')).toContainText('Support "110"');
  const shoe = shoeOf(page);
  await expect(shoe.locator('[data-case-result]')).toHaveCount(2);
  await expect(shoe.locator('[data-role="shoe-summary"]')).toHaveAttribute('data-pass', 'false');
  expect((await shoeCase(page)).cases.map((c) => [c.name, c.kind, c.WL])).toEqual([['L1 (SUS)', 'SUSTAINED', 0], ['L3 (OCC)', 'OCCASIONAL', 30]]);

  await shoe.locator('[data-act="undo"]').click();
  expect((await shoeCase(page)).cases.map((c) => c.name)).toEqual(['Sustained', 'Thermal', 'Occasional']);
  expect((await shoeCase(page)).supports).toHaveLength(3);

  await box.locator('[data-spaste="text"]').fill('Case\tW\tWL\tWC\nA\t1\t2\t3');
  await box.locator('[data-act="supportsPaste"]').click();
  await expect(box.locator('[data-role="shoe-supports-problems"]')).toContainText('no Support column');
  expect((await shoeCase(page)).supports).toHaveLength(3);

  await box.locator('[data-act="supportsClear"]').click();
  await expect(box.locator('[data-role="shoe-supports-none"]')).toBeVisible();
});
