import { expect, test } from '@playwright/test';

// The Pipe trunnion tab (src/app/trunnion/): loaded the first time it is shown; the CRF workbook's example
// (d/D 0.74, past WRC 537's β 0.5) with each input's source; Kellogg at the weld and the pad's edge and the trunnion's
// stress; WRC 537 refused with its reason; both limit lists; the shell FE on one coarse mesh beside Kellogg, following
// new loads without a new run, and out of date after a new geometry; the fatigue screen from that run (roadmap 3.2).
test('the pipe trunnion tab: sources, hand checks, WRC 537 refusal, limits and the shell FE', async ({ page }) => {
  test.setTimeout(240000);
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-act="example"]')).toBeVisible();
  expect(requests.some((u) => /trunnion-panel/u.test(u)), 'the trunnion screen is not part of the first load').toBe(false);

  await page.locator('#empirical-tab-TRUNNION').click();
  const tab = page.locator('[data-empirical-subview="TRUNNION"]');
  await expect(tab.locator('[data-role="trunnion-verdict"]')).toContainText('Fails');
  await expect(tab.locator('[data-source="pipe.outsideDiameter"]')).toHaveText('Source: Example (CRF trunnion workbook)');
  const kellogg = tab.locator('[data-role="kellogg-table"] tbody tr');
  await expect(kellogg).toHaveCount(3);
  await expect(kellogg.nth(0)).toContainText('107.9'); // fL at the weld, the workbook's
  await expect(kellogg.nth(2)).toContainText('21.0'); // the trunnion's own stress, the workbook's
  await expect(tab.locator('[data-role="wrc-refused"]')).toContainText('β');
  await expect(tab.locator('[data-role="hand-limits"] li')).toHaveCount(6);
  await expect(tab.locator('[data-role="fe-limits"] li')).toHaveCount(6);

  // A typed value says so, and the verdict follows the input.
  await tab.locator('[data-tk="pipe.outsideDiameter"]').fill('273.05');
  await expect(tab.locator('[data-source="pipe.outsideDiameter"]')).toHaveText('Source: Typed');

  // The shell FE on three meshes: the second is shown, the third judges it (roadmap 1.1).
  await tab.locator('[data-act="reset"]').click();
  await expect(tab.getByLabel('Then two finer meshes, to judge whether each number has converged')).toBeChecked();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="trunnion-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="trunnion-fe-table"] tbody tr')).toHaveCount(4);
  await expect(tab.locator('[data-role="trunnion-fe-points"] tbody tr')).toHaveCount(8);
  await expect(tab.locator('[data-role="trunnion-verdict"]')).toContainText('Fails');
  const rows = tab.locator('[data-role="trunnion-fe-table"] tbody tr');
  // Mesh 2's numbers; 7.1 and 6.8 before 2026-12-22 (docs/SHELL-NORMAL-ROTATION.md section 5).
  await expect(rows.nth(0)).toContainText('6.56.40.97'); // Kellogg, FE, FE / Kellogg
  await expect(rows.nth(1)).toContainText('8.0');
  await expect(rows.nth(0).locator('.cv-chip')).toHaveAttribute('data-verdict', 'NOT_CONVERGED');
  await expect(rows.nth(0)).toContainText('oscillating');
  await expect(rows.nth(1).locator('.cv-chip')).toHaveAttribute('data-verdict', 'PASS');
  await expect(tab.locator('[data-role="trunnion-fe-points"] .cv-chip')).toHaveCount(8);
  await expect(tab.locator('[data-role="convergence"] [data-convergence-plot] svg')).toHaveCount(14);

  // Roadmap 3.2 (docs/FATIGUE.md): the fatigue screen from the same run's hot spots, with its own inputs.
  const fatigue = tab.locator('[data-role="trunnion-fatigue"]');
  await expect(fatigue.locator('[data-role="trunnion-fatigue-table"] tbody tr')).toHaveCount(2);
  // Neither of the example's hot spots passes the convergence verdict (the weld toe oscillates by 0.5 %, the pad's edge
  // converges slowly), so neither gets cycles or a verdict, whatever is typed.
  const fatigueVerdict = fatigue.locator('[data-role="trunnion-fatigue-verdict"]');
  await expect(fatigueVerdict).toHaveAttribute('data-status', 'NO_VERDICT');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD"]')).toContainText('40.8'); // pipe and pad at the weld toe
  await fatigue.locator('[data-fatigue="cycles"]').fill('2000000');
  await fatigue.locator('[data-fatigue="gammaM"]').fill('12');
  await expect(fatigueVerdict).toHaveAttribute('data-status', 'NO_VERDICT');
  for (const id of ['WELD', 'PAD_EDGE']) {
    await expect(fatigue.locator(`[data-fatigue-row="fatigue-${id}"]`)).toHaveAttribute('data-status', 'NO_VERDICT');
    await expect(fatigue.locator(`[data-fatigue-row="fatigue-${id}"]`)).toContainText('No verdict');
    await expect(fatigue.locator(`[data-fatigue-row="fatigue-${id}"] .cv-chip`)).toHaveAttribute('data-verdict', 'NOT_CONVERGED');
  }
  // FC alone (the unit cases need no new run): the weld toe has converged and gets its verdict, the pad's edge still none.
  for (const load of ['FA', 'FL']) await tab.locator(`[data-tk="loads.${load}"]`).fill('0');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD"]')).toHaveAttribute('data-status', 'FAILS');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-PAD_EDGE"]')).toHaveAttribute('data-status', 'NO_VERDICT');
  await expect(fatigueVerdict).toHaveAttribute('data-status', 'FAILS');
  await fatigue.locator('[data-fatigue="gammaM"]').fill('1');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD"]')).toHaveAttribute('data-status', 'OK');
  await expect(fatigueVerdict).toHaveAttribute('data-status', 'NO_VERDICT');
  // Its own class for one hot spot: FAT 100 at the weld toe, the pad's edge as chosen above.
  const weldRow = fatigue.locator('[data-fatigue-row="fatigue-WELD"]');
  const at90 = await weldRow.locator('td').nth(5).innerText();
  await weldRow.locator('[data-fatigue="class:fatigue-WELD"]').selectOption('FAT100');
  await expect(weldRow.locator('td').nth(5)).not.toHaveText(at90);
  await weldRow.locator('[data-fatigue="class:fatigue-WELD"]').selectOption('');
  await expect(weldRow.locator('td').nth(5)).toHaveText(at90);
  // Between two load states: a blank load is asked for; FC turned about gives about twice FC's range from zero.
  const fromZero = Number(await weldRow.locator('td').nth(2).innerText());
  await fatigue.locator('[data-fatigue="mode"]').selectOption('STATES');
  await expect(fatigue.locator('[data-role="trunnion-fatigue-none"]')).toContainText('Input required: FA along the trunnion');
  const fc = await tab.locator('[data-tk="loads.FC"]').inputValue();
  for (const load of ['FA', 'FL', 'ML', 'MC', 'MT']) await fatigue.locator(`[data-fatigue="B.${load}"]`).fill('0');
  await fatigue.locator('[data-fatigue="B.FC"]').fill(String(-Number(fc)));
  await expect(weldRow).toBeVisible();
  expect(Math.abs(Number(await weldRow.locator('td').nth(2).innerText()) - 2 * fromZero)).toBeLessThan(0.11);
  await fatigue.locator('[data-fatigue="B.FC"]').fill(fc);
  await expect(weldRow.locator('td').nth(2)).toHaveText('0.0'); // the same state twice: no range
  await fatigue.locator('[data-fatigue="mode"]').selectOption('ZERO');
  await tab.locator('[data-tk="loads.FA"]').fill('10000');
  await tab.locator('[data-tk="loads.FL"]').fill('8000');
  await fatigue.locator('[data-fatigue="gammaM"]').fill('0.5');
  await expect(fatigue.locator('[data-role="trunnion-fatigue-problems"]')).toContainText('γM must be 1 or more');
  await fatigue.locator('[data-fatigue="gammaM"]').fill('1');
  await expect(tab.locator('[data-role="trunnion-verdict"]')).toContainText('Fails'); // the hand verdict is the tab's, unchanged

  // Roadmap 1.2: the toe sections as stress categories. The example's pressure alone is over Sh, as Kellogg finds too.
  const categories = tab.locator('[data-role="stress-categories"]');
  await expect(categories.locator('[data-role="category-row"]')).toContainText('by analogy: the table names no row for a welded attachment');
  await expect(categories.locator('[data-role="category-table"] tbody tr')).toHaveCount(3);
  await expect(categories.locator('[data-category="PM"]')).toContainText('Over');
  await expect(categories.locator('[data-category="PLPBQ"]')).toContainText('Within');
  await expect(categories.locator('[data-role="category-sections"] tbody tr')).toHaveCount(8);
  await tab.locator('[data-tk="design.thermal"]').check();
  await expect(categories.locator('[data-role="category-table"] tbody tr')).toHaveCount(1);
  await tab.locator('[data-tk="design.thermal"]').uncheck();
  await tab.locator('[data-tk="loads.MT"]').fill('');
  await expect(categories.locator('[data-role="category-required"]')).toContainText('MT about the trunnion');
  await tab.locator('[data-tk="loads.MT"]').fill('0');
  await expect(categories).toHaveAttribute('data-status', 'CALCULATED');

  // New loads re-use the run (the unit cases do not depend on them); a new geometry says the run is out of date.
  const before = await tab.locator('[data-role="trunnion-fe-table"] tbody tr').first().innerText();
  await tab.locator('[data-tk="loads.FA"]').fill('40000');
  await expect(tab.locator('[data-role="trunnion-fe-table"] tbody tr').first()).not.toHaveText(before);
  await expect(tab.locator('[data-role="trunnion-fe-stale"]')).toBeHidden();
  await tab.locator('[data-tk="trunnion.arm"]').fill('400');
  await expect(tab.locator('[data-role="trunnion-fe-stale"]')).toBeVisible();

  // A blank dimension stops the FE by name; it is not taken as 0.
  await tab.locator('[data-tk="pipe.corrosionAllowance"]').fill('');
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="trunnion-fe-status"]')).toContainText('Input required: Corrosion allowance');
});

// Roadmap R5.1 (docs/TRUNNION-RECORD.md): Input required names a blank input; the sketch; the weld at the pipe
// (TRN-001 VR-01's ring); the record to download, with its benchmark cases; the case in the project file.
test('the pipe trunnion tab: input required, sketch, weld check, two weld joints and the validation record', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'TRUNNION'); });
  await page.reload();
  const tab = page.locator('[data-empirical-subview="TRUNNION"]');
  await expect(tab.locator('[data-role="trunnion-verdict"]')).toBeVisible();
  await expect(tab.locator('[data-slot="sketch"] svg[data-role="trunnion-sketch"]')).toContainText('length to the load 300 mm');
  await expect(tab.locator('[data-role="trunnion-weld"]')).toContainText('Not checked');

  await tab.locator('[data-tk="pipe.wall"]').fill('');
  await expect(tab.locator('[data-role="trunnion-verdict"]')).toContainText('Input required: Pipe nominal wall');
  await tab.locator('[data-tk="pipe.wall"]').fill('35.2');

  await tab.locator('[data-tk="weld.leg"]').fill('6');
  await expect(tab.locator('[data-role="trunnion-weld"]')).toContainText('Input required');
  for (const [k, v] of [['normal', '40'], ['shear', '30'], ['equivalent', '45']]) await tab.locator(`[data-tk="weld.${k}"]`).fill(v);
  await expect(tab.locator('table[data-role="trunnion-weld"] tbody tr')).toHaveCount(3);

  // How much the weld matters (roadmap 1.3): both joints on one coarse mesh, side by side; new loads need no new solve.
  const joint = tab.locator('[data-slot="joint"]');
  await expect(joint.locator('[data-role="trunnion-joint-sketch"]')).toContainText('weld leg 6 mm');
  await tab.locator('[data-tk="weld.leg"]').fill('');
  await expect(joint.locator('[data-role="trunnion-joint-needs"]')).toContainText('Input required: Fillet weld leg');
  await joint.getByRole('button', { name: 'Compare the two joints' }).click();
  await expect(joint.locator('[data-role="trunnion-joint-status"]')).toContainText('Input required: Fillet weld leg');
  await tab.locator('[data-tk="weld.leg"]').fill('6');
  await joint.getByLabel('Then two finer meshes of each joint').uncheck();
  await joint.getByRole('button', { name: 'Compare the two joints' }).click();
  await expect(joint.locator('[data-role="trunnion-joint-status"]')).toContainText('Done in', { timeout: 100000 });
  await expect(joint.locator('[data-joint-row]')).toHaveCount(8);
  for (const key of ['inPlane', 'outOfPlane', 'torsion']) await expect(joint.locator(`[data-joint-row="k-${key}"] td`).last()).toContainText('−'); // the rigid leg is stiffer
  const toe = joint.locator('[data-joint-row="weld-along"] td').nth(1);
  const k = joint.locator('[data-joint-row="k-inPlane"] td').nth(1);
  const [toeBefore, kBefore] = [await toe.innerText(), await k.innerText()];
  await tab.locator('[data-tk="loads.FL"]').fill('16000');
  await expect(toe).not.toHaveText(toeBefore);
  await expect(k).toHaveText(kBefore);
  await expect(joint.locator('[data-role="trunnion-joint-stale"]')).toBeHidden();
  const jointPopup = page.waitForEvent('popup');
  await tab.locator('[data-act="printRecord"]').click();
  const jointRecord = await jointPopup;
  await expect(jointRecord.locator('[data-role="record-joint"]')).toBeVisible();
  await expect(jointRecord.locator('[data-role="trunnion-joint-table"] [data-joint-row]')).toHaveCount(8);
  await jointRecord.close();
  await tab.locator('[data-tk="weld.leg"]').fill('8');
  await expect(joint.locator('[data-role="trunnion-joint-stale"]')).toBeVisible();

  // The engineering database: a size and schedule fill the pipe and the trunnion, a material and temperature fill Sh.
  const pick = (path, value) => tab.locator(`[data-tk="${path}"]`).selectOption(value);
  await pick('pipe.nps', '10');
  await expect(tab.locator('[data-tk="pipe.outsideDiameter"]')).toHaveValue('273');
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: Pipe nominal wall');
  await pick('pipe.schedule', 'B36.10M:15.09');
  await expect(tab.locator('[data-source="pipe.wall"]')).toHaveText('Source: ASME B36.10M, 2004, pipe dimension table (NPS 10, Sch 80)');
  await pick('trunnion.nps', '6');
  await pick('trunnion.schedule', 'B36.10M:7.11');
  await expect(tab.locator('[data-tk="trunnion.wall"]')).toHaveValue('7.11');
  await pick('pipe.grade', 'A106 Gr.B');
  await expect(tab.locator('[data-source="pipe.grade"]')).toHaveText('Give the design temperature to fill S.');
  await expect(tab.locator('[data-source="design.Sh"]')).toHaveText('INPUT_REQUIRED');
  await tab.locator('[data-tk="design.temperature"]').fill('200');
  await expect(tab.locator('[data-tk="design.Sh"]')).toHaveValue('137.26');
  await expect(tab.locator('[data-source="design.Sh"]')).toContainText('Source: ASME B31.3, 2022, Table A-1, p. 175, line 31 (A106 Gr.B');
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');

  const download = page.waitForEvent('download');
  await tab.getByRole('button', { name: 'Download record' }).click();
  const file = await download;
  const html = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  expect(html).toContain('Pipe trunnion: validation record');
  expect(html).toContain('8 of 8 cases pass');
  expect(html).toContain('ASME B36.10M, 2004, pipe dimension table (NPS 10, Sch 80)');
  expect(html).toContain('data-role="trunnion-sketch"');
});
