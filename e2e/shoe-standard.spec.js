import { readFileSync } from 'node:fs';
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
  await db.getByRole('button', { name: 'Fill the whole shoe', exact: true }).click();
  return db;
}

test('a standard shoe fills in from the database, shows where it came from and what changed, and undoes in one step', async ({ page }) => {
  const shoe = shoeOf(page);
  const before = await caseOf(page);
  const db = await fill(shoe);
  await expect(db.locator('[data-role="shoe-standard-done"]')).toContainText('Local-stress table (older): NPS 10 CS, with pad, 19.6 bar g, 300 °C');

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
  await expect(source).toContainText('From the database: Local-stress table (older): NPS 10 CS');
  await expect(source).toContainText('Nothing changed since.');
  // The form's own lists say the same shoe, and nothing it was filled with reads as an override.
  await expect(shoe.locator('[data-sk="chosen.nps"]')).toHaveValue('10');
  await expect(shoe.locator('[data-sk="chosen.schedule"]')).toHaveValue('B36.10M:9.27');
  await expect(shoe.locator('[data-sk="chosen.grade"]')).toHaveValue('A106 Gr.B');
  await expect(shoe.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');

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

// The reviews' T2-10 (docs/TABS-2-TO-7-REVIEW.md): load cases somebody typed are not replaced by the table's.
test('a standard shoe keeps the load cases that were typed, unless the box is unticked', async ({ page }) => {
  const shoe = shoeOf(page);
  await shoe.locator('[data-case="0.W"]').fill('33');
  const typed = (await caseOf(page)).cases;
  const db = await fill(shoe);
  const keep = db.locator('[data-std="keepLoads"]');
  await expect(keep).toBeChecked();
  await expect(db.locator('[data-role="shoe-standard-done"]')).toContainText('Your 3 load cases are kept.');
  expect((await caseOf(page)).cases).toEqual(typed);
  await expect(shoe.locator('[data-sk="pipe.outsideDiameter"]')).toHaveValue('273.05');
  await expect(shoe.locator('[data-role="shoe-source"]')).toContainText('Nothing changed since.');
  await expect(shoe.locator('[data-case-result]')).toHaveCount(3);
  await keep.uncheck();
  await db.getByRole('button', { name: 'Fill the whole shoe', exact: true }).click();
  await expect(db.locator('[data-role="shoe-standard-done"]')).not.toContainText('kept');
  await expect(shoe.locator('[data-case-result]')).toHaveCount(5);
  await shoe.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await caseOf(page)).cases).toEqual(typed);
});

test('the source is kept in this browser, and stainless 316L past the table asks for Sh', async ({ page }) => {
  const shoe = shoeOf(page);
  const db = await fill(shoe, { cls: 'SS', tempC: '500' });
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText(/Type Sh: .*up to 482 °C/u);
  await expect(shoe.locator('[data-sk="materials.Sh"]')).toHaveValue('');
  await expect(shoe.locator('.shoe__notes').first()).toContainText('D3');
  // NPS 10 Sch 10S takes B36.19M's wall, and says what the workbook had (D8).
  await expect(shoe.locator('[data-sk="pipe.wall"]')).toHaveValue('4.19');
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText('ASME B36.19M-2004, NPS 10 Sch 10S. The retired workbook had 4.49 mm');
  await expect(shoe.locator('[data-sk="pad.thickness"]')).toHaveValue('4.19');
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText('Pad thickness: 4.19 mm');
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
    const { allowableAt } = await import('/src/app/shoe/shoe-lookup.js');
    return [allowableAt('A106 Gr.B', 250).MPa, allowableAt('A283 Gr.C', 250).MPa];
  });
  const c = await caseOf(page);
  expect([c.materials.Sh, c.materials.shoeS]).toEqual(want);
  await expect(shoe.locator('[data-role="shoe-source"]')).toContainText('Nothing changed since.');
});

// PR 3: every standard size, and the report's title block.
test('every standard size fills the sizes table with each size\'s loads in one undo step, and the title block reaches the report', async ({ page }) => {
  test.setTimeout(120000);
  const shoe = shoeOf(page);
  const db = await fill(shoe);
  const sizesBefore = (await caseOf(page)).sizes;
  await db.getByRole('button', { name: 'Fill the whole shoe and every standard size' }).click();
  await expect(db.locator('[data-role="shoe-standard-done"]')).toContainText('29 standard sizes');
  const c = await caseOf(page);
  expect(c.sizes.map((s) => s.label).slice(0, 3)).toEqual(['NPS 0.5', 'NPS 0.75', 'NPS 1']);
  expect(c.sizes.every((s) => s.type && Number.isFinite(s.W))).toBe(true);
  // One undo takes the whole fill back; redo puts it in again.
  await shoe.locator('[data-act="undo"]').click();
  expect((await caseOf(page)).sizes).toEqual(sizesBefore);
  await shoe.locator('[data-act="redo"]').click();
  expect((await caseOf(page)).sizes).toHaveLength(29);

  const sizes = shoe.locator('[data-role="shoe-sizes"]');
  await sizes.locator('summary').click();
  await expect(sizes.locator('[data-role="shoe-sizes-summary"]')).toHaveAttribute('data-count', '29');
  await expect(sizes.locator('[data-role="shoe-sizes-table"] th', { hasText: 'W / WL / WC, kN' })).toHaveCount(1);
  // Each row is that NPS filled by hand.
  const byHand = await page.evaluate(async () => {
    const { standardShoe } = await import('/src/app/shoe/shoe-lookup.js');
    const { applyStandardShoe } = await import('/src/app/shoe/shoe-standard.js');
    const { runShoeCase } = await import('/src/app/shoe/shoe-case.js');
    const { caseForSize } = await import('/src/app/shoe/shoe-sizes.js');
    const state = window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase();
    const size = state.sizes.find((s) => s.label === 'NPS 24');
    const a = runShoeCase(caseForSize(state, size)); const b = runShoeCase(applyStandardShoe(state, standardShoe({ table: 'localStress', cls: 'CS', nps: 24, pad: true, pressure: '19.6', tempC: '300' })));
    return [a.worst, b.worst];
  });
  expect(byHand[0]).toEqual(byHand[1]);

  const block = shoe.locator('[data-role="shoe-titleblock"]');
  await block.locator('summary').click();
  await block.locator('[data-sk="report.calcNo"]').fill('CALC-001');
  await block.locator('[data-sk="report.preparedBy"]').fill('A. Engineer');
  expect((await caseOf(page)).report.calcNo).toBe('CALC-001');
  const [download] = await Promise.all([page.waitForEvent('download'), shoe.locator('[data-act="downloadReport"]').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  expect(html).toContain('<th>Calculation no.</th><td>CALC-001</td>');
  expect(html).toContain('Prepared by: A. Engineer / date');
  expect(html).toContain('From the database: Local-stress table (older): NPS 10 CS');
  expect(html).toContain('data-role="report-sizes"');

  // The title block and the sizes survive a reload (saved with the case).
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  await expect(shoe.locator('[data-sk="report.calcNo"]')).toHaveValue('CALC-001');
  expect((await caseOf(page)).sizes).toHaveLength(29);
});


test('the weld table is the standard: picked first, filled by default; the older table says it is older', async ({ page }) => {
  const shoe = shoeOf(page);
  const db = shoe.locator('[data-role="shoe-standard"]');
  await db.locator('summary').click();
  const table = db.locator('[data-std="table"]');
  await expect(table).toHaveValue('weld');
  await expect(table.locator('option')).toHaveText([/^Weld table/u, 'Local-stress table (older)']);
  await expect(db.locator('[data-std="cls"] option')).toHaveText(['CS', 'SS']);
  await expect(db.locator('[data-role="shoe-table-help"]')).toContainText('The weld table is the standard shoe');
  await db.locator('[data-std="nps"]').selectOption('6');
  await db.locator('[data-std="pressure"]').fill('19.6');
  await db.locator('[data-std="tempC"]').fill('200');
  await db.getByRole('button', { name: 'Fill the whole shoe', exact: true }).click();
  await expect(shoe.locator('[data-role="shoe-source"]')).toContainText('From the database: Weld table');
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText('a height of 150 mm; 200 mm is filled in');
  await expect(shoe.locator('[data-case-result]')).toHaveCount(5);
  expect((await caseOf(page)).shoe.plates).toHaveLength(3);

  // A class only the older table has; a case saved from that table opens on it again.
  await fill(shoe, { nps: '10', tempC: '200' });
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText('This shoe is from the older table. The standard for NPS 10 CS');
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  await db.locator('summary').click();
  await expect(table).toHaveValue('localStress');
});

test('stainless: 316L by default, 316 by choice; only shown where it matters', async ({ page }) => {
  const shoe = shoeOf(page);
  const db = await fill(shoe, { table: 'weld', cls: 'CS', tempC: '300' });
  const row = db.locator('[data-role="shoe-stainless"]');
  await expect(row).toBeHidden();
  await db.locator('[data-std="cls"]').selectOption('SS');
  await expect(row).toBeVisible();
  const choice = row.locator('[data-std="stainless"]');
  await expect(choice).toHaveValue('316L');
  await expect(choice.locator('option')).toHaveCount(2);
  await db.getByRole('button', { name: 'Fill the whole shoe', exact: true }).click();
  const source = shoe.locator('[data-role="shoe-source"]');
  await expect(source).toContainText('300 °C, 316L values');
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText('Stainless: 316L values, the lower ones');
  const low = (await caseOf(page)).materials;
  await expect(shoe.locator('[data-case-result]')).toHaveCount(5); // it runs: nothing is left to type

  await choice.selectOption('316');
  await db.getByRole('button', { name: 'Fill the whole shoe', exact: true }).click();
  await expect(source).toContainText('300 °C, 316 values');
  const high = (await caseOf(page)).materials;
  expect(Number(high.Sc)).toBeGreaterThan(1.19 * Number(low.Sc));
  expect(Number(high.Sh)).toBeGreaterThan(1.2 * Number(low.Sh));
  // The choice is kept with the case.
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  await db.locator('summary').click();
  await expect(choice).toHaveValue('316');
  // The plate of an SS shoe: stainless by default, carbon steel by choice, said and kept in the source line.
  const plate = db.locator('[data-std="plate"]');
  await expect(plate).toHaveValue('STAINLESS');
  await expect(db.locator('[data-std="shoeGrade"]')).toHaveValue('A240 TP316/316L');
  const stainlessS = Number((await caseOf(page)).materials.shoeS);
  await plate.selectOption('CARBON');
  await expect(db.locator('[data-std="shoeGrade"]')).toHaveValue('A283 Gr.C');
  await db.getByRole('button', { name: 'Fill the whole shoe', exact: true }).click();
  await expect(source).toContainText('316 values, carbon steel plate');
  await expect(db.locator('[data-role="shoe-standard-notes"]')).toContainText('A283 Gr.C on a stainless pipe');
  expect(Number((await caseOf(page)).materials.shoeS)).not.toBe(stainlessS);
  // A stainless pipe grade picked for the allowables alone shows the choice on a carbon steel shoe too.
  await db.locator('[data-std="cls"]').selectOption('CS');
  await expect(row).toBeHidden();
  await expect(plate).toHaveCount(0);
  await db.locator('[data-std="grade"]').selectOption('A312 TP316/316L');
  await expect(row).toBeVisible();
});

test('Kellogg 3810: the workbook rules hold each allowable to 30,000 psi, and the pressure is on the pipe\'s own wall', async ({ page }) => {
  const shoe = shoeOf(page);
  await fill(shoe);
  // K2: the limit is filled with the workbook's rules, shown, and editable.
  await expect(shoe.locator('[data-crit-cap]')).toHaveValue('206.84');
  await expect(shoe.locator('[data-slot="criteriaNote"]')).toContainText('at most 206.8 MPa');
  const hydro = shoe.locator('[data-crit-allow="HYDROTEST"]');
  await expect(hydro).toHaveText('206.8 (the limit)');
  await expect(hydro).toHaveAttribute('data-capped', 'true');
  const sc = Number((await caseOf(page)).materials.Sc);
  await shoe.locator('[data-crit-cap]').fill('');
  await expect(hydro).toHaveText((2.4 * sc).toFixed(1));
  await expect(hydro).toHaveAttribute('data-capped', 'false');
  expect((await caseOf(page)).criteria.cap).toBe('');
  await shoe.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(hydro).toHaveText('206.8 (the limit)');

  // K1: at the shoe the pad bends with the pipe (t) but the pressure is on the pipe alone (T), as at the pad's edge.
  const kellogg = shoe.locator('[data-role="shoe-kellogg"]').first();
  await expect(kellogg.locator('thead th')).toHaveText(['Place', 't, mm', 'T, mm', 'fL', 'fC', 'fA', 'SL, MPa', 'SC, MPa', 'SL ratio', 'SC ratio']);
  const atShoe = kellogg.locator('[data-place="SHOE"] td');
  const atEdge = kellogg.locator('[data-place="PAD_EDGE"] td');
  await expect(atShoe.nth(2)).toHaveText(await atEdge.nth(1).innerText());
  expect(Number(await atShoe.nth(1).innerText())).toBeGreaterThan(Number(await atShoe.nth(2).innerText()));
});

test('the size, schedule and materials are chosen from the database, an override is marked, and a blank is asked for', async ({ page }) => {
  const shoe = shoeOf(page);
  const at = (path) => shoe.locator(`[data-sk="${path}"]`);
  const source = (path) => shoe.locator(`[data-source="${path}"]`);
  await expect(shoe.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');
  await at('chosen.nps').selectOption('10');
  await expect(at('pipe.outsideDiameter')).toHaveValue('273');
  await expect(shoe.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: The pipe wall.');
  await at('chosen.schedule').selectOption('B36.10M:9.27');
  await expect(source('pipe.wall')).toHaveText('Source: ASME B36.10M, 2004, pipe dimension table (NPS 10, Sch 40 / STD)');
  await at('chosen.tempC').fill('200');
  await at('chosen.grade').selectOption('A106 Gr.B');
  await at('chosen.shoeGrade').selectOption('A516 Gr.60');
  for (const path of ['materials.Sc', 'materials.Sh', 'materials.shoeS']) await expect(source(path)).toContainText('Source: ASME B31.3, 2022, Table A-1');
  await expect(shoe.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');
  await at('pipe.wall').fill('8');
  await expect(source('pipe.wall')).toContainText('Override: ASME B36.10M, 2004');
  await expect(shoe.locator('[data-role="shoe-sketch"]')).toContainText('wall 8 mm');

  // One Undo a step: the wall, then the shoe's material.
  await shoe.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(at('pipe.wall')).toHaveValue('9.27');
  await shoe.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(at('chosen.shoeGrade')).toHaveValue('');
});
