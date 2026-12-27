import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// The Pipe external pressure tab (src/app/extpressure/): loaded the first time it is shown; the example with each
// input's source; Bresse and Donnell at once; the shell FE's linear buckling on one coarse mesh beside them, with the
// lobes tried and the buckled shape; out of date after an input changes.
test('the pipe external pressure tab: sources, theory, and linear buckling by shell FE', async ({ page }) => {
  test.setTimeout(180000);
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-act="example"]')).toBeVisible();
  expect(requests.some((u) => /extpressure-panel/u.test(u)), 'the external pressure screen is not part of the first load').toBe(false);

  await page.locator('#empirical-tab-EXTPRESSURE').click();
  const tab = page.locator('[data-empirical-subview="EXTPRESSURE"]');
  await expect(tab.locator('[data-role="extpressure-summary"]')).toContainText('Donnell, 2 lobes');
  await expect(tab.locator('[data-source="pipe.outsideDiameter"]')).toHaveText('Source: ASME B36.10M, 2004, pipe dimension table (NPS 24)');
  await expect(tab.locator('[data-source="rings.spacing"]')).toHaveText('Source: Example (not from a workbook)');
  await expect(tab.locator('[data-role="extpressure-sketch"]')).toContainText('L 3000 mm between the rings');
  await expect(tab.locator('[data-ep="pipe.millTolerance"]')).toHaveValue('12.5');
  await expect(tab.locator('[data-source="pipe.millTolerance"]')).toHaveText('Source: Example (not from a workbook)');
  const theory = tab.locator('[data-role="theory-table"] tbody tr');
  await expect(theory).toHaveCount(2);
  await expect(theory.nth(0)).toContainText('1.014 MPa'); // Donnell, closed ends, 2 lobes, on 6.35 mm less 12.5 %
  await expect(theory.nth(1)).toContainText('0.341 MPa'); // Bresse
  await expect(tab.locator('[data-role="theory-limits"] li')).toHaveCount(4);
  await expect(tab.locator('[data-role="fe-limits"] li')).toHaveCount(5);

  await tab.locator('[data-ep="pipe.wall"]').fill('8');
  await expect(tab.locator('[data-source="pipe.wall"]')).toHaveText('Override: ASME B36.10M, 2004, pipe dimension table (NPS 24, Sch 10) gives 6.35 mm');
  // A new size: the diameter from the database, the wall asked for until a schedule fills it; a blank is never 0.
  await tab.locator('[data-ep="pipe.nps"]').selectOption('12');
  await expect(tab.locator('[data-ep="pipe.outsideDiameter"]')).toHaveValue('323.8');
  await expect(tab.locator('[data-role="extpressure-summary"]')).toContainText('Input required: Pipe nominal wall.');
  await tab.locator('[data-ep="pipe.schedule"]').selectOption('B36.10M:9.53');
  await expect(tab.locator('[data-ep="pipe.wall"]')).toHaveValue('9.53');
  await tab.locator('[data-ep="pipe.corrosionAllowance"]').fill('');
  await expect(tab.locator('[data-role="ug28-problems"]')).toContainText('Input required: Corrosion allowance.');
  await tab.locator('[data-act="reset"]').click();

  // A material fills E and Poisson's ratio from II-D 2023 at the design temperature; the example's own E stays until then.
  await expect(tab.locator('[data-ep="material.E"]')).toHaveValue('200000');
  await tab.locator('[data-ep="material.composition"]').selectOption('18Cr–8Ni');
  await tab.locator('[data-ep="ug28.temperature"]').fill('200');
  await expect(tab.locator('[data-ep="material.E"]')).toHaveValue('183000');
  await expect(tab.locator('[data-ep="material.nu"]')).toHaveValue('0.31');
  await expect(tab.locator('[data-source="material.E"]')).toHaveText('Source: ASME BPVC II-D (metric), 2023, Table TM-1, p. 1148 (Material Group G, 200 °C)');
  await tab.locator('[data-act="reset"]').click();

  // The FE's button waits for a blank and for a wall that cannot be.
  await expect(tab.locator('[data-role="extpressure-fe-needs"]')).toBeHidden();
  for (const [value, words] of [['', 'Input required: '], ['350', 'the wall less than half the diameter']]) {
    await tab.locator('[data-ep="pipe.wall"]').fill(value);
    await expect(tab.getByRole('button', { name: 'Run the shell FE' })).toBeDisabled();
    await expect(tab.locator('[data-role="extpressure-fe-needs"]')).toContainText(words);
  }
  await tab.locator('[data-act="undo"]').click(); // both were typed in the one box: one step
  await expect(tab.getByRole('button', { name: 'Run the shell FE' })).toBeEnabled();

  // The shell FE, one coarse mesh.
  await tab.getByLabel('Then two finer meshes, to judge whether each number has converged').uncheck();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="extpressure-fe-status"]')).toContainText('Done in', { timeout: 150000 });
  const fe = tab.locator('[data-role="extpressure-fe-table"] tbody tr');
  await expect(fe).toHaveCount(3);
  await expect(fe.nth(0)).toContainText('MPa');
  // One mesh: the number is shown as not judged, never as converged (roadmap 1.1).
  await expect(fe.nth(0).locator('.cv-chip')).toHaveAttribute('data-verdict', 'NOT_JUDGED');
  await expect(tab.locator('[data-role="convergence-waiting"]')).toContainText('it needs three meshes');
  await expect(tab.locator('[data-role="extpressure-fe-tried"]')).toContainText('Lobes tried');
  await expect(tab.locator('[data-role="extpressure-mode"]')).toBeVisible();
  await expect(tab.locator('[data-role="extpressure-fe-stale"]')).toBeHidden();

  await tab.locator('[data-ep="rings.spacing"]').fill('2500');
  await expect(tab.locator('[data-role="extpressure-fe-stale"]')).toBeVisible();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="extpressure-fe-status"]')).toContainText('Done in', { timeout: 150000 });
  await expect(tab.locator('[data-role="extpressure-fe-stale"]')).toBeHidden(); // a new run is this case's own
});

// The UG-28 code check on the same tab, apart from the FE: factor A from Table G at once; B asked for until typed or
// a material table in hand is picked; Pa against P; a head when typed in; Do/t beyond Table G from the recomputed
// Figure G, with a warning.
test('the pipe external pressure tab: the UG-28 code check by the chart method', async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  // At 1440 px every one of the eight tabs is in view, with nothing to scroll sideways.
  const strip = page.getByRole('tablist', { name: 'Empirical views' });
  await expect(strip.getByRole('tab')).toHaveCount(8);
  expect(await strip.evaluate((s) => [...s.children].every((t) => t.getBoundingClientRect().right <= s.getBoundingClientRect().right + 0.5) && s.scrollWidth <= s.clientWidth)).toBe(true);
  await page.locator('#empirical-tab-EXTPRESSURE').click();
  const tab = page.locator('[data-empirical-subview="EXTPRESSURE"]');
  const shell = tab.locator('[data-role="ug28-shell-table"]');
  await expect(shell).toContainText('2.119e-4'); // A, Table G, Do/t 109.79, L/Do 4.918
  await expect(shell).toContainText('Table G');
  await expect(tab.locator('[data-role="ug28-shell-needs-b"]')).toContainText('Factor B is needed');
  // The tab opens without an error: B is asked for beside factor A, and as a required input once a material is chosen.
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');
  await tab.locator('[data-ep="material.composition"]').selectOption('Carbon steel, C ≤ 0.30%');
  await expect(tab.locator('[data-ep="ug28.chart"]')).toHaveValue('CS-2');
  for (const path of ['ug28.B', 'ug28.headB']) await expect(tab.locator(`[data-ep="${path}"]`)).toBeHidden(); // not used with a table
  await expect(tab.locator('[data-source="ug28.chart"]')).toContainText('yield of 207 MPa (30 ksi) or more');
  await expect(tab.locator('[data-role="ug28-shell-verdict"]')).toBeVisible();
  await tab.locator('[data-ep="material.composition"]').selectOption('18Cr–8Ni');
  await expect(tab.locator('[data-ep="ug28.chart"]')).toHaveValue('typed');
  await expect(tab.locator('[data-ep="ug28.B"]')).toBeVisible();
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: Pipe: factor B, typed');
  await tab.locator('[data-act="reset"]').click();
  await expect(tab.locator('[data-role="ug28-limits"] li')).toHaveCount(6);
  await expect(tab.locator('[data-role="ug28-limits"]')).toContainText('the owner judged the numeric data public domain');

  await tab.locator('[data-ep="ug28.B"]').fill('50');
  await expect(tab.locator('[data-source="ug28.B"]')).toHaveText('Source: Typed');
  await expect(shell).toContainText('0.6072 MPa'); // 4·50 / 3(610/5.556)
  await expect(tab.locator('[data-role="ug28-shell-verdict"]')).toContainText('acceptable by UG-28');

  await tab.locator('[data-ep="ug28.chart"]').selectOption('HA-5');
  await tab.locator('[data-ep="ug28.temperature"]').fill('45');
  await tab.locator('[data-ep="ug28.headRo"]').fill('448.45');
  await tab.locator('[data-ep="ug28.headT"]').fill('5');
  const head = tab.locator('[data-role="ug28-head-table"]');
  await expect(head).toContainText('1.394e-3'); // A = 0.125 / 89.69 (Bentley KB0048623)
  await expect(head).toContainText('128.55 MPa'); // B, HA-5 at 45 °C (Bentley: 129.3957)
  await expect(head).toContainText('1.4332 MPa'); // Pa (Bentley: 1.4427)

  // The record: the same numbers, each input's source, and no page error.
  const [download] = await Promise.all([page.waitForEvent('download'), tab.locator('[data-act="downloadRecord"]').click()]);
  expect(download.suggestedFilename()).toBe('pipe-under-external-pressure-external-pressure-record.html');
  const record = readFileSync(await download.path(), 'utf8');
  for (const text of ['1.4332 MPa', 'Table HA-5', 'pipe dimension table (NPS 24, Sch 10)', 'record-cone-unused']) expect(record).toContain(text);

  // Do/t 232, L/Do 4.9: in the Do/t 200 row's gap, so the anchored recomputed Figure G, with its warning
  // (the owner's choice, 2026-12-20; docs/EXTERNAL-PRESSURE-MORE.md).
  await tab.locator('[data-ep="pipe.wall"]').fill('3');
  await expect(tab.locator('[data-role="ug28-shell-warning"]')).toContainText('not read from Table G');
  await expect(tab.locator('[data-role="ug28-shell-table"]')).toContainText('Figure G recomputed');
});

// The start's mill tolerance is 12.5 % (the owner, 2026-12-27); a case this browser saved before keeps its 0 % and its results. A wall
// typed in metres is warned about beside the results, which are not changed, and in the record.
test('the pipe external pressure tab: a case saved at 0 % mill tolerance, and walls typed in metres', async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC');
    localStorage.setItem('lafea-emp-app/ext-pressure/case', JSON.stringify({ version: 2, title: 'Saved before', pipe: { nps: '24', schedule: 'B36.10M:6.35', outsideDiameter: 610, wall: 6.35, corrosionAllowance: 0, millTolerance: 0 }, rings: { spacing: 3000, endLoad: true }, material: { composition: '', E: 200000, nu: 0.3 } }));
  });
  await page.reload();
  await page.locator('#empirical-tab-EXTPRESSURE').click();
  const tab = page.locator('[data-empirical-subview="EXTPRESSURE"]');
  const theory = tab.locator('[data-role="theory-table"] tbody tr');
  await expect(tab.locator('[data-ep="pipe.millTolerance"]')).toHaveValue('0');
  await expect(tab.locator('[data-source="pipe.millTolerance"]')).toHaveText('Source: Typed, or the start before 27 December 2026 (0 %)');
  await expect(theory.nth(0)).toContainText('1.325 MPa');
  await expect(theory.nth(1)).toContainText('0.512 MPa');
  await expect(tab.locator('[data-role="ug28-shell-table"]')).toContainText('2.574e-4');
  await tab.locator('[data-act="reset"]').click();
  await expect(tab.locator('[data-ep="pipe.millTolerance"]')).toHaveValue('12.5');
  await expect(theory.nth(0)).toContainText('1.014 MPa');

  const warning = tab.locator('[data-role="extpressure-size-warning"]');
  await expect(warning).toHaveCount(0);
  await tab.locator('[data-ep="pipe.wall"]').fill('0.00635');
  await expect(warning).toContainText('Was it typed in metres? The results below are for the wall as typed.');
  await expect(warning).toBeVisible();
  await expect(theory.nth(0)).toContainText('0.000 MPa');
  const [download] = await Promise.all([page.waitForEvent('download'), tab.locator('[data-act="downloadRecord"]').click()]);
  expect(readFileSync(await download.path(), 'utf8')).toContain('data-role="record-size-warning"');
  await tab.locator('[data-ep="pipe.wall"]').fill('6.35');
  await expect(warning).toHaveCount(0);

  // The optional head's own wall: the same, beside the head's result.
  const headWarning = tab.locator('[data-role="extpressure-head-size-warning"]');
  await tab.locator('[data-ep="material.composition"]').selectOption('Carbon steel, C ≤ 0.30%');
  await tab.locator('[data-ep="ug28.headRo"]').fill('448.45');
  await tab.locator('[data-ep="ug28.headT"]').fill('5');
  await expect(tab.locator('[data-role="ug28-head-verdict"]')).toContainText('acceptable by UG-28');
  await expect(headWarning).toHaveCount(0);
  await tab.locator('[data-ep="ug28.headT"]').fill('0.005');
  await expect(headWarning).toBeVisible();
  await expect(headWarning).toContainText('Was it typed in metres?');
  await expect(tab.locator('[data-role="ug28-head-verdict"]')).toContainText('not acceptable by UG-28');
  await expect(warning).toHaveCount(0);
});

// Lengths typed in metres (docs/EXTERNAL-PRESSURE.md): each part of the tab warns beside its own results, which stay as they are.
test('the pipe external pressure tab: lengths typed in metres', async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await page.locator('#empirical-tab-EXTPRESSURE').click();
  const tab = page.locator('[data-empirical-subview="EXTPRESSURE"]');
  const fill = (path, value) => tab.locator(`[data-ep="${path}"]`).fill(value);
  const warning = (part) => tab.locator(`[data-role="extpressure-${part}-metres"]`);
  await tab.locator('[data-ep="material.composition"]').selectOption('Carbon steel, C ≤ 0.30%');
  await expect(tab.locator('[data-role="ug28-shell-table"]')).toContainText('0.2545 MPa');
  for (const part of ['pipe', 'head', 'stays', 'cone']) await expect(warning(part)).toHaveCount(0);

  await fill('rings.spacing', '3');
  await expect(warning('pipe')).toBeVisible();
  await expect(warning('pipe')).toContainText('Check the length between the rings: 3 mm is less than a twentieth of the outside diameter, 610 mm. Was it typed in metres?');
  await expect(tab.locator('[data-role="ug28-shell-table"]')).toContainText('1.4695 MPa'); // as typed
  await fill('pipe.corrosionAllowance', '0.0015');
  await expect(warning('pipe')).toContainText('Check the corrosion allowance: 0.0015 mm');
  await fill('rings.spacing', '3000');
  await fill('pipe.corrosionAllowance', '1.5');
  await expect(warning('pipe')).toHaveCount(0);

  await fill('ug28.headT', '5');
  await fill('ug28.headRo', '0.44845');
  await expect(warning('head')).toContainText('Check the head\'s outside radius: 0.4485 mm is less than three of its walls');
  await fill('ug28.headRo', '448.45');
  await expect(warning('head')).toHaveCount(0);

  await tab.locator('[data-role="stayed-plate"] > summary').click();
  await fill('stays.p', '0.1524');
  await expect(warning('stays')).toBeVisible();
  await expect(warning('stays')).toContainText('Check the maximum pitch: 0.1524 mm');
  await expect(tab.locator('[data-role="stays-plate-verdict"]')).toContainText('acceptable by UG-47');
  await tab.locator('[data-role="cone-junction"] > summary').click();
  await fill('cone.Ds', '1.28905');
  await expect(warning('cone')).toBeVisible();
  await expect(warning('cone')).toContainText('Check the small end\'s outside diameter: 1.289 mm');

  const [download] = await Promise.all([page.waitForEvent('download'), tab.locator('[data-act="downloadRecord"]').click()]);
  const record = readFileSync(await download.path(), 'utf8');
  for (const part of ['stays', 'cone']) expect(record).toContain(`data-role="record-${part}-metres"`);
  expect(record).not.toContain('data-role="record-pipe-metres"');
});
