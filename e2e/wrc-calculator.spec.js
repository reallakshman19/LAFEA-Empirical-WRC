import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/index.html#EMPIRICAL');
});

test('Empirical tab opens on the WRC 537 calculator and reproduces the γ = 5 hand calc', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await expect(calc).toBeVisible();
  await calc.locator('[data-act="example"]').selectOption('GAMMA5_ORACLE');
  await expect(calc.locator('.wrc__gov strong')).toHaveText('72.67 MPa');
  await expect(calc.locator('.wrc__gov b')).toHaveText('Au');
  await expect(calc.locator('.wrc__tier')).toContainText('source-qualified');
});

test('interpolated γ is calculated and labelled; out-of-range γ is explained', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('CAESAR_GAMMA48');
  await expect(calc.locator('.wrc__tier')).toContainText('Interpolated γ');
  await expect(calc.locator('.wrc__gov b')).toHaveText('Du');

  await calc.locator('[data-k="shellThickness"]').fill('2');
  await expect(calc.locator('.wrc__tier')).toHaveText('Not calculated');
  await expect(calc.locator('.wrc__reasons')).toContainText('too thin');
});

test('inputs survive reload and the advanced EMP.1 workflow still mounts', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('250');
  await page.reload();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-k="attachmentOutsideDiameter"]')).toHaveValue('250');

  await page.locator('[data-empirical-nav="WORKFLOW"]').click();
  // Lazy-loaded on first open of the sub-tab.
  await expect(page.locator('[data-empirical-subview="WORKFLOW"]')).toContainText('EMP.1', { timeout: 60000 });
  // The workbench adds itself to the sub-tab: the "Loading LAFEA…" line must be gone.
  await expect(page.locator('[data-empirical-subview="WORKFLOW"] [data-role="lafea-loading"]')).toHaveCount(0);
});

test('the WRC calculator loads without the LAFEA workbench, which loads on first use', async ({ page }) => {
  const controllerRequests = [];
  page.on('request', (request) => {
    if (/standalone-controller/.test(request.url())) controllerRequests.push(request.url());
  });
  await page.goto('/index.html#EMPIRICAL');
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('GAMMA5_ORACLE');
  await expect(calc.locator('.wrc__gov strong')).toHaveText('72.67 MPa');
  expect(controllerRequests).toEqual([]);

  await page.locator('[data-app-nav="LAFEA"]').click();
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  await expect(page.locator('[data-role="lafea-example-bar"]')).toBeVisible();
  expect(controllerRequests.length).toBeGreaterThan(0);
});

test('a failed LAFEA load is explained and can be retried', async ({ page }) => {
  let block = true;
  await page.route(/standalone-controller/, (route) => (block ? route.abort() : route.continue()));
  await page.goto('/index.html#EMPIRICAL');
  await page.locator('[data-app-nav="LAFEA"]').click();
  const lafea = page.locator('[data-app-view="LAFEA"]');
  await expect(lafea.locator('[role="alert"]')).toContainText('Could not load LAFEA', { timeout: 30000 });
  // The WRC calculator is unaffected.
  await page.locator('[data-app-nav="EMPIRICAL"]').click();
  await expect(page.locator('[data-empirical-subview="WRC"]')).toBeVisible();

  block = false;
  await page.locator('[data-app-nav="LAFEA"]').click();
  await lafea.getByRole('button', { name: 'Try again' }).click();
  await expect(lafea.locator('[data-role="lafea-example-bar"]')).toBeVisible({ timeout: 60000 });
});

test('load cases, pressure and the allowables check', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('GAMMA5_ORACLE');
  await expect(calc.locator('[data-slot="check"]')).toBeEmpty();

  await calc.locator('[data-k="allowableS"]').fill('40');
  await expect(calc.locator('.wrc__check')).toContainText('PL + Pb + Q');
  await expect(calc.locator('[data-slot="check"] h3')).toContainText('PASS');
  await calc.locator('[data-k="bendingClass"]').selectOption('PB');
  await expect(calc.locator('[data-slot="check"] h3')).toContainText('FAIL');

  await calc.locator('[data-act="addCase"]').click();
  await calc.locator('[data-casename]').fill('Halved');
  for (const key of ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt']) {
    const input = calc.locator(`[data-load="${key}"]`);
    await input.fill(String(Number(await input.inputValue()) / 2));
  }
  await expect(calc.locator('.wrc__envelope tbody tr')).toHaveCount(2);
  await expect(calc.locator('.wrc__envelope tr.is-gov td').first()).toHaveText('Case 1');
  await expect(calc.locator('.wrc__gov strong')).toHaveText('36.34 MPa');

  await calc.locator('[data-k="designPressure"]').fill('1');
  await expect(calc.locator('.wrc__notes')).toContainText('not part of WRC 537');

  await page.reload();
  await expect(page.locator('.wrc__envelope tbody tr')).toHaveCount(2);
});

test('a reinforcing pad is checked at the attachment and at the pad edge', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('PAD_36IN');
  await expect(calc.locator('[data-slot="derived"] [data-location]')).toHaveCount(2);
  await expect(calc.locator('.wrc__points')).toHaveCount(2);
  await expect(calc.locator('.wrc__gov strong')).toHaveText('108.78 MPa');
  await expect(calc.locator('.wrc__gov b')).toHaveText('Cu');
  await expect(calc.locator('.wrc__gov')).toContainText('at the pad edge (shell only)');
  await expect(calc.locator('.wrc__notes')).toContainText('WRC 537 itself has no pad rule');
  await expect(calc.locator('[data-slot="feScope"]')).toContainText('checks the pad edge');

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('At the attachment (shell + pad)');
  expect(report).toContain('At the pad edge (shell only)');

  await calc.locator('[data-k="padThickness"]').fill('');
  await expect(calc.locator('.wrc__reasons')).toContainText('Pad thickness must be a positive number');
  await calc.locator('[data-k="padOutsideDiameter"]').fill('');
  await expect(calc.locator('.wrc__points')).toHaveCount(1);
  await expect(calc.locator('[data-slot="feScope"]')).toBeEmpty();
});

test('a trunnion is a round attachment with its own labels', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('TRUNNION_10IN');
  await expect(calc.locator('[data-k="attachmentType"]')).toHaveValue('TRUNNION');
  await expect(calc.locator('[data-k="trunnionConstruction"]')).toBeVisible();
  await expect(calc.locator('[data-k="attachmentOutsideDiameter"]')).toBeVisible();
  await expect(calc.locator('[data-k="attachmentWidth"]')).toBeHidden();
  await expect(calc.locator('.wrc__gov strong')).toHaveText('89.14 MPa');
  await expect(calc.locator('.wrc__notes')).toContainText('no solid/hollow selector');
  await expect(calc.locator('[data-slot="notes"]')).toContainText('not in the trunnion or its weld');
  await expect(calc.locator('[data-act="runFe"]')).toBeEnabled();

  // The same diameter as a nozzle gives the same stress; the construction choice is hidden again.
  await calc.locator('[data-k="attachmentType"]').selectOption('ROUND');
  await expect(calc.locator('.wrc__gov strong')).toHaveText('89.14 MPa');
  await expect(calc.locator('[data-k="trunnionConstruction"]')).toBeHidden();
});

test('a rectangular lug is solved with a β for each term, and its limits are explained', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('LUG_200X100');
  await expect(calc.locator('[data-k="attachmentType"]')).toHaveValue('RECTANGULAR');
  await expect(calc.locator('[data-k="attachmentOutsideDiameter"]')).toBeHidden();
  await expect(calc.locator('[data-k="attachmentWidth"]')).toBeVisible();
  await expect(calc.locator('.wrc__derived')).toContainText('β1/β2');
  await expect(calc.locator('.wrc__gov strong')).toHaveText('153.38 MPa');
  await expect(calc.locator('.wrc__gov b')).toHaveText('Au');
  await expect(calc.locator('.wrc__terms tbody tr')).toHaveCount(16);
  await expect(calc.locator('.wrc__spread')).toContainText('150.10–156.26 MPa');
  await expect(calc.locator('.wrc__spread--wide')).toHaveCount(0);
  await expect(calc.locator('.wrc__notes')).toContainText('gives each load and stress component its own β');
  await expect(calc.locator('[data-act="runFe"]')).toBeEnabled();
  await expect(calc.locator('[data-slot="feScope"]')).toContainText('stiff plate the size of the footprint');
  await expect(calc.locator('[data-slot="feScope"]')).not.toContainText('only stresses');

  await calc.locator('[data-load="Mt"]').fill('10');
  await expect(calc.locator('.wrc__reasons')).toContainText('no method for torsion');
  await expect(calc.locator('[data-slot="feScope"]')).toContainText('WRC 537 has no result for this lug (torsion Mt), so the FE model gives the only stresses here');
  await calc.locator('[data-load="Mt"]').fill('0');
  await calc.locator('[data-k="attachmentWidth"]').fill('25');
  await expect(calc.locator('.wrc__reasons')).toContainText('outside 0.25–4');

  await calc.locator('[data-k="attachmentType"]').selectOption('ROUND');
  await expect(calc.locator('[data-k="attachmentOutsideDiameter"]')).toBeVisible();
  await expect(calc.locator('.wrc__terms')).toHaveCount(0);
});

test('a lug WRC 537 refuses is solved by the shell FE model alone', async ({ page }) => {
  test.setTimeout(240000);
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('LUG_200X100');
  // A thin plate (β1/β2 0.14) with torsion: both outside WRC 537
  await calc.locator('[data-k="attachmentWidth"]').fill('28');
  await calc.locator('[data-load="Mt"]').fill('800');
  await expect(calc.locator('.wrc__reasons')).toContainText('outside 0.25–4');
  await expect(calc.locator('[data-slot="feScope"]')).toContainText('(torsion Mt; footprint β1/β2 outside 0.25–4)');
  await calc.locator('[data-act="runFe"]').click();
  const table = calc.locator('.wrc__fetable--only');
  await expect(table).toBeVisible({ timeout: 200000 });
  await expect(table.locator('thead')).not.toContainText('WRC');
  await expect(table.locator('caption')).toContainText('FE only: WRC 537 has no result for this lug');
  await expect(table.locator('caption')).toContainText('Highest of the 8 points: FE 225.70 at Au');
  await expect(calc.locator('.wrc__fepeak')).toContainText('Highest element value next to the footprint');
  await expect(calc.locator('.wrc__fepeak')).toContainText('at a corner');

  // The contour draws the footprint as a rectangle; pointing inside it says so
  const contour = calc.locator('.fe-contour');
  await expect(contour.locator('svg[data-surface]')).toHaveCount(2);
  const outside = contour.locator('svg[data-surface="u"]');
  await outside.scrollIntoViewIfNeeded();
  const centre = await outside.evaluate((svg) => {
    const p = new DOMPoint(0, 0).matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  });
  await page.mouse.move(centre.x, centre.y);
  await expect(contour.locator('[data-role="fe-contour-readout"]')).toContainText('Inside the attachment');

  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('Shell FE result (LAFEA shell solver)');
  expect(report).toContain('FE only: WRC 537 has no result for this attachment');
});

test('shell FE cross-check runs in the background and agrees on the governing point', async ({ page }) => {
  test.setTimeout(240000);
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('CAESAR_GAMMA48');
  await calc.locator('[data-act="runFe"]').click();
  await expect(calc.locator('[data-act="runFe"]')).toBeDisabled();
  await expect(calc.locator('.wrc__fetable')).toBeVisible({ timeout: 200000 });
  // All six loads go into the FE model (the CAESAR case has Vc, Vl and Mt too)
  await expect(calc.locator('.wrc__fetable caption')).toContainText('all six loads');
  // FE 2.30 with the round attachment's plug 10 walls thick (ROUND_FE_OPTIONS, 2026-12-23); 2.23 with 4 walls.
  await expect(calc.locator('.wrc__fetable caption')).toContainText('WRC 1.78 at Du, FE 2.30 at Du');

  // Roadmap 3.2: the fatigue screen from the same run's hot spots, judged on its own meshes; no second case is guessed.
  const fatigue = calc.locator('[data-role="wrc-fatigue"]');
  await expect(fatigue.locator('[data-fatigue-row]')).toHaveCount(2);
  await expect(fatigue).toContainText('its loads cycling together');
  await expect(fatigue.locator('[data-role="wrc-fatigue-not-read"]')).toContainText('No fatigue pass from this screen');
  await expect(fatigue.locator('[data-role="wrc-fatigue-verdict"]')).toHaveAttribute('data-status', 'NOT_ALL_READ');
  await expect(fatigue).toContainText('from 15 % low to 12 % high');
  await fatigue.locator('[data-fatigue="mode"]').selectOption('STATES');
  await expect(fatigue.locator('[data-role="wrc-fatigue-none"]')).toContainText('choose the second load state');
  await fatigue.locator('[data-fatigue="B.case"]').selectOption({ label: 'No load' });
  await expect(fatigue.locator('[data-fatigue-row]')).toHaveCount(2);
  // docs/FATIGUE.md section 10: solved with its weld it can be read on both sides; that needs the leg and the wall, which are asked for.
  await expect(fatigue.locator('[data-role="wrc-weld-needs"]')).toContainText('Fillet weld leg at the shell');
  await expect(fatigue.locator('[data-act="weldRun"]')).toHaveCount(0);

  // Stress-intensity contour: outside and inside surface plots, a legend, and a hover readout
  const contour = calc.locator('.fe-contour');
  await expect(contour.locator('svg[data-surface]')).toHaveCount(2);
  await expect(contour).toContainText('Stress intensity (MPa)');
  const readout = contour.locator('[data-role="fe-contour-readout"]');
  await expect(readout).toContainText('Point at a plot');
  const outside = contour.locator('svg[data-surface="u"]');
  await outside.scrollIntoViewIfNeeded();
  const target = await outside.evaluate((svg) => {
    // A point just outside the attachment, on the D side (s = 1.2·r0, x = 0)
    const r0 = Number(svg.querySelector('circle').getAttribute('r'));
    const m = svg.getScreenCTM();
    const p = new DOMPoint(1.2 * r0, 0).matrixTransform(m);
    return { x: p.x, y: p.y };
  });
  await page.mouse.move(target.x, target.y);
  await expect(readout).toContainText(/Outside surface: \d+\.\d\d MPa at s = \d+ mm, x = -?\d+ mm/);

  // Roadmap 1.2: the stress categories name their Table 5.6 row, need S, and take it without a new run.
  const categories = calc.locator('[data-role="stress-categories"]');
  await expect(categories.locator('[data-role="category-row"]')).toContainText('Any shell or head: near nozzle or other opening');
  await expect(categories.locator('[data-role="category-required"]')).toContainText('allowable stress S');
  await calc.locator('[data-k="allowableS"]').fill('138');
  await expect(categories).toHaveAttribute('data-status', 'CALCULATED');
  await expect(categories.locator('[data-role="category-table"] tbody tr')).toHaveCount(3);
  // 2.30 with the round attachment's plug 10 walls thick (ROUND_FE_OPTIONS, 2026-12-23): the FE maximum the table shows;
  // 2.23 with 4 walls, and 2.16 before the shell core's DISPLACEMENT rule (2026-12-22).
  await expect(categories.locator('[data-category="PLPBQ"]')).toContainText('2.30');
  await expect(categories.locator('[data-category="PLPBQ"]')).toContainText('414.00 3 S');
  await expect(categories.locator('[data-category="PLPBQ"]')).toContainText('Within');

  // The downloaded report carries the FE section and the contour while the run is current
  const [download] = await Promise.all([page.waitForEvent('download'), calc.locator('[data-act="download"]').click()]);
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('Shell FE cross-check (LAFEA shell solver)');
  expect(report).toContain('data-surface="l"');
  expect(report).toContain('Stress categories at the junction, from the FE');

  await calc.locator('[data-load="Ml"]').fill('40000');
  await expect(calc.locator('[data-slot="feResult"]')).toContainText('Inputs have changed');
  await expect(categories, 'no categories from a run of other loads').toHaveCount(0);

  // Roadmap 1.1: a coarser and a finer mesh then judge every number, which stays as it is.
  await expect(calc.locator('[data-role="convergence"] [data-convergence-plot]')).toHaveCount(13, { timeout: 200000 });
  await expect(calc.locator('.wrc__fetable tbody .cv-chip')).toHaveCount(8);
  await expect(calc.locator('.wrc__fetable tbody .cv-chip[data-verdict="NOT_JUDGED"]')).toHaveCount(0);
  await expect(calc.locator('.wrc__fetable caption')).toContainText('WRC 1.78 at Du, FE 2.30 at Du');
});

test('the calculator loads when its tab is first shown; a project saved or opened before then uses the saved vessel', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  const loaded = () => requests.some((url) => /wrc-panel/u.test(url));
  await page.goto('/index.html#STATUS');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'SHOE'); });
  await page.reload();
  const od = () => page.evaluate(async () => (await window.LafeaEmpApp.project.snapshot()).wrc.vessel.shell.shellOutsideDiameter);
  expect(await od(), 'the starting vessel').toBe(1000);
  await page.evaluate(async () => {
    const project = await window.LafeaEmpApp.project.snapshot();
    project.wrc.vessel.shell.shellOutsideDiameter = 1234;
    await window.LafeaEmpApp.project.apply(project);
  });
  expect(await od(), 'the opened vessel, before the screen has loaded').toBe(1234);
  expect(loaded(), 'neither saving nor opening a project loads the screen').toBe(false);

  await page.goto('/index.html#EMPIRICAL');
  await page.locator('#empirical-tab-WRC').click();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-k="shellOutsideDiameter"]')).toHaveValue('1234');
  await expect(page.locator('[data-role="wrc-loading"]')).toHaveCount(0);
  expect(loaded()).toBe(true);
});

test('a calculator that cannot be fetched says so, and Try again loads it', async ({ page }) => {
  await page.route(/wrc-panel/u, (route) => route.abort());
  await page.reload();
  const tab = page.locator('[data-empirical-subview="WRC"]');
  await expect(tab.getByRole('alert')).toContainText('Could not load the WRC 537 calculator');
  await page.unroute(/wrc-panel/u);
  await tab.getByRole('button', { name: 'Try again' }).click();
  await expect(tab.locator('[data-k="shellOutsideDiameter"]')).toHaveValue('1000');
});

test('the fatigue screen solves a nozzle with its own wall and weld, and reads both sides of it', async ({ page }) => {
  test.setTimeout(240000);
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const fatigue = calc.locator('[data-role="wrc-fatigue"]');
  // No cross-check is needed for it: the screen opens on its own.
  await calc.locator('[data-act="openFatigue"]').click();
  await expect(fatigue.locator('[data-role="wrc-fatigue-none"]')).toContainText('solve it with its weld above');
  await expect(calc.locator('[data-k="attachmentThickness"]')).toBeHidden();
  await calc.locator('[data-k="weldLeg"]').fill('8');
  await calc.locator('[data-k="attachmentThickness"]').fill('8');
  await fatigue.locator('[data-act="weldRun"]').click();
  await expect(fatigue.locator('[data-role="wrc-weld-state"]')).toContainText('Solving');
  await expect(fatigue.locator('[data-role="wrc-weld-state"]')).toContainText('Solved', { timeout: 200000 });
  await expect(fatigue.locator('[data-role="wrc-fatigue-not-read"]')).toContainText('reads both sides of the weld');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD"]')).toContainText('on the shell');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD_TUBE"]')).toContainText('on the nozzle');
  // The example has torsion: no pass, with the reason. Without it the hot spots are judged, on the same run.
  const verdict = fatigue.locator('[data-role="wrc-fatigue-verdict"]');
  await expect(verdict).toContainText('No fatigue verdict: under torsion');
  await calc.locator('[data-load="Mt"]').fill('0');
  await expect(verdict).not.toContainText('under torsion');
  await expect(fatigue.locator('[data-role="wrc-weld-state"]')).toContainText('Solved');
  // Another size makes the run out of date, and the screen no longer reads it.
  await calc.locator('[data-k="weldLeg"]').fill('9');
  await expect(fatigue.locator('[data-role="wrc-weld-state"]')).toContainText('sizes have changed');
  await expect(fatigue.locator('[data-role="wrc-fatigue-none"]')).toBeVisible();
});

test('the fatigue screen solves a lug with its weld, and gives a thick one\'s torsion no pass', async ({ page }) => {
  test.setTimeout(240000);
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const fatigue = calc.locator('[data-role="wrc-fatigue"]');
  await calc.locator('[data-act="example"]').selectOption('LUG_200X100');
  await calc.locator('[data-act="openFatigue"]').click();
  await expect(fatigue.locator('[data-role="wrc-weld-needs"]')).toContainText('Fillet weld leg at the shell');
  await calc.locator('[data-k="weldLeg"]').fill('8');
  await calc.locator('[data-load="Mt"]').fill('1000');
  await fatigue.locator('[data-act="weldRun"]').click();
  await expect(fatigue.locator('[data-role="wrc-weld-state"]')).toContainText('Solved', { timeout: 200000 });
  await expect(fatigue.locator('[data-role="wrc-fatigue-not-read"]')).toContainText('reads both sides of the weld');
  await expect(fatigue.locator('[data-fatigue-row="fatigue-WELD_TUBE"]')).toContainText('on the lug');
  const verdict = fatigue.locator('[data-role="wrc-fatigue-verdict"]');
  await expect(verdict).toContainText('under torsion the side of the lug itself reads up to');
  await calc.locator('[data-load="Mt"]').fill('0');
  await expect(verdict).not.toContainText('under torsion');
  await expect(fatigue.locator('[data-role="wrc-weld-state"]')).toContainText('Solved');
});
