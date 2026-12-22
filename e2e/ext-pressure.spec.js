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
  await expect(tab.locator('[data-source="pipe.outsideDiameter"]')).toHaveText('Source: Example (not from a workbook)');
  const theory = tab.locator('[data-role="theory-table"] tbody tr');
  await expect(theory).toHaveCount(2);
  await expect(theory.nth(0)).toContainText('1.325 MPa'); // Donnell, closed ends, 2 lobes
  await expect(theory.nth(1)).toContainText('0.512 MPa'); // Bresse
  await expect(tab.locator('[data-role="theory-limits"] li')).toHaveCount(4);
  await expect(tab.locator('[data-role="fe-limits"] li')).toHaveCount(5);

  await tab.locator('[data-ep="pipe.wall"]').fill('8');
  await expect(tab.locator('[data-source="pipe.wall"]')).toHaveText('Source: Typed');
  await tab.locator('[data-act="reset"]').click();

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
});

// The UG-28 code check on the same tab, apart from the FE: factor A from Table G at once; B asked for until typed or
// a material table in hand is picked; Pa against P; a head when typed in; Do/t beyond Table G from the recomputed
// Figure G, with a warning.
test('the pipe external pressure tab: the UG-28 code check by the chart method', async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await page.locator('#empirical-tab-EXTPRESSURE').click();
  const tab = page.locator('[data-empirical-subview="EXTPRESSURE"]');
  const shell = tab.locator('[data-role="ug28-shell-table"]');
  await expect(shell).toContainText('2.574e-4'); // A, Table G, Do/t 96.06, L/Do 4.918
  await expect(shell).toContainText('Table G');
  await expect(tab.locator('[data-role="ug28-shell-needs-b"]')).toContainText('Factor B is needed');
  await expect(tab.locator('[data-role="ug28-limits"] li')).toHaveCount(6);
  await expect(tab.locator('[data-role="ug28-limits"]')).toContainText('the owner judged the numeric data public domain');

  await tab.locator('[data-ep="ug28.B"]').fill('50');
  await expect(tab.locator('[data-source="ug28.B"]')).toHaveText('Source: Typed');
  await expect(shell).toContainText('0.6940 MPa'); // 4·50 / 3(610/6.35)
  await expect(tab.locator('[data-role="ug28-shell-verdict"]')).toContainText('acceptable by UG-28');

  await tab.locator('[data-ep="ug28.chart"]').selectOption('HA-5');
  await tab.locator('[data-ep="ug28.temperature"]').fill('45');
  await tab.locator('[data-ep="ug28.headRo"]').fill('448.45');
  await tab.locator('[data-ep="ug28.headT"]').fill('5');
  const head = tab.locator('[data-role="ug28-head-table"]');
  await expect(head).toContainText('1.394e-3'); // A = 0.125 / 89.69 (Bentley KB0048623)
  await expect(head).toContainText('128.55 MPa'); // B, HA-5 at 45 °C (Bentley: 129.3957)
  await expect(head).toContainText('1.4332 MPa'); // Pa (Bentley: 1.4427)

  // Do/t 203, L/Do 4.9: in the Do/t 200 row's gap, so the anchored recomputed Figure G, with its warning
  // (the owner's choice, 2026-12-20; docs/EXTERNAL-PRESSURE-MORE.md).
  await tab.locator('[data-ep="pipe.wall"]').fill('3');
  await expect(tab.locator('[data-role="ug28-shell-warning"]')).toContainText('not read from Table G');
  await expect(tab.locator('[data-role="ug28-shell-table"]')).toContainText('Figure G recomputed');
});
