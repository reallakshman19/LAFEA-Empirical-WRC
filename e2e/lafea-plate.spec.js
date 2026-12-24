import { expect, test } from '@playwright/test';

// The solve and 3-level study run in the page: about 30 s on a fast machine, several times that on a
// shared CI runner or the unbundled dev server.
test.setTimeout(420000);

test('LAFEA plate form: plate with a hole in tension converges and gives Kt ≈ 3', async ({ page }) => {
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => localStorage.removeItem('lafea-emp-app/lafea-plate'));
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  const form = page.locator('[data-role="lafea-plate"]');
  await form.locator('summary').click();
  // Fields that do not apply are hidden
  await expect(form.locator('[data-plate-probe-custom]')).toBeHidden();
  await form.locator('[data-plate="shape"]').selectOption('RECT');
  await expect(form.locator('[data-plate="holeDiameter"]')).toBeHidden();
  await form.locator('[data-plate="shape"]').selectOption('HOLE');
  await expect(form.locator('[data-plate="holeDiameter"]')).toBeVisible();
  // Every input and select has a name for screen readers, the edge table's included.
  await expect(form.locator('[data-edge="LEFT"][data-field="support"]')).toHaveAccessibleName('Left (x = 0) edge: support');
  expect(await form.locator('input:visible, select:visible').evaluateAll((els) => els
    .filter((el) => !el.getAttribute('aria-label') && !el.labels?.length).map((el) => el.outerHTML.slice(0, 80)))).toEqual([]);

  // A plain reason for unusable input, and no model is built
  await form.locator('[data-plate="meshSize"]').fill('5');
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-errors]')).toContainText('too fine');
  await expect(form.locator('[data-plate-act="solve"]')).toBeDisabled();

  // The default Kt example: 400 × 200 mm plate, 20 mm hole, 100 MPa on the right edge, left edge fixed
  await form.locator('[data-plate-act="reset"]').click();
  await expect(form.locator('[data-plate="meshSize"]')).toHaveValue('40');
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-result]')).toContainText('Model built');
  await expect(page.locator('[data-lafea-example-status]')).toContainText('plate with a 20 mm hole');

  await form.locator('[data-plate-act="solve"]').click();
  await expect(form.locator('.app-plate__levels tbody tr')).toHaveCount(3, { timeout: 360000 });
  await expect(form.locator('[data-plate-result]')).toContainText('Convergence passed');
  await expect(form.locator('[data-plate-result]')).toContainText('Results are published');
  const ktText = await form.locator('.app-plate__kt b').textContent();
  const kt = Number(ktText.match(/= (\d+\.\d+)$/)[1]);
  expect(kt).toBeGreaterThan(2.97);
  expect(kt).toBeLessThan(3.08);
  await expect(form.locator('.app-plate__kt')).toContainText('reference 3.02');
  await expect(page.locator('[data-app-view="LAFEA"]')).toContainText('Results are ready for review');

  // Inputs are remembered
  await page.reload();
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  await expect(page.locator('[data-role="lafea-plate"] [data-plate="holeDiameter"]')).toHaveValue('20');
});

test('LAFEA plate form: Certify Kt runs a study on the hole-edge peak and names its verdict', async ({ page }) => {
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => localStorage.removeItem('lafea-emp-app/lafea-plate'));
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  const form = page.locator('[data-role="lafea-plate"]');
  await form.locator('summary').click();
  const kt = form.locator('[data-plate-act="kt"]');
  await expect(kt).toBeDisabled();

  // A rectangular plate has no Kt study
  await form.locator('[data-plate="shape"]').selectOption('RECT');
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-result]')).toContainText('Model built');
  await expect(kt).toBeHidden();

  // A small plate with a hole (100 × 50 mm, d = 20 mm, h = 20 mm): about 30 s in Node.
  // Its planned 3.75° segment at h = 10 mm does not mesh cleanly, so a nearby angle is used (marked *).
  await form.locator('[data-plate="shape"]').selectOption('HOLE');
  await form.locator('[data-plate="length"]').fill('100');
  await form.locator('[data-plate="height"]').fill('50');
  await form.locator('[data-plate="meshSize"]').fill('20');
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-result]')).toContainText('Model built');
  await expect(kt).toBeEnabled();
  await kt.click();
  const result = form.locator('[data-plate-kt]');
  await expect(result.locator('[data-role="kt-levels"] tbody tr')).toHaveCount(3, { timeout: 360000 });
  await expect(result.locator('[data-role="kt-levels"] tbody tr').nth(1)).toContainText('3.375° *');
  const verdict = result.locator('[data-role="kt-verdict"]');
  await expect(verdict).toContainText('convergence study');
  await expect(verdict).toHaveAttribute('data-kt-status', 'NOT_CERTIFIED');
  await expect(verdict).toContainText('DIVERGENT');
  await expect(verdict).toContainText('Reference 3.726');
  await expect(kt).toBeEnabled();
});

test('LAFEA plate form: plane strain (Phase 8.3) reports σz = ν(σx + σy) and is remembered', async ({ page }) => {
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => localStorage.removeItem('lafea-emp-app/lafea-plate'));
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  const form = page.locator('[data-role="lafea-plate"]');
  await form.locator('summary').click();
  const analysis = form.locator('[data-plate="formulation"]');
  await expect(analysis).toHaveValue('PLANE_STRESS');
  await expect(analysis).toHaveAccessibleName(/^Analysis/u);

  // Plane strain is refused near ν = 0.5, with a plain reason
  await analysis.selectOption('PLANE_STRAIN');
  await form.locator('[data-plate="poissonRatio"]').fill('0.45');
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-errors]')).toContainText('Plane strain here needs Poisson\'s ratio below 0.45');
  await expect(form.locator('[data-plate-act="solve"]')).toBeDisabled();

  // Uniaxial strain: a 400 × 200 mm plate on rollers, 100 MPa on the right edge; exact σz = 0.3 × 100 = 30 MPa
  await form.locator('[data-plate="poissonRatio"]').fill('0.3');
  await form.locator('[data-plate="shape"]').selectOption('RECT');
  await form.locator('[data-edge="LEFT"][data-field="support"]').selectOption('ROLLER_X');
  await form.locator('[data-edge="BOTTOM"][data-field="support"]').selectOption('ROLLER_Y');
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-result]')).toContainText('Model built');
  await expect(page.locator('[data-lafea-example-status]')).toContainText('plane strain');
  await form.locator('[data-plate-act="solve"]').click();
  await expect(form.locator('.app-plate__levels tbody tr')).toHaveCount(3, { timeout: 360000 });
  await expect(form.locator('[data-role="plate-formulation"]')).toContainText('Plane strain (thick or long body, εz = 0)');
  await expect(form.locator('[data-plate-result]')).toContainText('Convergence passed');
  await expect(form.locator('[data-role="plate-sigma-z"]')).toContainText('σz = ν(σx + σy) = 30.00 MPa');
  await expect(form.locator('[data-role="plate-sigma-z"]')).toContainText('near the plate centre');

  // The choice is remembered
  await page.reload();
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  await expect(page.locator('[data-role="lafea-plate"] [data-plate="formulation"]')).toHaveValue('PLANE_STRAIN');
});

test('LAFEA plate form: a material fills E and ν from II-D, says where they came from, and marks an override', async ({ page }) => {
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => localStorage.removeItem('lafea-emp-app/lafea-plate'));
  await page.goto('/index.html#LAFEA');
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  const form = page.locator('[data-role="lafea-plate"]');
  await form.locator('summary').click();
  const box = (key) => form.locator(`[data-plate="${key}"]`);
  const source = (key) => form.locator(`[data-plate-source="${key}"]`);
  await expect(box('elasticModulus')).toHaveValue('200000');
  await expect(source('elasticModulus')).toHaveText('Source: Example (a round value for steel)');

  // Without a temperature E is asked for, not guessed.
  await box('material').selectOption('18Cr–8Ni');
  await expect(box('elasticModulus')).toHaveValue('');
  await expect(source('temperature')).toHaveText('INPUT_REQUIRED');
  await expect(box('temperature')).toHaveAttribute('aria-invalid', 'true');
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-errors]')).toContainText('Young\'s modulus E must be a positive number');

  await box('temperature').fill('200');
  await expect(box('elasticModulus')).toHaveValue('183000');
  await expect(box('poissonRatio')).toHaveValue('0.31');
  await expect(source('elasticModulus')).toContainText('II-D (metric), 2023, Table TM-1, p. 1148');
  await expect(box('elasticModulus')).toHaveAccessibleDescription(/Table TM-1/);
  await form.locator('[data-plate-act="build"]').click();
  await expect(form.locator('[data-plate-result]')).toContainText('Model built');

  // A typed E is marked, and a new temperature leaves it alone. The units change the words only.
  await box('elasticModulus').fill('180000');
  await box('temperature').fill('100');
  await expect(box('elasticModulus')).toHaveValue('180000');
  await expect(source('elasticModulus')).toContainText(/^Override: .* gives 189000 MPa$/);
  await form.locator('[data-plate-units]').selectOption('US');
  await expect(box('temperature')).toHaveValue('212');
  await expect(source('elasticModulus')).toContainText(/gives \d+ psi$/);

  await page.reload();
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  await expect(box('material')).toHaveValue('18Cr–8Ni');
  await expect(box('temperature')).toHaveValue('212');
});
