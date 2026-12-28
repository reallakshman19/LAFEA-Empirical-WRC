import { expect, test } from '@playwright/test';

// The Bare pipe tab (src/app/barepipe/): loaded the first time it is shown; the CRF workbook's example with each
// input's source; the check by shell theory (53.3 MPa, passes) with the limits in use; the workbook's 8.16 MPa and the Kellogg line beside it;
// the three limit lists; a new size filled from the database; the shell FE on one coarse mesh, and out of date after a new input.
test('the bare pipe tab: sources, hand check, shell theory, limits and the shell FE', async ({ page }) => {
  test.setTimeout(240000);
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-act="example"]')).toBeVisible();
  expect(requests.some((u) => /barepipe-panel/u.test(u)), 'the bare pipe screen is not part of the first load').toBe(false);

  await page.locator('#empirical-tab-BAREPIPE').click();
  const tab = page.locator('[data-empirical-subview="BAREPIPE"]');
  await expect(tab.locator('[data-role="barepipe-verdict"]')).toContainText('Passes');
  await expect(tab.locator('[data-role="barepipe-verdict"]')).toContainText('shell theory gives 53.3 MPa at the bearing\'s centre (outside) against 0.67 × Sh = 92.46 MPa (ratio 0.58). The workbook\'s figure for comparison: S 8.16 MPa');
  await expect(tab.locator('[data-role="limit-table"] tbody tr')).toHaveCount(3);
  await expect(tab.locator('[data-source="pipe.outsideRadius"]')).toHaveText('Source: ASME B36.10M, 2004, pipe dimension table (NPS 4, half the outside diameter)');
  await expect(tab.locator('[data-source="design.Sh"]')).toHaveText('Source: Example (CRF bare pipe workbook)');
  const hand = tab.locator('[data-role="hand-table"] tbody tr');
  await expect(hand).toHaveCount(2);
  await expect(hand.nth(0)).toContainText('8.16');
  await expect(hand.nth(1)).toContainText('12.24');
  await expect(tab.locator('[data-role="shell-table"] tbody tr').first()).toContainText('53.3');
  await expect(tab.locator('[data-role="hand-limits"] li')).toHaveCount(7);
  await expect(tab.locator('[data-role="shell-limits"] li')).toHaveCount(5);
  await expect(tab.locator('[data-role="fe-limits"] li')).toHaveCount(6);

  // A new size: R from the database, W from the workbook's table, and the wall asked for until a schedule fills it.
  await tab.locator('[data-bp="pipe.nps"]').selectOption('12');
  await expect(tab.locator('[data-bp="pipe.outsideRadius"]')).toHaveValue('161.9');
  await expect(tab.locator('[data-source="bearing.width"]')).toHaveText('Source: The CRF workbook\'s table for this size');
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: Pipe nominal wall');
  await tab.locator('[data-bp="pipe.schedule"]').selectOption('B36.10M:9.53');
  await expect(tab.locator('[data-source="pipe.wall"]')).toHaveText('Source: ASME B36.10M, 2004, pipe dimension table (NPS 12, STD)');
  // The wall typed in metres is warned about, not refused.
  await expect(tab.locator('[data-role="barepipe-size-warning"]')).toHaveCount(0);
  await tab.locator('[data-bp="pipe.wall"]').fill('0.00953');
  await expect(tab.locator('[data-role="barepipe-size-warning"]')).toContainText('Was it typed in metres?');
  await tab.locator('[data-bp="pipe.wall"]').fill('9.53');
  await expect(tab.locator('[data-role="barepipe-size-warning"]')).toHaveCount(0);
  await tab.locator('[data-bp="design.temperature"]').fill('200');
  await tab.locator('[data-bp="pipe.grade"]').selectOption('A106 Gr.B');
  await expect(tab.locator('[data-bp="design.Sh"]')).toHaveValue('137.26');
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');

  // With a pad shell theory does not apply: no verdict.
  await tab.locator('[data-act="reset"]').click();
  await tab.locator('[data-bp="pad.on"]').check();
  await expect(tab.locator('[data-role="barepipe-verdict"]')).toContainText('No verdict.');

  // The shell FE, one coarse mesh, on the example.
  await tab.locator('[data-act="reset"]').click();
  await tab.getByLabel('Then two finer meshes, to judge whether each number has converged').uncheck();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="barepipe-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="barepipe-fe-table"] tbody tr')).toHaveCount(1);
  await expect(tab.locator('[data-role="barepipe-fe-table"] tbody tr').first()).toContainText('52.2');
  await expect(tab.locator('[data-role="barepipe-fe-stale"]')).toBeHidden();
  await tab.locator('[data-bp="bearing.length"]').fill('120');
  await expect(tab.locator('[data-role="barepipe-fe-stale"]')).toBeVisible();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="barepipe-fe-status"]')).toContainText('Done in', { timeout: 200000 });
  await expect(tab.locator('[data-role="barepipe-fe-stale"]')).toBeHidden(); // a new run is this case's own
});

// The reviews' T4-05 (docs/TABS-2-TO-7-REVIEW.md): the FE's convergence table lost its last column, the reason, on the review's case 4B.
test('the bare pipe tab: the FE tables fit beside the inputs, the reason for each verdict too', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'BAREPIPE'); });
  await page.reload();
  const tab = page.locator('[data-empirical-subview="BAREPIPE"]');
  await tab.locator('[data-bp="pipe.nps"]').selectOption('12');
  await tab.locator('[data-bp="pipe.schedule"]').selectOption('B36.10M:9.53');
  await tab.locator('[data-bp="load.F"]').fill('20000');
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="barepipe-fe-status"]')).toContainText('Done in', { timeout: 250000 });
  await tab.getByText('The same numbers as a table').click();
  const table = tab.locator('[data-role="convergence-table"]');
  await expect(table.locator('tbody tr')).toHaveCount(6);
  for (const width of [1440, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    for (const role of ['convergence-table', 'barepipe-fe-table', 'barepipe-fe-centre']) {
      const past = await tab.locator(`[data-role="${role}"]`).evaluate((t) => t.getBoundingClientRect().right - t.closest('.wrc__results').getBoundingClientRect().right);
      expect(past, `${role} at ${width} px`).toBeLessThanOrEqual(0.5);
    }
    expect(await tab.locator('.cv__tablewrap').evaluate((w) => w.scrollWidth - w.clientWidth), `nothing to scroll at ${width} px`).toBeLessThanOrEqual(0);
  }
});

// Roadmap R5.2 (docs/BARE-PIPE-RECORD.md): Input required names a blank input; the sketch; the record to download,
// with its benchmark cases.
test('the bare pipe tab: input required, sketch and the validation record', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'BAREPIPE'); });
  await page.reload();
  const tab = page.locator('[data-empirical-subview="BAREPIPE"]');
  await expect(tab.locator('[data-role="barepipe-verdict"]')).toContainText('Passes');
  await expect(tab.locator('[data-slot="sketch"] svg[data-role="barepipe-sketch"]')).toContainText('L 100 mm along the pipe');

  await tab.locator('[data-bp="load.F"]').fill('');
  await expect(tab.locator('[data-role="barepipe-verdict"]')).toContainText('Input required: Bearing load');
  await tab.locator('[data-bp="load.F"]').fill('1000');
  await expect(tab.locator('[data-role="barepipe-verdict"]')).toContainText('Passes');

  const download = page.waitForEvent('download');
  await tab.getByRole('button', { name: 'Download record' }).click();
  const html = await (await import('node:fs/promises')).readFile(await (await download).path(), 'utf8');
  expect(html).toContain('Bare pipe on a bearing: validation record');
  expect(html).toContain('2 of 2 cases pass');
  expect(html).toContain('data-role="barepipe-sketch"');
});
