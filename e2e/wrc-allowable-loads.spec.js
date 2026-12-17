import { expect, test } from '@playwright/test';

// Step L2 (decision 24): allowable loads and what to change, checked against the app's own code check.

const KEYS = ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'];

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const calcOf = (page) => page.locator('[data-empirical-subview="WRC"]');
async function findLimits(calc) {
  const box = calc.locator('[data-role="allowable-loads"]');
  if (!(await box.evaluate((d) => d.open))) await box.locator('summary').click();
  await box.locator('[data-act="limitsRun"]').click();
  await expect(box.locator('[data-role="limits-factor"]')).toBeVisible({ timeout: 20000 });
  return box;
}
const verdict = (calc) => calc.locator('[data-slot="check"] h3');

test('the factor shown is where the code check turns from PASS to FAIL, and a change makes it stale', async ({ page }) => {
  const calc = calcOf(page);
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  const box = await findLimits(calc);
  await expect(box.locator('[data-role="limits-factor"]')).toHaveAttribute('data-status', 'NO_CHECK');

  await calc.locator('[data-k="allowableS"]').fill('138');
  await expect(box.locator('[data-role="limits-stale"]')).toBeVisible();
  await findLimits(calc);
  const factorP = box.locator('[data-role="limits-factor"]');
  await expect(factorP).toHaveAttribute('data-status', 'OK');
  await expect(factorP).toContainText('can be multiplied by');
  await expect(box.locator('[data-role="limits-table"] tbody tr')).toHaveCount(6);
  await expect(box.locator('[data-role="limits-shell"]')).toHaveAttribute('data-status', 'PASSES');
  const k = Number(await factorP.getAttribute('data-factor'));
  expect(k).toBeGreaterThan(1);

  const loads = {};
  for (const key of KEYS) loads[key] = Number(await calc.locator(`[data-load="${key}"]`).inputValue());
  const setLoads = async (f) => { for (const key of KEYS) await calc.locator(`[data-load="${key}"]`).fill(String(loads[key] * f)); };
  await setLoads(k * 0.999);
  await expect(verdict(calc)).toContainText('PASS');
  await expect(box.locator('[data-role="limits-stale"]')).toBeVisible();
  await setLoads(k * 1.001);
  await expect(verdict(calc)).toContainText('FAIL');
});

test('each load on its own, and the shell thickness that passes every attachment', async ({ page }) => {
  const calc = calcOf(page);
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await calc.locator('[data-k="allowableS"]').fill('20');
  await calc.locator('[data-k="designPressure"]').fill('0.3');
  const box = await findLimits(calc);

  // The largest P on its own, the others zero.
  const plusP = Number(await box.locator('[data-load-limit="P"] td[data-value]').first().getAttribute('data-value'));
  expect(plusP).toBeGreaterThan(0);
  const shell = box.locator('[data-role="limits-shell"]');
  await expect(shell).toHaveAttribute('data-status', 'FOUND');
  await expect(shell).toContainText('all 3 attachments');
  const t = Number(await shell.getAttribute('data-value'));
  for (const key of KEYS) await calc.locator(`[data-load="${key}"]`).fill('0');
  await calc.locator('[data-load="P"]').fill(String(plusP * 0.999));
  await expect(verdict(calc)).toContainText('PASS');
  await calc.locator('[data-load="P"]').fill(String(plusP * 1.001));
  await expect(verdict(calc)).toContainText('FAIL');

  // The shell thickness found, with the example's own loads: every attachment passes; half a millimetre less, one fails.
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await calc.locator('[data-k="allowableS"]').fill('20');
  await calc.locator('[data-k="designPressure"]').fill('0.3');
  const atts = calc.locator('.wrc__atts [data-attachment]');
  const verdicts = async () => {
    const out = [];
    for (let i = 0; i < 3; i += 1) { await atts.nth(i).click(); out.push((await verdict(calc).textContent()).includes('PASS')); }
    return out;
  };
  await calc.locator('[data-k="shellThickness"]').fill(String(t));
  expect(await verdicts()).toEqual([true, true, true]);
  await calc.locator('[data-k="shellThickness"]').fill(String(t - 0.5));
  expect((await verdicts()).includes(false)).toBe(true);
});

test('loads entered in global axes get their limits in global axes', async ({ page }) => {
  const calc = calcOf(page);
  await calc.locator('[data-act="example"]').selectOption('VESSEL:CAESAR_GLOBAL');
  await calc.locator('[data-k="allowableS"]').fill('138');
  const box = await findLimits(calc);
  await expect(box.locator('[data-role="limits-factor"]')).toHaveAttribute('data-status', 'OK');
  await expect(box.locator('[data-role="limits-table"] tbody th')).toHaveText(['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz']);
  await expect(box.locator('[data-role="limits-table"] caption')).toContainText('global axes');
});
