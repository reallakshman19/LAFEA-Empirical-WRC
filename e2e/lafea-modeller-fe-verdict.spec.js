/**
 * Roadmap 2.3: the modeller's two FE runs show the shared convergence verdict; the WRC comparison FE its stress
 * categories against the limits typed on its feature, with INPUT_REQUIRED while they are blank. The local shell FE does
 * the same on the whole host, and checks its clamped ends.
 */
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

const f = (id, op, params = {}, inputs = []) => ({ id, op, params, inputs });
const FE = { patchFactor: 2.5, patchDivisions: 8, rings: 6, ringGrading: 1.7, plugRings: 3, loadRing: 1, plugFactor: 4, outerGrowth: 1.35, maxOuterElement: 400, elasticModulus: 200000, poissonRatio: 0.3, preconditioner: 'IC0' };
const host = [f('section', 'annulus', { outerRadius: 160, thickness: 12 }), f('path', 'line-path', { length: 1600 }), f('host', 'sweep-annulus', {}, ['section', 'path'])];
const place = f('placed', 'place-on-surface', { station: 0.5, azimuth: 0, offset: -25, inclination: 0, roll: 0 }, ['body', 'host']);
const joined = [place, f('trim', 'trim-exterior', {}, ['placed', 'host']), f('weld', 'weld-interface', { intent: 'external', weldType: 'fillet', size: 4, tolerance: 0.001 }, ['trim', 'host']),
  f('load', 'local-load', { frame: 'attachment', forceUnit: 'N', momentUnit: 'N·mm', Fx: 0, Fy: 0, Fz: 8000, Mx: 0, My: 900000, Mz: 0, rx: 0, ry: 0, rz: 0 }, ['weld'])];
const open = async (page, features) => {
  await page.goto('/modeller.html');
  await page.locator('#open').setInputFiles({ name: 'model.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ schema: 'local-stress/1', revision: 0, features })) });
};

test('the FE beside WRC 537: verdicts, stress categories, blank limits and the record', async ({ page }) => {
  test.setTimeout(240000);
  await open(page, [...host, f('body', 'solid-cylinder', { radius: 40, length: 150 }), ...joined,
    f('screen', 'wrc-screen', { designPressure: 2, corrosionAllowance: 0, pressureStressMethod: 'THIN', coordinate: 'LINEAR_GAMMA', thrustBasis: 'not-applicable', Kn: 1, Kb: 1 }, ['load']), f('fe', 'legacy-fe', FE, ['screen'])]);
  const row = page.locator('[data-legacy-fe="fe"]');
  await expect(row).toHaveAttribute('data-state', 'ready');
  await row.getByRole('button', { name: 'Run shell FE: fe' }).click();
  await expect(row).toHaveAttribute('data-judged', 'judged', { timeout: 120000 });
  await expect(row).toHaveAttribute('data-state', 'solved');
  await expect(row).not.toContainText('One mesh only');
  await expect(row.locator('[data-convergence-plot]')).toHaveCount(13);
  await expect(row.locator('[data-role="fe-points"] .cv-chip')).toHaveCount(8);
  expect(await row.locator('[data-role="fe-points"] [data-fe]').evaluateAll((cells) => Math.max(...cells.map((c) => Number(c.textContent))))).toBeCloseTo(Number(await row.getAttribute('data-stress')), 1);
  await expect(row.locator('[data-role="stress-categories"]')).toHaveAttribute('data-status', 'INPUT_REQUIRED');
  await expect(row.locator('[data-role="category-required"]')).toContainText('allowable stress S');

  // The limits go on the feature; the other boxes keep their values, and the blank ones stay blank.
  await page.getByRole('button', { name: 'fe — ', exact: false }).first().click();
  const form = page.locator('form').filter({ has: page.locator('[name="allowableS"]') });
  await form.locator('[name="allowableS"]').fill('138');
  await form.locator('[name="loadType"]').selectOption('SUSTAINED');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(row).toHaveAttribute('data-state', 'ready');
  await row.getByRole('button', { name: 'Run shell FE: fe' }).click();
  await expect(row).toHaveAttribute('data-judged', 'judged', { timeout: 120000 });
  await expect(row.locator('[data-role="stress-categories"]')).toHaveAttribute('data-status', 'CALCULATED');
  // Pm = p·Rm/T = 2 × 154 / 12.
  await expect(row.locator('[data-category="PM"]')).toContainText('25.67');
  await expect(row.locator('[data-category="PLPB"]')).toContainText('207.00');
  const waiting = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download record' }).click();
  const record = await readFile(await (await waiting).path(), 'utf8');
  for (const words of ['Allowable stress S', 'SUSTAINED', '(blank)', 'Table 5.6', 'Convergence', 'Verdict', '25.67']) expect(record).toContain(words);
});

test('the local shell FE: verdicts on three meshes, the ends, the limits, and stopping keeps the shown numbers', async ({ page }) => {
  test.setTimeout(180000);
  await open(page, [...host, f('tube', 'annulus', { outerRadius: 40, thickness: 8 }), f('tube-path', 'line-path', { length: 150 }), f('body', 'sweep-annulus', {}, ['tube', 'tube-path']), ...joined,
    f('local', 'physical-shell', { patchRadius: 75, sectors: 24, hostRings: 6, tubeRings: 6, hostE: 200000, hostNu: 0.3, tubeE: 200000, tubeNu: 0.3, pressure: 0, boundary: 'fixed', thrustBasis: 'not-applicable', loadType: 'SUSTAINED', allowableS: 138 }, ['load'])]);
  const row = page.locator('[data-physical-shell="local"]');
  await expect(row).toContainText('as CAESAR II reports them, on the pipe');
  const run = row.getByRole('button', { name: 'Run mechanical shell FE', exact: true });
  await run.click();
  await expect(row).toHaveAttribute('data-judged', 'judged', { timeout: 120000 });
  await expect(row).toHaveAttribute('data-solve-state', 'solved');
  await expect(row).not.toContainText('pending');
  await expect(row.locator('[data-role="fe-sections"] .cv-chip')).toHaveCount(13);
  await expect(row.locator('[data-convergence-plot]')).toHaveCount(13);
  await expect(row.locator('[data-role="fe-ends"]')).toContainText('800 mm and 800 mm from the attachment');
  await expect(row.locator('[data-role="fe-ends-check"]')).toContainText('far enough');
  await expect(row.locator('[data-role="stress-categories"]')).toHaveAttribute('data-status', 'CALCULATED');
  await expect(row.locator('[data-category="PLPB"]')).toContainText('207.00');
  await expect(row.locator('[data-category="PLPB"] .sc__bar')).toHaveCount(1);
  // The load is typed as reported on the pipe: +z pushes the attachment in, so a side with no bending is pressed together outside.
  expect(Number(await row.locator('[data-fe-row="side+-outside"] td').nth(1).textContent())).toBeLessThan(0);
  const peak = JSON.parse(await row.getAttribute('data-solve-result')).maximum.vonMises;
  await expect(row.locator('[data-fe-row="peak"] [data-fe]')).toHaveText(peak.toFixed(2));
  const waiting = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download record' }).click();
  const record = await readFile(await (await waiting).path(), 'utf8');
  for (const words of ['as CAESAR II reports them, on the pipe', 'Distance to the ends', 'Table 5.6', '207.00', 'Balance of the solution', 'Verdict', peak.toFixed(2)]) expect(record).toContain(words);

  await run.click();
  await expect(row).toHaveAttribute('data-judged', 'judging', { timeout: 60000 });
  await row.getByRole('button', { name: 'Cancel physical FE' }).click();
  await expect(row).toHaveAttribute('data-judged', 'not-judged');
  await expect(row.locator('[data-role="fe-not-judged"]')).toContainText('stopped before');
  await expect(row.locator('[data-fe-row="peak"] [data-fe]')).toHaveText(peak.toFixed(2));
});
