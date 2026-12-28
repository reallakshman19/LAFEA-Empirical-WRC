import { expect, test } from '@playwright/test';

// The Pipe trunnion tab (src/app/trunnion/): loaded the first time it is shown; the CRF workbook's example
// (d/D 0.74, past WRC 537's β 0.5) with each input's source; Kellogg at the weld and the pad's edge and the trunnion's
// stress; WRC 537 refused with its reason; both limit lists; the shell FE on one coarse mesh beside Kellogg, following
// new loads without a new run, and out of date after a new geometry; the fatigue screen from that run (roadmap 3.2).
// Beside the example's trunnion the weld toe cannot be read (24 Dec 2026), and the page says so; a smaller trunnion on the
// same pad has the rest.
test('the pipe trunnion tab: sources, hand checks, WRC 537 refusal, limits and the shell FE', async ({ page }) => {
  test.setTimeout(360000);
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

  // The example, one coarse mesh: C and D have no number, and nothing is called the governing stress.
  await tab.locator('[data-act="reset"]').click();
  const finer = tab.getByLabel('Then two finer meshes, to judge whether each number has converged');
  await expect(finer).toBeChecked();
  await finer.uncheck();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="trunnion-fe-status"]')).toContainText('Done in', { timeout: 100000 });
  await expect(tab.locator('[data-role="trunnion-fe-note-unread"]')).toContainText('No governing stress at the weld toe');
  await expect(tab.locator('[data-role="trunnion-fe-note-pad"]')).toContainText('this model has no weld');
  await expect(tab.locator('[data-role="trunnion-fe-governing"]')).toContainText('no governing stress intensity, as C and D cannot be read');
  const points = tab.locator('[data-role="trunnion-fe-points"] tbody tr');
  await expect(points.filter({ hasText: 'Cu' }).locator('td').nth(4)).toHaveText('—');
  await expect(points.filter({ hasText: 'Au' }).locator('td').nth(4)).not.toHaveText('—');
  await expect(tab.locator('[data-role="stress-categories"]')).toHaveAttribute('data-status', 'NOT_READ');
  // The fatigue screen reads the rigid weld's run only (docs/FATIGUE.md section 9), so this run gives it nothing.
  await expect(tab.locator('[data-role="trunnion-fatigue-none"]')).toContainText('needs: Input required: Fillet weld leg');
  await expect(tab).not.toContainText('NaN');

  // A 114.3 mm trunnion on three meshes: the second is shown, the third judges it (roadmap 1.1).
  await tab.locator('[data-tk="trunnion.outsideDiameter"]').fill('114.3');
  await expect(tab.locator('[data-role="trunnion-fe-stale"]')).toBeVisible();
  await finer.check();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="trunnion-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="trunnion-fe-note-unread"]')).toHaveCount(0);
  await expect(tab.locator('[data-role="trunnion-fe-governing"]')).toContainText('the governing stress intensity is 28.8 MPa at Cu');
  await expect(tab.locator('[data-role="trunnion-fe-table"] tbody tr')).toHaveCount(4);
  await expect(tab.locator('[data-role="trunnion-fe-points"] tbody tr')).toHaveCount(8);
  await expect(tab.locator('[data-role="trunnion-verdict"]')).toContainText('Fails');
  const rows = tab.locator('[data-role="trunnion-fe-table"] tbody tr');
  // Mesh 2's numbers; 11.5 and 18.3 with the toe at the old place (docs/PIPE-TRUNNION.md, "Where the weld toe is read").
  await expect(rows.nth(0).locator('td').nth(2)).toHaveText('13.9');
  await expect(rows.nth(1).locator('td').nth(2)).toHaveText('28.6');
  await expect(rows.nth(0).locator('.cv-chip')).toHaveAttribute('data-verdict', 'NOT_CONVERGED');
  await expect(rows.nth(2).locator('.cv-chip')).toHaveAttribute('data-verdict', 'PASS');
  await expect(tab.locator('[data-role="trunnion-fe-points"] .cv-chip')).toHaveCount(8);
  await expect(tab.locator('[data-role="convergence"] [data-convergence-plot] svg')).toHaveCount(14);

  await expect(tab.locator('[data-role="trunnion-fatigue-table"]')).toHaveCount(0); // nor do three meshes without a weld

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

  // The run waits for a blank dimension, by name (it is not taken as 0), and for a size that cannot be; not for a blank load.
  const button = tab.getByRole('button', { name: 'Run the shell FE' });
  const needs = tab.locator('[data-role="trunnion-fe-needs"]');
  await expect(needs).toBeHidden();
  await tab.locator('[data-tk="pipe.corrosionAllowance"]').fill('');
  await expect(button).toBeDisabled();
  await expect(needs).toHaveText('The run waits for its inputs. Input required: Corrosion allowance.');
  await expect(button).toHaveAccessibleDescription(/Input required: Corrosion allowance/u);
  await tab.locator('[data-tk="pipe.corrosionAllowance"]').fill('0');
  await expect(button).toBeEnabled();
  await expect(needs).toBeHidden();
  await tab.locator('[data-tk="pipe.wall"]').fill('150');
  await expect(button).toBeDisabled();
  await expect(needs).toContainText('the wall less than half the diameter');
  await tab.locator('[data-act="undo"]').click();
  await tab.locator('[data-tk="loads.FA"]').fill('');
  await expect(button).toBeEnabled();
});

// The review's case 3A (docs/TABS-2-TO-7-REVIEW.md): Kellogg passes at 0.89 of the thermal range limit, and the FE at the weld
// is over it. The warning stands beside the verdict, the verdict itself stays, and it goes with another trunnion.
test('the pipe trunnion tab: a warning beside a pass when the FE is over its limit', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'TRUNNION'); });
  await page.reload();
  const tab = page.locator('[data-empirical-subview="TRUNNION"]');
  const type = async (values) => { for (const [path, value] of Object.entries(values)) await tab.locator(`[data-tk="${path}"]`).fill(value); };
  await type({ 'pipe.outsideDiameter': '273', 'pipe.wall': '9.27', 'trunnion.outsideDiameter': '168.3', 'trunnion.wall': '7.11', 'design.pressure': '2', 'design.Sh': '137.88', 'loads.FA': '-15000', 'loads.FL': '0', 'loads.FC': '5000' });
  await tab.locator('[data-tk="pad.on"]').uncheck();
  await tab.locator('[data-tk="design.thermal"]').check();
  const verdict = tab.locator('[data-role="trunnion-verdict"]');
  const over = tab.locator('[data-role="trunnion-fe-over"]');
  const stale = tab.locator('[data-role="trunnion-fe-stale"]');
  const run = async () => {
    await tab.getByRole('button', { name: 'Run the shell FE' }).click();
    await expect(tab.locator('[data-role="trunnion-fe-status"]')).toContainText('Done in', { timeout: 100000 });
  };
  await expect(verdict).toContainText('Passes');
  await expect(over).toHaveCount(0);
  await tab.getByLabel('Then two finer meshes, to judge whether each number has converged').uncheck();
  await run();
  await expect(over).toContainText('The hand check passes, but the FE is over its limit.');
  await expect(over).toContainText('against 413.6 MPa');
  await expect(over).toContainText('was not judged');
  await expect(verdict).toContainText('Passes');
  // Around the pipe both sides of the trunnion are alike once the signs are dropped: the one highest with them is named.
  await expect(tab.locator('[data-role="trunnion-fe-table"] tbody tr').nth(1).locator('td').last()).toHaveText('Du (Cu alike, signs dropped)');

  await tab.locator('[data-tk="trunnion.arm"]').fill('310');
  await expect(stale).toBeVisible();
  await expect(over).toHaveCount(0);
  await run();
  await expect(stale).toBeHidden(); // a new run is this case's own
  await expect(over).toBeVisible();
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
  // The leg alone serves the comparison and the fatigue screen, so no limit is asked for; one limit asks for the rest.
  await expect(tab.locator('[data-role="trunnion-weld"]')).toContainText('Not checked: the leg is typed');
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');
  await tab.locator('[data-tk="weld.normal"]').fill('40');
  await expect(tab.locator('[data-role="trunnion-weld"]')).toContainText('Input required: Weld shear stress limit, Weld combined stress limit');
  for (const [k, v] of [['normal', '40'], ['shear', '30'], ['equivalent', '45']]) await tab.locator(`[data-tk="weld.${k}"]`).fill(v);
  await expect(tab.locator('table[data-role="trunnion-weld"] tbody tr')).toHaveCount(3);

  // How much the weld matters (roadmap 1.3): both joints on one coarse mesh, side by side; new loads need no new solve.
  const joint = tab.locator('[data-slot="joint"]');
  await expect(joint.locator('[data-role="trunnion-joint-sketch"]')).toContainText('weld leg 6 mm');
  // The pad's thickness cleared to type another: no section drawn with NaN in it, and it comes back.
  const drawing = [];
  page.on('console', (m) => { if (/NaN/u.test(m.text())) drawing.push(m.text()); });
  await tab.locator('[data-tk="pad.thickness"]').fill('');
  await expect(joint.locator('[data-role="trunnion-joint-sketch"]')).toHaveCount(0);
  await tab.locator('[data-tk="pad.thickness"]').fill('13');
  await expect(joint.locator('[data-role="trunnion-joint-sketch"]')).toContainText('pad 13 mm');
  expect(drawing).toEqual([]);
  await tab.locator('[data-tk="weld.leg"]').fill('');
  await expect(joint.locator('[data-role="trunnion-joint-needs"]')).toContainText('Input required: Fillet weld leg');
  // The comparison waits too: for the leg, which the note above it asks for, and for whatever else is wrong.
  const compare = joint.getByRole('button', { name: 'Compare the two joints' });
  await expect(compare).toBeDisabled();
  await expect(joint.locator('[data-role="trunnion-joint-waits"]')).toBeHidden();
  await tab.locator('[data-tk="weld.leg"]').fill('6');
  await tab.locator('[data-tk="pad.width"]').fill('0');
  await expect(compare).toBeDisabled();
  await expect(joint.locator('[data-role="trunnion-joint-waits"]')).toContainText('The pad width and thickness must be more than 0');
  await tab.locator('[data-act="undo"]').click();
  await expect(compare).toBeEnabled();
  await joint.getByLabel('Then two finer meshes of each joint').uncheck();
  await joint.getByRole('button', { name: 'Compare the two joints' }).click();
  await expect(joint.locator('[data-role="trunnion-joint-status"]')).toContainText('Done in', { timeout: 100000 });
  await expect(joint.locator('[data-joint-row]')).toHaveCount(8);
  for (const key of ['inPlane', 'outOfPlane', 'torsion']) await expect(joint.locator(`[data-joint-row="k-${key}"] td`).last()).toContainText('−'); // the rigid leg is stiffer
  // Beside this trunnion the weld-line joint's toe cannot be read; the rigid weld's can, and the pad's edge in both.
  const weldRow = joint.locator('[data-joint-row="weld-around"] td');
  await expect(weldRow.nth(1)).toHaveText('—');
  await expect(weldRow.nth(3)).toHaveText(/^\d/u);
  await expect(joint.locator('[data-role="trunnion-joint-note"]')).toContainText('No hot spot at the weld for the weld-line joint');
  const toe = joint.locator('[data-joint-row="pad-along"] td').nth(1);
  const k = joint.locator('[data-joint-row="k-inPlane"] td').nth(1);
  const [toeBefore, kBefore] = [await toe.innerText(), await k.innerText()];
  await tab.locator('[data-tk="loads.FL"]').fill('16000');
  await expect(toe).not.toHaveText(toeBefore);
  await expect(k).toHaveText(kBefore);
  await expect(joint.locator('[data-role="trunnion-joint-stale"]')).toBeHidden();

  // Roadmap 3.2 (docs/FATIGUE.md section 9): the fatigue screen on that run's rigid weld, both sides of it; one mesh judges nothing.
  const fatigue = tab.locator('[data-role="trunnion-fatigue"]');
  await expect(fatigue.locator('[data-role="trunnion-fatigue-not-read"]')).toContainText('reads both sides of the weld');
  const spots = fatigue.locator('[data-role="trunnion-fatigue-table"] tbody tr');
  await expect(spots).toHaveCount(3);
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD"]')).toContainText('on the pipe');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD_TUBE"]')).toContainText('on the trunnion');
  for (const i of [0, 1, 2]) await expect(spots.nth(i)).toContainText('No verdict');
  await expect(fatigue.locator('[data-role="trunnion-fatigue-verdict"]')).toHaveAttribute('data-status', 'NO_VERDICT');
  // Its own class for one hot spot: FAT 100 on the trunnion's side, the others as chosen for the screen.
  const side = fatigue.locator('[data-fatigue-row="fatigue-WELD_TUBE"]');
  const at90 = await side.locator('td').nth(5).innerText();
  await side.locator('[data-fatigue="class:fatigue-WELD_TUBE"]').selectOption('FAT100');
  await expect(side.locator('td').nth(5)).not.toHaveText(at90);
  await side.locator('[data-fatigue="class:fatigue-WELD_TUBE"]').selectOption('');
  await expect(side.locator('td').nth(5)).toHaveText(at90);
  // Between two load states: a blank load is asked for; FC turned about gives about twice FC's range from zero (new loads need no new solve).
  const kept = {};
  for (const load of ['FA', 'FL', 'ML', 'MC', 'MT']) { kept[load] = await tab.locator(`[data-tk="loads.${load}"]`).inputValue(); await tab.locator(`[data-tk="loads.${load}"]`).fill('0'); }
  const fromZero = Number(await side.locator('td').nth(2).innerText());
  expect(fromZero).toBeGreaterThan(0);
  await fatigue.locator('[data-fatigue="mode"]').selectOption('STATES');
  await expect(fatigue.locator('[data-role="trunnion-fatigue-none"]')).toContainText('Input required: FA along the trunnion');
  const fc = await tab.locator('[data-tk="loads.FC"]').inputValue();
  for (const load of ['FA', 'FL', 'ML', 'MC', 'MT']) await fatigue.locator(`[data-fatigue="B.${load}"]`).fill('0');
  await fatigue.locator('[data-fatigue="B.FC"]').fill(String(-Number(fc)));
  await expect(side).toBeVisible();
  expect(Math.abs(Number(await side.locator('td').nth(2).innerText()) - 2 * fromZero)).toBeLessThan(0.11);
  await fatigue.locator('[data-fatigue="B.FC"]').fill(fc);
  await expect(side.locator('td').nth(2)).toHaveText('0.0'); // the same state twice: no range
  await fatigue.locator('[data-fatigue="mode"]').selectOption('ZERO');
  await fatigue.locator('[data-fatigue="gammaM"]').fill('0.5');
  await expect(fatigue.locator('[data-role="trunnion-fatigue-problems"]')).toContainText('γM must be 1 or more');
  await fatigue.locator('[data-fatigue="gammaM"]').fill('1');
  for (const [load, value] of Object.entries(kept)) await tab.locator(`[data-tk="loads.${load}"]`).fill(value);

  const jointPopup = page.waitForEvent('popup');
  await tab.locator('[data-act="printRecord"]').click();
  const jointRecord = await jointPopup;
  await expect(jointRecord.locator('[data-role="record-joint"]')).toBeVisible();
  await expect(jointRecord.locator('[data-role="trunnion-joint-table"] [data-joint-row]')).toHaveCount(8);
  await jointRecord.close();
  await tab.locator('[data-tk="weld.leg"]').fill('8');
  await expect(joint.locator('[data-role="trunnion-joint-stale"]')).toBeVisible();
  await expect(fatigue.locator('[data-role="trunnion-fatigue-none"]')).toContainText('inputs have changed');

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
  // Another size keeps the schedule by its name, with that size's wall.
  await pick('pipe.nps', '12');
  await expect(tab.locator('[data-tk="pipe.schedule"]')).toHaveValue('B36.10M:17.48');
  await expect(tab.locator('[data-tk="pipe.wall"]')).toHaveValue('17.48');
  await pick('pipe.nps', '10');
  await expect(tab.locator('[data-tk="pipe.wall"]')).toHaveValue('15.09');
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
