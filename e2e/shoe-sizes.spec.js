import { expect, test } from '@playwright/test';

// Decision 25, batch 6b: one shoe over a list of pipe sizes in the pipe-shoe calculator.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
});

const shoeOf = (page) => page.locator('[data-empirical-subview="SHOE"]');
const shoeCase = (page) => page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());
const SIZES = 'Size\tOD (in)\tWall (in)\tPad thickness\tL1\tPad length\n4"\t4.5\t0.237\t6.02\t200\t\n10"\t10.75\t0.365\t\t\t\n24"\t24\t0.375\t9.53\t500\t540';

async function pasteSizes(page) {
  const box = shoeOf(page).locator('[data-role="shoe-sizes"]');
  await box.locator('summary').click();
  await expect(box.locator('[data-role="shoe-sizes-none"]')).toBeVisible();
  await box.locator('[data-zpaste="text"]').fill(SIZES);
  await box.locator('[data-act="sizesPaste"]').click();
  return box;
}

test('a size table gives every size its verdict, the same as typing the size in, with its load factor', async ({ page }) => {
  const box = await pasteSizes(page);
  await expect(box.locator('[data-role="shoe-sizes-done"]')).toContainText('3 sizes read');
  const rows = box.locator('[data-size]');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('114.30');
  await expect(box.locator('[data-role="shoe-sizes-summary"]')).toHaveAttribute('data-count', '3');

  const same = await page.evaluate(async () => {
    const { runShoeCase } = await import('/src/app/shoe/shoe-case.js');
    const { caseForSize } = await import('/src/app/shoe/shoe-sizes.js');
    const c = window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase();
    return [...document.querySelectorAll('[data-empirical-subview="SHOE"] [data-size]')].map((row) => {
      const single = runShoeCase(caseForSize(c, c.sizes[Number(row.dataset.size)]));
      return [Number(row.dataset.ratio), single.worst.ratio, row.dataset.pass, String(single.pass)];
    });
  });
  for (const [shown, alone, pass, alonePass] of same) { expect(shown).toBe(alone); expect(pass).toBe(alonePass); }

  await box.locator('[data-zpaste="factor"]').check();
  const factors = await rows.locator('[data-factor]').evaluateAll((cells) => cells.map((c) => Number(c.dataset.factor)));
  expect(factors).toHaveLength(3);
  const pass = await rows.evaluateAll((r) => r.map((x) => x.dataset.pass));
  factors.forEach((f, i) => expect(f >= 1).toBe(pass[i] === 'true'));
});

test('Open puts a size into the shoe and one undo takes it back; a bad table changes nothing; sizes survive a reload', async ({ page }) => {
  const box = await pasteSizes(page);
  await box.locator('[data-size="0"] [data-act="openSize"]').click();
  await expect(box.locator('[data-role="shoe-sizes-opened"]')).toContainText('Size "4""');
  const shoe = shoeOf(page);
  await expect(shoe.locator('[data-sk="pipe.outsideDiameter"]')).toHaveValue('114.3');
  let c = await shoeCase(page);
  expect([c.pipe.outsideDiameter, c.pad.thickness, c.shoe.webLength, c.sizes.length]).toEqual([114.3, 6.02, 200, 3]);

  await shoe.locator('[data-act="undo"]').click();
  c = await shoeCase(page);
  expect([c.pipe.outsideDiameter, c.shoe.webLength]).toEqual([273.05, 300]);

  await box.locator('[data-zpaste="text"]').fill('Size\tWall\nA\t5');
  await box.locator('[data-act="sizesPaste"]').click();
  await expect(box.locator('[data-role="shoe-sizes-problems"]')).toContainText('no OD column');
  expect((await shoeCase(page)).sizes).toHaveLength(3);

  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  expect((await shoeCase(page)).sizes.map((s) => s.label)).toEqual(['4"', '10"', '24"']);
});
