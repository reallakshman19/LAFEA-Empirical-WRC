import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// The Vessel skirt tab (src/app/skirt/): loaded the first time it is shown; the CRF workbook's sample with each input's
// source; the workbook line (T' 34.90 °C, growth 0.370 mm) and fin theory beside it; the shell estimate (38.2 MPa);
// the limit lists and the sources; the insulation choice; the optional 3·S screen; the FE on the two meshes (axial bending at the top 20.8 MPa), and out
// of date after a new input.
test('the vessel skirt tab: sources, hand check, fin and shell theory, limits and the FE', async ({ page }) => {
  test.setTimeout(120000);
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-act="example"]')).toBeVisible();
  expect(requests.some((u) => /skirt-panel/u.test(u)), 'the skirt screen is not part of the first load').toBe(false);

  await page.locator('#empirical-tab-SKIRT').click();
  const tab = page.locator('[data-empirical-subview="SKIRT"]');
  await expect(tab.locator('[data-role="skirt-verdict"]')).toContainText('34.9 °C');
  await expect(tab.locator('[data-role="skirt-verdict"]')).toContainText('0.370 mm');
  await expect(tab.locator('[data-source="skirt.height"]')).toHaveText('Source: Example (CRF vessel skirt workbook)');
  await expect(tab.locator('[data-source="vessel.insideRadius"]')).toHaveText('Source: Example value (not in the workbook)');
  await expect(tab.locator('[data-source="material.E"]')).toHaveText('Source: Placeholder (not from a code table)');
  const hand = tab.locator('[data-role="skirt-hand-table"] tbody tr');
  await expect(hand).toHaveCount(2);
  await expect(hand.nth(0)).toContainText('0.1800');
  await expect(hand.nth(0)).toContainText('34.90');
  await expect(hand.nth(1)).toContainText('0.1778');
  await expect(tab.locator('[data-role="skirt-shell-table"] tbody tr').first()).toContainText('38.2');
  await expect(tab.locator('[data-role="skirt-profile"]')).toBeVisible();
  await expect(tab.locator('[data-role="hand-limits"] li')).toHaveCount(6);
  await expect(tab.locator('[data-role="shell-limits"] li')).toHaveCount(2);
  await expect(tab.locator('[data-role="fe-limits"] li')).toHaveCount(5);
  await expect(tab.locator('[data-role="skirt-basis"] li')).toHaveCount(4);
  await expect(tab.locator('[data-role="skirt-shell-screen"]')).toHaveCount(0);

  // The insulation choice sets K; a bare 3,250 mm skirt is past the chart's end (K·h/√t 34.2), so F is held at 0.0623.
  await tab.locator('[data-sk="skirt.insulation"]').selectOption('BARE');
  await expect(tab.locator('[data-sk="skirt.K"]')).toHaveValue('2.7');
  await expect(tab.locator('[data-source="skirt.K"]')).toHaveText('Source: The workbook\'s K for this insulation');
  await expect(tab.locator('[data-role="skirt-hand-table"] tbody tr').nth(0)).toContainText('0.0623');
  await expect(tab.locator('[data-role="skirt-verdict"]')).toContainText('past the end of the workbook\'s chart');

  // A material fills both expansion coefficients, E and Poisson's ratio from II-D 2023, again at a new temperature; an
  // override is marked and stays; what the tables do not have is asked for.
  await tab.locator('[data-act="reset"]').click();
  await tab.locator('[data-sk="material.composition"]').selectOption('Carbon steel, C ≤ 0.30%');
  await expect(tab.locator('[data-sk="material.alpha"]')).toHaveValue('0.0000117');
  await expect(tab.locator('[data-sk="material.alphaTop"]')).toHaveValue('0.00001198');
  await expect(tab.locator('[data-source="material.alpha"]')).toHaveText('Source: ASME BPVC II-D (metric), 2023, Table TE-1, p. 1116 (Group 1, mean from 25 to 34.9 °C by coefficient B)');
  await expect(tab.locator('[data-role="skirt-verdict"]')).toContainText('0.376 mm');
  await expect(tab.locator('[data-role="skirt-shell-table"] tbody tr').first()).toContainText('39.7');
  await tab.locator('[data-sk="material.E"]').fill('195000');
  await tab.locator('[data-sk="design.topC"]').fill('350');
  await expect(tab.locator('[data-sk="material.alphaTop"]')).toHaveValue('0.00001363');
  await expect(tab.locator('[data-source="material.E"]')).toContainText('Override: ASME BPVC II-D (metric), 2023, Table TM-1');
  await tab.locator('[data-sk="material.composition"]').selectOption('25Cr–7.5Ni–3.5Mo–N–Cu–W');
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: Mean expansion α for the growth, Mean expansion α for the stress');

  // The skirt's inside radius, the head wall and the attachment depth follow the walls until one is typed over.
  await tab.locator('[data-act="reset"]').click();
  const size = (path) => tab.locator(`[data-sk="${path}"]`);
  await size('vessel.insideRadius').fill('1200');
  await size('vessel.shellWall').fill('20');
  await size('skirt.wall').fill('12');
  await expect(size('vessel.skirtInsideRadius')).toHaveValue('1220');
  await expect(size('vessel.headWall')).toHaveValue('20');
  await expect(size('vessel.junctionDepth')).toHaveValue('12');
  await expect(tab.locator('[data-source="vessel.headWall"]')).toHaveText('Source: Follows the shell wall');
  await size('vessel.headWall').fill('16');
  await size('vessel.shellWall').fill('22');
  await expect(size('vessel.headWall')).toHaveValue('16');
  await expect(size('vessel.skirtInsideRadius')).toHaveValue('1222');

  // A blank is asked for by name, and the FE's button waits for it; the record has the case's numbers and sources.
  await tab.locator('[data-act="reset"]').click();
  await expect(tab.locator('[data-role="input-status"]')).toHaveText('Every required input is given.');
  await expect(tab.locator('[data-role="skirt-sketch"]')).toContainText('h 3250 mm');
  await tab.locator('[data-sk="vessel.headWall"]').fill('');
  await expect(tab.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: 2:1 head wall');
  await expect(tab.getByRole('button', { name: 'Run the FE' })).toBeDisabled();
  await expect(tab.locator('[data-role="skirt-fe-needs"]')).toHaveText('The run waits for its inputs. Input required: 2:1 head wall.');
  const [download] = await Promise.all([page.waitForEvent('download'), tab.locator('[data-act="downloadRecord"]').click()]);
  expect(readFileSync(await download.path(), 'utf8')).toContain('34.90 °C');

  // The FE, all three meshes, on the sample.
  await tab.locator('[data-act="reset"]').click();
  // The optional 3·S screen: S 138 MPa gives 3·S 414; the shell estimate is 0.09 of it.
  await tab.locator('[data-sk="design.S"]').fill('138');
  await expect(tab.locator('[data-role="skirt-shell-screen"]')).toContainText('0.09 × 3·S: within');
  // An S_PS typed from the engineer's own code takes its place, and says so; cleared, 3·S is back.
  await tab.locator('[data-sk="design.Sps"]').fill('190');
  await expect(tab.locator('[data-role="skirt-shell-screen"]')).toContainText('0.20 × S_PS, typed: within');
  await expect(tab.locator('[data-role="skirt-verdict"]')).toContainText('0.20 × S_PS, typed (thermal range only)');
  await tab.locator('[data-sk="design.Sps"]').fill('');
  await expect(tab.locator('[data-role="skirt-shell-screen"]')).toContainText('0.09 × 3·S: within');
  await tab.getByRole('button', { name: 'Run the FE' }).click();
  await expect(tab.locator('[data-role="skirt-fe-status"]')).toContainText('Done in', { timeout: 60000 });
  await expect(tab.locator('[data-role="skirt-fe-table"] tbody tr')).toHaveCount(4);
  await expect(tab.locator('[data-role="skirt-fe-table"] tbody tr').nth(1)).toContainText('0.1723');
  await expect(tab.locator('[data-role="skirt-fe-stress"] tbody tr').first()).toContainText('20.8');
  // Roadmap 1.1: a verdict beside every number, and its plot. The corner peak is singular; the bending at the skirt's top
  // moves little on the last mesh but converges too slowly to pass; the growth passes.
  const chip = (id) => tab.locator(`[data-convergence-plot="${id}"] .cv-chip`);
  await expect(tab.locator('[data-role="convergence"] [data-convergence-plot]')).toHaveCount(11);
  await expect(chip('growth')).toHaveAttribute('data-verdict', 'PASS');
  await expect(chip('top-bending')).toHaveAttribute('data-verdict', 'NOT_CONVERGED');
  await expect(chip('peak-skirt')).toHaveAttribute('data-verdict', 'SINGULAR');
  await expect(tab.locator('[data-role="skirt-fe-stress"] .cv-chip[data-verdict="SINGULAR"]').first()).toBeVisible();
  await expect(tab.locator('[data-role="skirt-fe-table"] .cv-chip')).toHaveCount(4);
  await expect(tab.locator('[data-role="skirt-junction"]')).toBeVisible();
  await expect(tab.locator('[data-role="skirt-fe-screen"]')).toContainText('0.04: within');
  // Roadmap 1.2: the same sections as a stress category, with its Table 5.6 row: all Q, against 3·S.
  const categories = tab.locator('[data-role="stress-categories"]');
  await expect(categories.locator('[data-role="category-row"]')).toContainText('temperature difference between shell and head');
  await expect(categories.locator('[data-role="category-table"] tbody tr')).toHaveCount(1);
  await expect(categories.locator('[data-category="Q"]')).toContainText('414.00 3 S');
  await expect(categories.locator('[data-category="Q"]')).toContainText('Within');
  // A limit typed after the run is the one the FE is held to: the stresses do not depend on it, so no new run is asked for.
  await tab.locator('[data-sk="design.Sps"]').fill('190');
  await expect(tab.locator('[data-role="skirt-fe-screen"]')).toContainText('S_PS, typed (190.0)');
  await expect(categories.locator('[data-category="Q"]')).toContainText('190.00');
  await tab.locator('[data-sk="design.Sps"]').fill('');
  await expect(tab.locator('[data-role="skirt-fe-screen"]')).toContainText('3·S (414.0)');
  await expect(tab.locator('[data-role="skirt-fe-stale"]')).toBeHidden();
  await tab.locator('[data-sk="skirt.height"]').fill('3000');
  await expect(tab.locator('[data-role="skirt-fe-stale"]')).toBeVisible();
  await tab.getByRole('button', { name: 'Run the FE' }).click();
  await expect(tab.locator('[data-role="skirt-fe-status"]')).toContainText('Done in', { timeout: 60000 });
  await expect(tab.locator('[data-role="skirt-fe-stale"]')).toBeHidden(); // a new run is this case's own

  // A skirt inside the vessel is refused, and the temperature and growth stay (docs/TABS-2-TO-7-REVIEW.md).
  await tab.locator('[data-sk="vessel.skirtInsideRadius"]').fill('900');
  await expect(tab.locator('[data-role="skirt-shell-refused"]')).toContainText('The skirt cannot be there');
  await expect(tab.locator('[data-role="skirt-hand-table"]')).toBeVisible();
  await expect(tab.locator('[data-role="skirt-shell-table"]')).toHaveCount(0);
});
