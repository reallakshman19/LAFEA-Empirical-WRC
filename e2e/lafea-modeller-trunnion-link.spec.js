import { expect, test } from '@playwright/test';

// Roadmap 2.1: "Open in modeller" for a trunnion WRC 537 cannot cover, both ways, solved by the Pipe trunnion tab's FE.
const CASE_KEY = 'lafea-emp-app/pipe-trunnion/case';
const big = {
  pipe: { outsideDiameter: 323.9, wall: 9.53, corrosionAllowance: 1, millTolerance: { value: 12.5, unit: '%' } },
  trunnion: { outsideDiameter: 219.1, wall: 8.18, arm: 300 },
  pad: { on: true, width: 40, thickness: 9.53 },
  loads: { FA: 2000, FL: 1000, FC: 1500, ML: 100, MC: 0, MT: 0 },
};
async function openTab(page, value) {
  await page.goto('/');
  await page.evaluate(([key, v]) => { localStorage.setItem(key, JSON.stringify(v)); localStorage.setItem('lafea-emp-app/empirical-subview', 'TRUNNION'); }, [CASE_KEY, value]);
  await page.goto('/#EMPIRICAL');
  await expect(page.getByRole('button', { name: 'Open in modeller' })).toBeVisible();
}

test('a trunnion past WRC 537 goes to the modeller, is solved there by its tab\'s FE, and comes back', async ({ page }) => {
  test.setTimeout(240000);
  await openTab(page, big);
  // The tab's own FE on its three meshes, to set beside the modeller's.
  await expect(page.locator('[data-role="wrc-refused"]')).toContainText('is outside 0.05–0.5');
  await page.getByRole('button', { name: 'Run the shell FE' }).click();
  await expect(page.locator('[data-role="trunnion-fe-table"] tbody tr')).toHaveCount(4, { timeout: 90000 });
  await expect(page.locator('[data-role="trunnion-fe-status"]')).toContainText('Done in', { timeout: 120000 });
  const onTab = await page.locator('[data-role="trunnion-fe-table"] tbody tr td:nth-child(3)').allTextContents();
  const verdictsOnTab = await page.locator('[data-role="trunnion-fe-table"] tbody td.cv-cell').allTextContents();
  const summaryOnTab = await page.locator('#empirical-panel-TRUNNION [data-role="convergence-summary"]').textContent();
  await page.getByRole('button', { name: 'Open in modeller' }).click();

  await expect(page).toHaveURL(/\/modeller\.html$/);
  await expect(page.locator('#model-status')).toContainText("The Pipe trunnion tab's trunnion opened on its pipe");
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 90000 });
  for (const id of ['trunnion-attachment', 'trunnion-reinforcement']) {
    expect(Number(await page.locator(`[data-kernel-feature="${id}"]`).getAttribute('data-volume')), id).toBeGreaterThan(0);
  }
  const group = page.getByRole('group', { name: 'Pipe trunnion tab' });
  await group.getByRole('button', { name: 'Run the trunnion shell FE' }).click();
  const results = page.locator('[data-role="trunnion-link-results"]');
  await expect(results.locator('[data-role="trunnion-link-wrc"]')).toContainText('WRC 537 does not cover this trunnion: β', { timeout: 90000 });
  await expect(group.getByRole('status')).toHaveText('Shell FE done.', { timeout: 120000 });
  expect(await results.locator('td[data-fe]').allTextContents(), 'the same numbers as on the tab').toEqual(onTab);
  expect(await results.locator('[data-role="trunnion-link-table"] td.cv-cell').allTextContents(), 'the same verdicts').toEqual(verdictsOnTab);
  await expect(results.locator('[data-role="convergence-summary"]')).toHaveText(summaryOnTab);
  await expect(results.locator('[data-convergence-plot]')).toHaveCount(12);

  // Stopped part way, it says so and judges nothing.
  await group.getByRole('button', { name: 'Run the trunnion shell FE' }).click();
  await expect(results.locator('td[data-fe]')).toHaveCount(4, { timeout: 90000 });
  await group.getByRole('button', { name: 'Stop' }).click();
  await expect(group.getByRole('status')).toContainText('Stopped after mesh 1: the numbers below are from mesh 1, and their convergence is not judged');
  await expect(results).toContainText('Convergence is not judged: it needs all three meshes');

  // An edit clears the results it no longer belongs to, and goes back to the tab, which can put its case back.
  await page.locator('[data-feature="trunnion-section"]').click();
  await page.locator('#fields [name="thickness"]').fill('10');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(results).toBeEmpty();
  await expect(group.getByRole('status')).toContainText('Run it again');
  await group.getByRole('button', { name: 'Send the trunnion to the Pipe trunnion tab' }).click();
  await expect(page).toHaveURL(/\/index\.html#EMPIRICAL$/);
  await expect(page.locator('[data-role="trunnion-from-modeller"]')).toContainText('Trunnion wall, mm: 8.18 → 10');
  await expect(page.locator('#trunnion-trunnion-wall')).toHaveValue('10');
  await expect(page.locator('#trunnion-loads-FC')).toHaveValue('1500');
  await page.getByRole('button', { name: 'Put the case back as it was' }).click();
  await expect(page.locator('#trunnion-trunnion-wall')).toHaveValue('8.18');
  await expect(page.locator('[data-role="trunnion-from-modeller"]')).toBeHidden();
});

test('a pad the modeller cannot draw stays on the tab; a blank load is named, not filled in; Undo keeps the model', async ({ page }) => {
  test.setTimeout(120000);
  await openTab(page, { ...big, pad: { ...big.pad, width: 88 }, loads: { ...big.loads, FL: '' } });
  // Nothing saved on the tab yet: the FE asks for its loads instead of running the tab's example.
  await page.goto('/modeller.html');
  await page.evaluate((key) => localStorage.removeItem(key), CASE_KEY);
  await page.getByRole('button', { name: 'Sample: solid trunnion on a pipe' }).click();
  await page.getByRole('button', { name: 'Run the trunnion shell FE' }).click();
  await expect(page.locator('[data-role="trunnion-link-status"]')).toContainText('Input required: the loads');
  await page.evaluate(([key, v]) => localStorage.setItem(key, JSON.stringify(v)), [CASE_KEY, { ...big, pad: { ...big.pad, width: 88 }, loads: { ...big.loads, FL: '' } }]);
  await page.getByRole('button', { name: "Open the Pipe trunnion tab's trunnion" }).click();
  await expect(page.locator('#model-status')).toContainText('Its pad reaches the side of the pipe and is not drawn');
  await expect(page.locator('[data-feature="trunnion-reinforcement"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Run the trunnion shell FE' }).click();
  await expect(page.locator('[data-role="trunnion-link-status"]')).toHaveText('Input required on the Pipe trunnion tab: FL along the pipe.');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('#feature-count')).toHaveText('9 / 9 features');
  await page.evaluate((key) => { const c = JSON.parse(localStorage.getItem(key)); c.trunnion.outsideDiameter = 400; localStorage.setItem(key, JSON.stringify(c)); }, CASE_KEY);
  await page.getByRole('button', { name: "Open the Pipe trunnion tab's trunnion" }).click();
  await expect(page.locator('[data-role="trunnion-link-status"]')).toHaveText('The trunnion must be smaller than the pipe.');
  await expect(page.locator('#feature-count')).toHaveText('9 / 9 features');
});
