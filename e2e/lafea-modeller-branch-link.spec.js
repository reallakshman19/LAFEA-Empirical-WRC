import { expect, test } from '@playwright/test';

// Roadmap 2.1: "Open in modeller" for the Branch connection tab, both ways, solved by that tab's own FE.
const CASE_KEY = 'lafea-emp-app/branch-connection/case';
const pipe = (nps, schedule, outsideDiameter, wall) => ({ nps, schedule, grade: '', outsideDiameter, wall, S: 137.9, E: 1, W: 1, Y: 0.4, corrosionAllowance: 1, millPercent: 12.5 });
const square = {
  version: 2, title: 'Branch on a run pipe', design: { pressure: 2, angle: 90, temperature: '' },
  run: pipe('12', 'B36.10M:9.53', 323.8, 9.53), branch: pipe('6', 'B36.10M:7.11', 168.3, 7.11),
  pad: { on: true, outsideDiameter: 250, thickness: 9.53 },
};
const slanting = { ...square, design: { ...square.design, angle: 45 }, pad: { on: true, outsideDiameter: 330, thickness: 9.53 } };
async function openTab(page, value) {
  await page.goto('/');
  await page.evaluate(([key, v]) => { localStorage.setItem(key, JSON.stringify(v)); localStorage.setItem('lafea-emp-app/empirical-subview', 'BRANCH'); }, [CASE_KEY, value]);
  await page.goto('/#EMPIRICAL');
  await expect(page.locator('#empirical-panel-BRANCH').getByRole('button', { name: 'Open in modeller' })).toBeVisible();
}
const volume = async (page, id) => Number(await page.locator(`[data-kernel-feature="${id}"]`).getAttribute('data-volume'));

test('a branch goes to the modeller, is solved there by its tab\'s FE, and comes back', async ({ page }) => {
  test.setTimeout(300000);
  await openTab(page, square);
  const tab = page.locator('#empirical-panel-BRANCH');
  // The tab's own FE on its three meshes, to set beside the modeller's.
  await tab.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(tab.locator('[data-role="branch-fe-status"]')).toContainText('Done in', { timeout: 150000 });
  const cells = (table, columns) => table.locator('tbody tr').evaluateAll((rows, cols) => rows.map((r) => cols.map((i) => r.cells[i].textContent)), columns);
  const onTab = await cells(tab.locator('[data-role="branch-fe-table"]'), [1, 2, 3, 4, 5, 6, 7, 8]);
  const summaryOnTab = await tab.locator('[data-role="convergence-summary"]').textContent();
  await tab.getByRole('button', { name: 'Open in modeller' }).click();

  await expect(page).toHaveURL(/\/modeller\.html$/);
  await expect(page.locator('#model-status')).toContainText("The Branch connection tab's branch opened on its run");
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 90000 });
  await expect(page.locator('[data-role="method-router"]')).toContainText('run the branch shell FE in the Assembly card');
  const group = page.getByRole('group', { name: 'Branch connection tab' });
  await group.getByRole('button', { name: 'Run the branch shell FE' }).click();
  const results = page.locator('[data-role="branch-link-results"]');
  await expect(results.locator('[data-role="branch-link-area"]')).toContainText('(B31.3 304.3.3): adequate', { timeout: 90000 });
  await expect(group.getByRole('status')).toHaveText('Shell FE done.', { timeout: 150000 });
  expect(await cells(results.locator('[data-role="branch-link-table"]'), [1, 2, 3, 4, 5, 6, 7, 9]), 'the same numbers and verdicts as on the tab').toEqual(onTab);
  await expect(results.locator('[data-role="convergence-summary"]')).toHaveText(summaryOnTab);
  await expect(results.locator('[data-convergence-plot]')).toHaveCount(6);

  // An edit clears the results it no longer belongs to, and goes back to the tab, which can put its case back.
  await page.locator('[data-feature="branch-section"]').click();
  await page.locator('#fields [name="thickness"]').fill('10');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(results).toBeEmpty();
  await expect(group.getByRole('status')).toContainText('Run it again');
  await group.getByRole('button', { name: 'Send the branch to the Branch connection tab' }).click();
  await expect(page).toHaveURL(/\/index\.html#EMPIRICAL$/);
  await expect(page.locator('[data-role="branch-from-modeller"]')).toHaveText(/From the Local modeller: Branch wall, mm: 7\.11 → 10\./);
  await expect(tab.locator('[data-bk="branch.wall"]')).toHaveValue('10');
  await expect(tab.locator('[data-source="branch.wall"]')).toContainText('Override: ASME B36.10M');
  await expect(tab.locator('[data-bk="design.pressure"]')).toHaveValue('2');
  await page.getByRole('button', { name: 'Put the case back as it was' }).click();
  await expect(tab.locator('[data-bk="branch.wall"]')).toHaveValue('7.11');
  await expect(page.locator('[data-role="branch-from-modeller"]')).toBeHidden();
});

test('a branch at 45 degrees is built with its hole and pad; the FE gives its reason; blanks are named; Undo keeps the model', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/modeller.html');
  await page.evaluate((key) => localStorage.removeItem(key), CASE_KEY);
  // Nothing saved on the tab yet: the FE asks for its inputs instead of using the example's.
  await page.getByRole('button', { name: "Open the Branch connection tab's branch" }).click();
  await expect(page.locator('#model-status')).toContainText('its starting example: nothing is saved there yet');
  const status = page.locator('[data-role="branch-link-status"]');
  await page.getByRole('button', { name: 'Run the branch shell FE' }).click();
  await expect(status).toContainText('Input required: the pressure, material and corrosion');

  await openTab(page, slanting);
  await page.locator('#empirical-panel-BRANCH').getByRole('button', { name: 'Open in modeller' }).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 90000 });
  await expect(page.locator('#model-status')).toContainText('The drawing beside the 3D view shows it square to the run');
  // The solids, against hand numbers: the hole takes a slanting plug out of the run's wall, near π·r²·T ÷ sin 45°; the
  // pad is near its thickness times the ring's area ÷ sin 45°.
  const [R, T, ri] = [161.9, 9.53, 84.15 - 7.11];
  const run = Math.PI * (R ** 2 - (R - T) ** 2) * 4 * 323.8;
  const hole = (await volume(page, 'pipe')) - (await volume(page, 'branch-opened-host'));
  expect(Math.abs((await volume(page, 'pipe')) / run - 1)).toBeLessThan(1e-6);
  const plug = (Math.PI * ri ** 2 * T) / Math.SQRT1_2;
  expect(hole / plug).toBeGreaterThan(1);
  expect(hole / plug).toBeLessThan(1.15);
  const ring = 165 * Math.SQRT1_2;
  const pad = (await volume(page, 'branch-reinforcement')) / ((Math.PI * (ring ** 2 - 84.15 ** 2) * 9.53) / Math.SQRT1_2);
  expect(pad).toBeGreaterThan(1);
  expect(pad).toBeLessThan(1.35);
  await page.getByRole('button', { name: 'Run the branch shell FE' }).click();
  await expect(status).toContainText('a branch at 90 degrees');

  await page.evaluate(([key, v]) => localStorage.setItem(key, JSON.stringify(v)), [CASE_KEY, { ...square, run: { ...square.run, corrosionAllowance: '' }, pad: { ...square.pad, outsideDiameter: 330 } }]);
  await page.getByRole('button', { name: "Open the Branch connection tab's branch" }).click();
  await expect(page.locator('#model-status')).toContainText('is not drawn; it stays on the tab');
  await expect(page.locator('[data-feature="branch-reinforcement"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Run the branch shell FE' }).click();
  await expect(status).toHaveText('Input required on the Branch connection tab: Run pipe: corrosion allowance.');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('[data-feature="branch-reinforcement"]')).toHaveCount(1);
  await page.evaluate(([key, v]) => localStorage.setItem(key, JSON.stringify(v)), [CASE_KEY, { ...square, branch: { ...square.branch, outsideDiameter: 323.8 } }]);
  await page.getByRole('button', { name: "Open the Branch connection tab's branch" }).click();
  await expect(status).toHaveText('The branch must be smaller than the run: an equal-size tee is not drawn here.');
  await expect(page.locator('[data-feature="branch-reinforcement"]')).toHaveCount(1);
});
