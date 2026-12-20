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
  await tab.getByLabel('Then a finer mesh, with the change').uncheck();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="extpressure-fe-status"]')).toContainText('Done in', { timeout: 150000 });
  const fe = tab.locator('[data-role="extpressure-fe-table"] tbody tr');
  await expect(fe).toHaveCount(3);
  await expect(fe.nth(0)).toContainText('MPa');
  await expect(tab.locator('[data-role="extpressure-fe-tried"]')).toContainText('Lobes tried');
  await expect(tab.locator('[data-role="extpressure-mode"]')).toBeVisible();
  await expect(tab.locator('[data-role="extpressure-fe-stale"]')).toBeHidden();

  await tab.locator('[data-ep="rings.spacing"]').fill('2500');
  await expect(tab.locator('[data-role="extpressure-fe-stale"]')).toBeVisible();
});
