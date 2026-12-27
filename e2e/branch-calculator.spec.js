import { expect, test } from '@playwright/test';

// The Branch connection tab (src/app/branch/): loaded the first time it is shown; the CRF workbook's example
// (NPS 6 × NPS 4 at 45 degrees with a pad) with each input's source; the B31.3 304.3.3 steps and verdict; the i and k
// table; the limit lists; the FE refused at 45 degrees with its reason; at 90 degrees the shell FE on one coarse mesh,
// then out of date after a new geometry.
test('the branch connection tab: sources, reinforcement, factors, limits and the shell FE', async ({ page }) => {
  test.setTimeout(240000);
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-act="example"]')).toBeVisible();
  expect(requests.some((u) => /branch-panel/u.test(u)), 'the branch screen is not part of the first load').toBe(false);

  await page.locator('#empirical-tab-BRANCH').click();
  const tab = page.locator('[data-empirical-subview="BRANCH"]');
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('Adequate');
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('690.6'); // the workbook's A2 + A3 + A4
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('42.9'); // the workbook's A1
  await expect(tab.locator('[data-source="run.S"]')).toHaveText('Source: Example (CRF branch reinforcement workbook)');
  await expect(tab.locator('[data-bk="run.S"]')).toHaveValue('136.55'); // 19.8 ksi, whole in the case
  await expect(tab.locator('[data-bk="branch.S"]')).toHaveValue('136.55');
  await expect(tab.locator('[data-source="run.wall"]')).toHaveText('Source: ASME B36.10M, 2004, pipe dimension table (NPS 6, Sch 10)');
  await expect(tab.locator('[data-role="branch-steps"] tbody tr')).toHaveCount(11);
  await expect(tab.locator('[data-role="branch-sif"] tbody tr')).toHaveCount(3);
  await expect(tab.locator('[data-role="hand-limits"] li')).toHaveCount(5);
  await expect(tab.locator('[data-role="fe-limits"] li')).toHaveCount(7);

  // A typed value says so, and the verdict follows the input.
  await tab.locator('[data-bk="design.pressure"]').fill('20');
  await expect(tab.locator('[data-source="design.pressure"]')).toHaveText('Source: Typed');
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('Not adequate');

  // The shared page kit: the sketch shows the case's own numbers; a blank input is marked and named, not assumed.
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');
  await expect(tab.locator('[data-role="branch-sketch"]')).toContainText('run ⌀ 168.3 mm × 3.4 mm wall');
  await tab.locator('[data-bk="run.E"]').fill('');
  await expect(tab.locator('[data-source="run.E"]')).toHaveText('INPUT_REQUIRED');
  await expect(tab.locator('[data-bk="run.E"]')).toHaveAttribute('aria-invalid', 'true');
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: Run pipe: quality factor E');
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('Input required: Run pipe: quality factor E');
  await tab.locator('[data-act="reset"]').click();
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('690.6');

  // The engineering database: a size asks for its schedule, the schedule and material fill the wall and S, and an
  // override is marked; a new temperature gives the material's new S.
  const pick = (path, value) => tab.locator(`[data-bk="${path}"]`).selectOption(value);
  await expect(tab.locator('[data-bk="run.schedule"]')).toHaveValue('B36.10M:3.4');
  await pick('run.nps', '8');
  await expect(tab.locator('[data-bk="run.outsideDiameter"]')).toHaveValue('219.1');
  await expect(tab.locator('[data-source="run.wall"]')).toHaveText('INPUT_REQUIRED');
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: Run nominal wall');
  await pick('run.schedule', 'B36.10M:8.18');
  await expect(tab.locator('[data-bk="run.wall"]')).toHaveValue('8.18');
  await pick('run.grade', 'A106 Gr.B');
  await expect(tab.locator('[data-bk="run.S"]')).toHaveValue('137.9');
  await expect(tab.locator('[data-bk="branch.grade"]')).toHaveValue('A106 Gr.B'); // the branch's too, while the two are alike
  await expect(tab.locator('[data-bk="branch.S"]')).toHaveValue('137.9');
  await tab.locator('[data-bk="design.temperature"]').fill('371');
  await expect(tab.locator('[data-source="run.S"]')).toContainText('Source: ASME B31.3, 2022, Table A-1, p. 175, line 31 (A106 Gr.B, 16.7');
  await tab.locator('[data-bk="run.wall"]').fill('7');
  await expect(tab.locator('[data-source="run.wall"]')).toHaveText('Override: ASME B36.10M, 2004, pipe dimension table (NPS 8, Sch 40 / STD) gives 8.18 mm');
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given; 1 database value overridden.');
  // How the pipe is made fills E and W: A106 is only seamless, A312 is asked for.
  await expect(tab.locator('[data-bk="run.seam"]')).toHaveValue('SEAMLESS');
  await pick('run.grade', 'A312 TP316L');
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: Run pipe: quality factor E, Run pipe: weld strength reduction W, Branch pipe: quality factor E');
  await pick('run.seam', 'EFW-DOUBLE');
  await expect(tab.locator('[data-bk="run.E"]')).toHaveValue('0.85');
  await expect(tab.locator('[data-source="run.E"]')).toHaveText('Source: ASME B31.3, 2022, Table A-1B, p. 363 (A312, electric fusion welded, double butt seam)');
  await expect(tab.locator('[data-source="run.Y"]')).toContainText('Table 304.1.1, p. 23');
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given; 1 database value overridden.');
  await tab.locator('[data-act="reset"]').click();

  // The record: every step with its source, printed from its own window or downloaded.
  const popupPromise = page.waitForEvent('popup');
  await tab.locator('[data-act="printRecord"]').click();
  const popup = await popupPromise;
  await expect(popup.locator('h1')).toHaveText('Branch connection: calculation record');
  await expect(popup.locator('[data-role="record-steps"] tr')).toHaveCount(15);
  await expect(popup.locator('[data-role="record-verdict"]')).toContainText('690.6');
  await expect(popup.locator('[data-role="record-utilisation"] li')).toHaveAttribute('data-state', 'pass');
  await popup.close();
  const downloadPromise = page.waitForEvent('download');
  await tab.locator('[data-act="downloadRecord"]').click();
  expect((await downloadPromise).suggestedFilename()).toBe('branch-on-a-run-pipe-branch-record.html');

  // The FE needs a square branch.
  await tab.locator('[data-act="reset"]').click();
  await tab.getByLabel('Then two finer meshes, to judge whether each number has converged').uncheck();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('90 degrees');

  await tab.locator('[data-bk="design.angle"]').fill('90');
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="branch-fe-table"] tbody tr')).toHaveCount(3);
  // Fatigue (docs/BRANCH.md section 6): the main run, which has no weld, never gives a fatigue number.
  await tab.locator('[data-role="branch-fatigue"] [data-fatigue="cycles"]').fill('100000');
  const noFatigue = tab.locator('[data-role="branch-fatigue-none"]');
  const fatigueMoments = tab.locator('[data-role="branch-fatigue-per-unit"] tbody tr');
  await expect(noFatigue).toContainText('it needs the run with the rigid weld');
  await expect(fatigueMoments).toHaveCount(0);
  await expect(tab.locator('[data-role="branch-fatigue-not-read"]')).toContainText('any torsion in it gets no "Fits"');

  // How much the weld matters: both joints on one coarse mesh, side by side; then in the record.
  const joint = tab.locator('[data-slot="joint"]');
  await expect(joint.locator('[data-role="branch-joint-sketch"]')).toContainText('weld leg 3.02 mm');
  await joint.getByLabel('Then two finer meshes of each joint').uncheck();
  await joint.getByRole('button', { name: 'Compare the two joints' }).click();
  await expect(joint.locator('[data-role="branch-joint-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(joint.locator('[data-joint-row]')).toHaveCount(9);
  // The fatigue screen now has the rigid weld's run; on one mesh no hot spot is judged, so no moment gets a range.
  await expect(noFatigue).toHaveCount(0);
  await expect(fatigueMoments).toHaveCount(3);
  for (const i of [0, 1, 2]) await expect(fatigueMoments.nth(i)).toContainText('No verdict');
  await expect(fatigueMoments.nth(2)).toContainText('No verdict: under torsion this screen reads up to 11 % low');
  // Between two moment states: a blank is asked for; then one table of hot spots.
  const fatigue = tab.locator('[data-role="branch-fatigue"]');
  await fatigue.locator('[data-fatigue="mode"]').selectOption('STATES');
  await expect(noFatigue).toContainText('Input required: In-plane moment, state A');
  for (const s of ['A', 'B']) for (const m of ['ML', 'MC', 'MT']) await fatigue.locator(`[data-fatigue="${s}.${m}"]`).fill(s === 'A' && m === 'MC' ? '1' : '0');
  await expect(fatigue.locator('[data-role="branch-fatigue-table"] tbody tr')).toHaveCount(3);
  await expect(fatigue.locator('[data-fatigue="B.MT"]')).toBeFocused(); // still the field typed in last
  // Torsion between the two states gets no pass, with the reason; the same torsion in both holds nothing.
  const fatigueVerdict = fatigue.locator('[data-role="branch-fatigue-verdict"]');
  await expect(fatigueVerdict).not.toContainText('under torsion');
  await fatigue.locator('[data-fatigue="A.MT"]').fill('0.5');
  await expect(fatigueVerdict).toContainText('No fatigue verdict: under torsion this screen reads up to 11 % low');
  await fatigue.locator('[data-fatigue="B.MT"]').fill('0.5');
  await expect(fatigueVerdict).not.toContainText('under torsion');
  await fatigue.locator('[data-fatigue="mode"]').selectOption('ZERO');
  await expect(fatigueMoments).toHaveCount(3);
  for (const key of ['inPlane', 'outOfPlane', 'torsion']) await expect(joint.locator(`[data-joint-row="k-${key}"] td`).last()).toContainText('−'); // the rigid leg is stiffer
  const jointPopup = page.waitForEvent('popup');
  await tab.locator('[data-act="printRecord"]').click();
  const jointRecord = await jointPopup;
  await expect(jointRecord.locator('[data-role="record-steps"] tr')).toHaveCount(19);
  await expect(jointRecord.locator('[data-role="record-joint"]')).toBeVisible();
  await jointRecord.close();
  await tab.locator('[data-bk="branch.wall"]').fill('6.02');
  await expect(joint.locator('[data-role="branch-joint-stale"]')).toBeVisible();
  await expect(noFatigue).toContainText('inputs have changed');
  await tab.locator('[data-bk="branch.wall"]').fill('3.05');
  await expect(joint.locator('[data-role="branch-joint-stale"]')).toBeHidden();
  await expect(tab.locator('[data-role="branch-fe-stale"]')).toBeHidden();
  // C with a pad: at the weld line, and the page says so. Without one: where EPRI TR-110996 reads its own.
  await expect(tab.locator('[data-role="branch-fe-note"]')).toContainText('no point for a pad');
  await tab.locator('[data-bk="pad.on"]').uncheck();
  await expect(tab.locator('[data-role="branch-fe-stale"]')).toBeVisible();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="branch-fe-note"]')).toContainText('where that report reads its own');
  await expect(tab.locator('[data-role="branch-fe-stale"]')).toBeHidden(); // a new run is this case's own

  // A wall of half the diameter or more is no pipe: no areas and no factors (docs/TABS-2-TO-7-REVIEW.md).
  await tab.locator('[data-bk="run.wall"]').fill('100');
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('The run pipe cannot exist: its wall, 100 mm, is not less than half its outside diameter, 168.3 mm.');
  await expect(tab.locator('[data-role="branch-steps"]')).toHaveCount(0);
});
