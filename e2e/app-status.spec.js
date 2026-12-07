import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
});

test('Status & roadmap tab lists known issues, planned improvements and the roadmap', async ({ page }) => {
  // A hash-only navigation does not reload the page, so reload to open on #STATUS.
  await page.goto('/index.html#STATUS');
  await page.reload();
  const view = page.locator('[data-app-view="STATUS"]');
  await expect(view).toBeVisible();
  await expect(page.locator('[data-app-nav="STATUS"]')).toHaveAttribute('aria-selected', 'true');

  for (const id of ['vision', 'today', 'benchmarks', 'issues', 'planned', 'roadmap', 'decisions']) {
    await expect(view.locator(`[data-status-section="${id}"]`)).toBeVisible();
  }
  await expect(view.locator('[data-pillar]')).toHaveCount(3);
  await expect(view.locator('[data-issue-id]')).toHaveCount(19);
  await expect(view.locator('[data-plan-id]')).toHaveCount(6);
  await expect(view.locator('[data-stage-id]')).toHaveCount(4);
  await expect(view.locator('[data-stage-id="A"]')).toContainText('Universal canvas');
  await expect(view.locator('[data-stage-id="A"]')).toContainText('trunnions');
  await expect(view.locator('[data-role="decisions-made"] li').first()).toContainText('cylindrical shells');

  // Area filter: only that area's issues stay visible, and "All" brings them back.
  await view.locator('[data-issue-filter="LAFEA"]').click();
  await expect(view.locator('[data-issue-filter="LAFEA"]')).toHaveAttribute('aria-pressed', 'true');
  const lafea = view.locator('[data-issue-id][data-area="LAFEA"]');
  const lafeaCount = await lafea.count();
  expect(lafeaCount).toBeGreaterThan(0);
  await expect(view.locator('[data-issue-id]:visible')).toHaveCount(lafeaCount);
  await view.locator('[data-issue-filter="ALL"]').click();
  await expect(view.locator('[data-issue-id]:visible')).toHaveCount(19);
});

test('Benchmarks section: one card per frozen benchmark, with its check, tolerance and "measured once" figures', async ({ page }) => {
  await page.goto('/index.html#STATUS');
  await page.reload();
  const view = page.locator('[data-app-view="STATUS"]');
  await view.locator('[data-status-jump="benchmarks"]').click();
  const section = view.locator('[data-status-section="benchmarks"]');
  await expect(section).toBeVisible();
  await expect(view.locator('[data-status-jump="benchmarks"]')).toHaveText('Benchmarks (6)');
  const cards = section.locator('[data-benchmark-id]');
  await expect(cards).toHaveCount(6);

  const caesar = section.locator('[data-benchmark-id="caesar-nozzle"]');
  await expect(caesar).toContainText('Worst point 2.0% from CAESAR II');
  await expect(caesar).toContainText('Each of the 8 points within 3%');
  await expect(caesar.locator('[data-benchmark-check="wrc-calculator-check.mjs"]')).toContainText('(runs in CI)');
  await expect(caesar.locator('[data-role="measured-once"]')).toHaveCount(0);

  await expect(section.locator('[data-benchmark-id="gamma5-hand"]')).toContainText('72.67 MPa');
  const sphere = section.locator('[data-benchmark-id="sphere-hand"]');
  await expect(sphere).toContainText('Outside benchmark: requested, not yet run');
  await expect(sphere).toContainText('151.74 MPa');
  const pv = section.locator('[data-benchmark-id="pvelite-wrc297"]');
  await expect(pv).toContainText('WRC 297');
  await expect(pv.locator('[data-role="measured-once"]')).toContainText('1.17');
  await expect(section.locator('[data-benchmark-id="gamma-sweep"]')).toContainText('−15.4%');
  const lug = section.locator('[data-benchmark-id="lug-fe"]');
  await expect(lug.locator('[data-benchmark-check]')).toHaveCount(2);
  await expect(lug.locator('[data-role="measured-once"]')).toContainText('0.50–0.89');
  // Every check on every card says whether it runs in CI.
  const checks = section.locator('[data-benchmark-check]');
  const n = await checks.count();
  expect(n).toBe(8);
  for (let i = 0; i < n; i += 1) await expect(checks.nth(i)).toContainText('(runs in CI)');
});

test('the status tab loads without fetching the LAFEA workbench, and the other tabs still work', async ({ page }) => {
  const controllerRequests = [];
  page.on('request', (request) => {
    if (/standalone-controller/u.test(request.url())) controllerRequests.push(request.url());
  });
  // Open on the Empirical tab (the default tab is LAFEA, which loads the workbench).
  await page.reload();
  await page.locator('[data-app-nav="STATUS"]').click();
  await expect(page.locator('[data-status-section="issues"]')).toBeVisible();
  await expect(page.locator('[data-benchmark-id]')).toHaveCount(6);
  expect(controllerRequests).toEqual([]);

  await page.locator('[data-app-nav="EMPIRICAL"]').click();
  await expect(page.locator('[data-empirical-subview="WRC"]')).toBeVisible();
  await expect(page.locator('[data-app-view="STATUS"]')).toBeHidden();
});
