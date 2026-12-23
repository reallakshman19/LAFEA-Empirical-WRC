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
  await expect(tab.locator('[data-source="run.outsideDiameter"]')).toHaveText('Source: Example (CRF branch reinforcement workbook)');
  await expect(tab.locator('[data-role="branch-steps"] tbody tr')).toHaveCount(11);
  await expect(tab.locator('[data-role="branch-sif"] tbody tr')).toHaveCount(3);
  await expect(tab.locator('[data-role="hand-limits"] li')).toHaveCount(5);
  await expect(tab.locator('[data-role="fe-limits"] li')).toHaveCount(7);

  // A typed value says so, and the verdict follows the input.
  await tab.locator('[data-bk="design.pressure"]').fill('20');
  await expect(tab.locator('[data-source="design.pressure"]')).toHaveText('Source: Typed');
  await expect(tab.locator('[data-role="branch-verdict"]')).toContainText('Not adequate');

  // The FE needs a square branch.
  await tab.locator('[data-act="reset"]').click();
  await tab.getByLabel('Then two finer meshes, to judge whether each number has converged').uncheck();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('90 degrees');

  await tab.locator('[data-bk="design.angle"]').fill('90');
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="branch-fe-table"] tbody tr')).toHaveCount(3);
  await expect(tab.locator('[data-role="branch-fe-stale"]')).toBeHidden();
  // C with a pad: at the weld line, and the page says so. Without one: where EPRI TR-110996 reads its own.
  await expect(tab.locator('[data-role="branch-fe-note"]')).toContainText('no point for a pad');
  await tab.locator('[data-bk="pad.on"]').uncheck();
  await expect(tab.locator('[data-role="branch-fe-stale"]')).toBeVisible();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="branch-fe-note"]')).toContainText('where that report reads its own');
});
