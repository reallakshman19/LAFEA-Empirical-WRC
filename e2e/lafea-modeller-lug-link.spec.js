import { expect, test } from '@playwright/test';

// Roadmap 2.1: "Open in modeller" for a lug WRC 537 refuses, both ways, solved by the WRC 537 tab's own FE.
const KEY = 'lafea-emp-app/wrc-vessel';
const loads = { P: -5000, Vc: 1000, Vl: -3000, Mc: 1000, Ml: -4000, Mt: 900 };
const lug = {
  attachmentName: 'L1', attachmentType: 'RECTANGULAR', attachmentLength: 60, attachmentWidth: 40, attachmentStation: 450, attachmentAngle: 45,
  forceUnit: 'N', momentUnit: 'N·m', loadCases: [{ name: 'Lift', loads }],
};
const nozzle = { attachmentName: 'N1', attachmentType: 'ROUND', attachmentOutsideDiameter: 60.3, attachmentStation: 200, attachmentAngle: 180, forceUnit: 'N', momentUnit: 'N·m', loadCases: [{ name: 'Lift', loads: { P: -500, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } }] };
const vessel = { shell: { units: 'SI', shellType: 'CYLINDER', shellOutsideDiameter: 324, shellThickness: 12, corrosionAllowance: 1, cylinderLength: 900, designPressure: 1, allowableS: 138 }, attachments: [nozzle, lug], active: 1 };
async function openTab(page, value) {
  await page.goto('/');
  await page.evaluate(([key, v]) => { localStorage.setItem(key, JSON.stringify(v)); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); }, [KEY, value]);
  await page.goto('/#EMPIRICAL');
  await page.reload();
  await expect(page.locator('#empirical-panel-WRC [data-k="shellOutsideDiameter"]')).toHaveValue(String(value.shell.shellOutsideDiameter));
}
const tabButton = (page) => page.locator('#empirical-panel-WRC [data-act="openModeller"]');

test('a lug WRC 537 refuses goes to the modeller, is solved there by its tab\'s FE, and comes back', async ({ page }) => {
  test.setTimeout(300000);
  await openTab(page, vessel);
  // The tab's own FE, to set beside the modeller's. Its numbers come first; judging them takes three times as long, and
  // is done once, in the modeller (the message to the solver is compared in the node check).
  await page.locator('[data-act="runFe"]').click();
  const tabTable = page.locator('.wrc__fetable--only');
  await expect(tabTable.locator('tbody tr')).toHaveCount(8, { timeout: 120000 });
  await expect(page.locator('[data-slot="feResult"] [data-role="category-table"]')).toBeVisible();
  const onTab = await tabTable.locator('tbody tr td:nth-child(5)').allTextContents();
  const categories = (root) => root.locator('[data-role="category-table"] tbody tr').evaluateAll((rows) => rows.map((r) => [...r.cells].slice(0, 4).map((x) => x.textContent.trim())));
  const categoriesOnTab = await categories(page.locator('[data-slot="feResult"]'));
  expect(categoriesOnTab.length).toBeGreaterThan(2);
  await tabButton(page).click();

  await expect(page).toHaveURL(/\/modeller\.html$/);
  await expect(page.locator('#model-status')).toContainText('L1, a lug from the WRC 537 tab, opened on its shell');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 90000 });
  expect(Number(await page.locator('[data-kernel-feature="lug-attachment"]').getAttribute('data-volume'))).toBeGreaterThan(0);
  await expect(page.locator('[data-role="method-router"]')).toContainText('Or run the lug shell FE in the Assembly card');
  const group = page.getByRole('group', { name: "WRC 537 tab's lug" });
  await group.getByRole('button', { name: 'Run the lug shell FE' }).click();
  const results = page.locator('[data-role="lug-link-results"]');
  await expect(results.locator('[data-role="lug-link-wrc"]')).toContainText('WRC 537 has no result for this lug (torsion Mt', { timeout: 120000 });
  await expect(group.getByRole('status')).toHaveText('Shell FE done.', { timeout: 240000 });
  expect(await results.locator('td[data-fe]').allTextContents(), 'the same numbers as on the tab').toEqual(onTab);
  await expect(results.locator('[data-role="lug-link-table"] td.cv-cell .cv-chip')).toHaveCount(8);
  await expect(results.locator('[data-role="convergence-summary"]')).toContainText('of 14 pass');
  await expect(results.locator('[data-convergence-plot]')).toHaveCount(14);
  // Its stress categories against the tab's allowable, each with its bar (roadmap 1.2's own view).
  expect(await categories(results), 'the same categories').toEqual(categoriesOnTab);
  await expect(results.locator('.sc__bar')).toHaveCount(categoriesOnTab.length);

  // An edit clears the results it no longer belongs to, and goes back to the tab, which can put its vessel back.
  await page.locator('[data-feature="lug-placed"]').click();
  await page.locator('#fields [name="azimuth"]').fill('60');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(results).toBeEmpty();
  await expect(group.getByRole('status')).toContainText('Run it again');
  await group.getByRole('button', { name: 'Send the lug to the WRC 537 tab' }).click();
  await expect(page).toHaveURL(/\/index\.html#EMPIRICAL$/);
  await expect(page.locator('[data-role="lug-from-modeller"]')).toContainText('From the Local modeller: L1 angle, degrees: 45 → 60.');
  const angle = page.locator('#empirical-panel-WRC [data-k="attachmentAngle"]');
  await expect(angle).toHaveValue('60');
  await expect(page.locator('#empirical-panel-WRC [data-load="Mt"]')).toHaveValue('900');
  await page.getByRole('button', { name: 'Put the vessel back as it was' }).click();
  await expect(angle).toHaveValue('45');
  await expect(page.locator('[data-role="lug-from-modeller"]')).toBeHidden();
});

test('the button is for a lug on a cylinder; what is missing is named; a stopped run is not judged', async ({ page }) => {
  test.setTimeout(240000);
  await openTab(page, { ...vessel, active: 0 });
  await expect(tabButton(page)).toBeHidden();
  await openTab(page, { ...vessel, shell: { ...vessel.shell, cylinderLength: '' }, attachments: [nozzle, { ...lug, attachmentStation: '', loadCases: [{ name: 'Lift', loads: {} }] }] });
  await expect(tabButton(page)).toBeVisible();
  await tabButton(page).click();
  await expect(page.locator('#model-status')).toContainText('The tab gives no shell length');
  const group = page.getByRole('group', { name: "WRC 537 tab's lug" });
  await group.getByRole('button', { name: 'Run the lug shell FE' }).click();
  await expect(group.getByRole('status')).toHaveText('Input required on the WRC 537 tab: the loads of L1, case "Lift".', { timeout: 60000 });
  // Stopped while its convergence is being judged: the numbers stay, and say so.
  await page.evaluate(([key, v]) => localStorage.setItem(key, JSON.stringify(v)), [KEY, vessel]);
  await group.getByRole('button', { name: 'Run the lug shell FE' }).click();
  const results = page.locator('[data-role="lug-link-results"]');
  await expect(results.locator('td[data-fe]')).toHaveCount(8, { timeout: 120000 });
  await expect(group.getByRole('status')).toContainText('A coarser and a finer mesh now judge');
  await group.getByRole('button', { name: 'Stop' }).click();
  await expect(group.getByRole('status')).toContainText('Stopped. The numbers below are from the shown mesh, and their convergence is not judged.');
  await expect(results).toContainText('Convergence is not judged: stopped before it was judged');
  // A nozzle selected on the tab: the modeller says so and keeps its model.
  await page.evaluate(([key, v]) => localStorage.setItem(key, JSON.stringify(v)), [KEY, { ...vessel, active: 0 }]);
  await group.getByRole('button', { name: "Open the WRC 537 tab's lug" }).click();
  await expect(group.getByRole('status')).toContainText('N1, the attachment selected on the WRC 537 tab, is not a rectangular one');
  await expect(page.locator('[data-feature="lug-placed"]')).toHaveCount(1);
});
