import { expect, test } from '@playwright/test';

// The shoe workbook's retirement, PR 2: "From the database" in the pipe-shoe calculator.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
});

const shoeOf = (page) => page.locator('[data-empirical-subview="SHOE"]');
const caseOf = (page) => page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());

async function fill(shoe, { table = 'localStress', cls = 'CS', nps = '10', pad = true, pressure = '19.6', tempC = '300' } = {}) {
  const db = shoe.locator('[data-role="shoe-standard"]');
  if (!(await db.evaluate((d) => d.open))) await db.locator('summary').click();
  await db.locator('[data-std="table"]').selectOption(table);
  await db.locator('[data-std="cls"]').selectOption(cls);
  await db.locator('[data-std="nps"]').selectOption(nps);
  await db.locator('[data-std="pad"]').setChecked(pad);
  await db.locator('[data-std="pressure"]').fill(pressure);
  await db.locator('[data-std="tempC"]').fill(tempC);
  await db.getByRole('button', { name: 'Fill the whole shoe' }).click();
  return db;
}

test('a standard shoe fills in from the database, shows where it came from and what changed, and undoes in one step', async ({ page }) => {
  const shoe = shoeOf(page);
  const before = await caseOf(page);
  const db = await fill(shoe);
  await expect(db.locator('[data-role="shoe-standard-done"]')).toContainText('Local-stress table: NPS 10 CS, with pad, 19.6 bar g, 300 °C');

  // The case is exactly what the database lookup gives, and the calculator runs it.
  const expected = await page.evaluate(async () => {
    const { standardShoe } = await import('/src/app/shoe/shoe-lookup.js');
    return standardShoe({ table: 'localStress', cls: 'CS', nps: 10, pad: true, pressure: '19.6', tempC: '300' }).fields;
  });
  const c = await caseOf(page);
  expect(c.pipe).toEqual(expected.pipe);
  expect(c.materials).toEqual(expected.materials);
  expect([c.shoe.type, c.shoe.webLength, c.shoe.gussetLength, c.shoe.height]).toEqual([expected.shoe.type, expected.shoe.webLength, expected.shoe.gussetLength, expected.shoe.height]);
  expect(c.cases.map((x) => x.name)).toEqual(['Sustain', 'Thermal', 'Hydrotest', 'Occasional', 'Blast']);
  expect(c.title).toBe(before.title);
  await expect(shoe.locator('[data-sk="pipe.outsideDiameter"]')).toHaveValue(String(expected.pipe.outsideDiameter));
  await expect(shoe.locator('[data-case-result]')).toHaveCount(5);
  await expect(shoe.locator('[data-slot="criteriaNote"]')).toContainText('Shoe workbook rules');
  const source = shoe.locator('[data-role="shoe-source"]');
  await expect(source).toContainText('From the database: Local-stress table: NPS 10 CS');
  await expect(source).toContainText('Nothing changed since.');

  // An edit shows as a change with its old and new value.
  await shoe.locator('[data-sk="shoe.height"]').fill('250');
  await expect(source).toContainText('Changed since: Height to the load line 200 → 250.');

  // Undo takes the edit back, then the whole fill.
  await shoe.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(source).toContainText('Nothing changed since.');
  await shoe.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(shoe.locator('[data-slot="sourceNote"]')).toBeHidden();
  expect((await caseOf(page)).cases.length).toBe(before.cases.length);
});

test('the source is kept in this browser, and stainless at 300 °C asks for Sh (D3)', async ({ page }) => {
  const shoe = shoeOf(page);
  const db = await fill(shoe, { cls: 'SS' });
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText('Type Sh');
  await expect(shoe.locator('[data-sk="materials.Sh"]')).toHaveValue('');
  await expect(shoe.locator('.shoe__notes').first()).toContainText('D3');
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  await expect(shoeOf(page).locator('[data-role="shoe-source"]')).toContainText('NPS 10 SS');
});

test('the weld table gives the weld sheet\'s own section, and allowables fill from a grade and a temperature', async ({ page }) => {
  const shoe = shoeOf(page);
  const db = await fill(shoe, { table: 'weld', nps: '6' });
  await expect(shoe.locator('.shoe__plate')).toHaveCount(3);
  expect((await caseOf(page)).shoe.height).toBe(200);

  await db.locator('[data-std="grade"]').selectOption('A106 Gr.B');
  await db.locator('[data-std="tempC"]').fill('250');
  await db.locator('[data-std="shoeGrade"]').selectOption('A283 Gr.C');
  await db.getByRole('button', { name: 'Fill only Sc, Sh and the shoe allowable' }).click();
  await expect(db.locator('[data-role="shoe-standard-done"]')).toContainText('Allowables filled');
  const want = await page.evaluate(async () => {
    const { valueAt } = await import('/src/app/shoe/shoe-lookup.js');
    return [valueAt('A106 Gr.B', 250).MPa, valueAt('A283 Gr.C', 250).MPa];
  });
  const c = await caseOf(page);
  expect([c.materials.Sh, c.materials.shoeS]).toEqual(want);
  await expect(shoe.locator('[data-role="shoe-source"]')).toContainText('Nothing changed since.');
});
