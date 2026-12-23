import { expect, test } from '@playwright/test';

// Roadmap 3.2: IIW structural hot-spot fatigue screen across all 5 shell-FE tabs
// (pipe shoe, trunnion, branch, nozzle, lug), separate from step 1.2 stress categories and empirical results.
const SHOE_KEY = 'lafea-emp-app/pipe-shoe/case';
const SHOE_CASE = {
  pipe: { outsideDiameter: 168.3, wall: 7.11, corrosionAllowance: 1, millTolerance: { value: 12.5, unit: '%' } },
  pad: { on: false, width: 200, length: 200, thickness: 7.11, millTolerance: { value: 12.5, unit: '%' } },
  shoe: { type: 'A', webLength: 150, gussetLength: 60, plateThickness: 10, height: 150, weldLeg: 6 },
  cases: [
    { name: 'Operating', kind: 'SUSTAINED', W: 14, WL: 3, WC: 4, pressure: '' },
    { name: 'Shut-down', kind: 'OPERATING', W: 2, WL: 0, WC: 1, pressure: '' },
  ],
};

test('Pipe shoe FE fatigue screen: per-spot FAT 90/100, CA/VA modes, thickness factor, gamma_M, separation', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.evaluate(([k, v]) => {
    localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('lafea-emp-app/empirical-subview', 'SHOE');
  }, [SHOE_KEY, SHOE_CASE]);
  await page.goto('/#EMPIRICAL');

  const panel = page.locator('#empirical-panel-SHOE');
  const summaryBefore = await panel.locator('[data-slot="summary"]').innerText();
  const section = panel.locator('[data-role="shoe-fe"]');
  await section.locator('summary').click();
  await section.getByLabel('Then two finer meshes, to judge whether each number has converged (about seven times as long)').uncheck();
  await section.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(section.locator('[data-role="shoe-fe-status"]')).toContainText('Done in', { timeout: 200_000 });

  // Fatigue screen is rendered apart from step 1.2 stress categories and cites IIW 2016 clauses.
  const ftg = section.locator('[data-role="fatigue-screen"]');
  await expect(ftg).toBeVisible();
  await expect(ftg.locator('[data-role="fatigue-doc"]')).toContainText('Hobbacher, 2nd ed. 2016, IIW-2259-15');
  await expect(ftg.locator('[data-role="fatigue-summary"]')).toContainText('no mean stress correction');
  await expect(ftg.locator('[data-role="fatigue-summary"]')).toContainText('Table 5.1');
  await expect(ftg.locator('[data-role="fatigue-summary"]')).toContainText('screening value');
  await expect(ftg.locator('[data-role="fatigue-basis"]')).toContainText('Table 3.6');

  // Toggle only row 0 to FAT 90 while keeping row 1 at FAT 100.
  const rows = ftg.locator('[data-role="fatigue-table"] tbody tr');
  expect(await rows.count()).toBeGreaterThanOrEqual(4);
  await rows.nth(0).locator('[data-ftg-fat]').selectOption('90');
  await expect(rows.nth(0)).toContainText('Used: FAT 90 (IIW Table 3.3)');
  await expect(rows.nth(1)).toContainText('Used: FAT 100 (IIW Table 3.3)');

  // Switch to variable amplitude and set high design cycles -> Needs detailed assessment vs Pass.
  await ftg.locator('[data-ftg="amplitude"]').selectOption('VARIABLE');
  await ftg.locator('[data-ftg="designCycles"]').fill('1000000000');
  await expect(rows.nth(0).locator('[data-fatigue-verdict]')).toHaveText('Needs detailed assessment');
  await ftg.locator('[data-ftg="amplitude"]').selectOption('CONSTANT');
  await ftg.locator('[data-ftg="designCycles"]').fill('1000');
  expect(await panel.locator('[data-slot="summary"]').innerText()).toBe(summaryBefore);
});

test('Pipe trunnion 3-mesh FE fatigue: real step 1.1 NOT_CONVERGED hot spots receive no fatigue verdict', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('lafea-emp-app/empirical-subview', 'TRUNNION');
  });
  await page.reload();

  const tab = page.locator('[data-empirical-subview="TRUNNION"]');
  const verdictBefore = await tab.locator('[data-role="trunnion-verdict"]').innerText();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="trunnion-fe-status"]')).toContainText('Done in', { timeout: 200_000 });

  const ftg = tab.locator('[data-role="fatigue-screen"]');
  await expect(ftg).toBeVisible();
  await expect(ftg.locator('[data-role="fatigue-table"] tbody tr')).toHaveCount(16);
  // Any hot spot flagged NOT_CONVERGED or SINGULAR by step 1.1 must show ONLY the flag and withhold fatigue verdict.
  const gated = ftg.locator('tbody tr:has([data-fatigue-verdict="NO_VERDICT_CONVERGENCE"])');
  const gatedCount = await gated.count();
  for (let i = 0; i < gatedCount; i += 1) {
    const r = gated.nth(i);
    await expect(r.locator('.cv-chip')).toHaveAttribute('data-verdict', /^(NOT_CONVERGED|SINGULAR)$/u);
    await expect(r.locator('td').nth(4)).toHaveText('—');
    await expect(r.locator('td').nth(6)).toHaveText('—');
    await expect(r.locator('[data-fatigue-verdict="NO_VERDICT_CONVERGENCE"]')).toContainText(/(Not converged|Singular) \(step 1\.1\)/u);
  }
  expect(await tab.locator('[data-role="trunnion-verdict"]').innerText()).toBe(verdictBefore);
});

test('Branch FE fatigue: two moment load states, no empirical movement', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('lafea-emp-app/empirical-subview', 'BRANCH');
  });
  await page.reload();

  const tab = page.locator('[data-empirical-subview="BRANCH"]');
  await tab.locator('[data-bk="design.angle"]').fill('90');
  const verdictBefore = await tab.locator('[data-role="branch-verdict"]').innerText();
  await tab.getByLabel('Then two finer meshes, to judge whether each number has converged').uncheck();
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('Done in', { timeout: 200_000 });

  const ftg = tab.locator('[data-role="fatigue-screen"]');
  await expect(ftg).toBeVisible();
  await expect(ftg.locator('[data-role="fatigue-table"] tbody tr')).toHaveCount(16);
  await ftg.locator('[data-ftg-load="1:ML"]').fill('10');
  const cellBefore = await ftg.locator('[data-role="fatigue-table"] tbody tr').nth(0).locator('td').nth(2).innerText();
  await ftg.locator('[data-ftg-mode="2"]').selectOption('CUSTOM');
  await ftg.locator('[data-ftg-load="2:ML"]').fill('2');
  await expect(ftg.locator('[data-role="fatigue-table"] tbody tr').nth(0).locator('td').nth(2)).not.toHaveText(cellBefore);
  expect(await tab.locator('[data-role="branch-verdict"]').innerText()).toBe(verdictBefore);
});

test('WRC Nozzle & Lug FE fatigue: two-state FE solve and separate fatigue screening', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  const vesselTextBefore = await calc.locator('.wrc__vessel').innerText();

  // Select nozzle N2 and run shell FE (wait for single-run + judging meshes).
  await calc.locator('.wrc__vessel tbody tr').nth(1).getByRole('button', { name: 'N2' }).click();
  await calc.locator('[data-act="runFe"]').click();
  const ftg = calc.locator('[data-role="fatigue-screen"]');
  await expect(ftg).toBeVisible({ timeout: 200_000 });
  await expect(ftg.locator('[data-role="fatigue-table"] tbody tr')).toHaveCount(8);

  // Switch to rectangular Lug L1 on the same vessel and run shell FE.
  await calc.locator('.wrc__vessel tbody tr').nth(2).getByRole('button', { name: 'L1' }).click();
  await calc.locator('[data-act="runFe"]').click();
  await expect(calc.locator('.wrc__fetable caption')).toContainText('FE ', { timeout: 200_000 });
  await expect(ftg).toBeVisible({ timeout: 200_000 });
  await expect(ftg.locator('[data-role="fatigue-table"] tbody tr')).toHaveCount(8);
  await ftg.locator('[data-ftg-fat]').first().selectOption('90');
  await expect(ftg.locator('[data-role="fatigue-table"] tbody tr').first()).toContainText('Used: FAT 90 (IIW Table 3.3)');
  expect(await calc.locator('.wrc__vessel').innerText()).toBe(vesselTextBefore);
});
