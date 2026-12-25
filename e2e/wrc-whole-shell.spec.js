import { expect, test } from '@playwright/test';

// Roadmap 3.4b (docs/VESSEL-MESH.md section 5): every attachment in one shell model, on request. To keep CI short the example's two nozzles
// stand 45° apart on a short, stout shell; the same vessel as scripts/wrc-whole-shell-check.mjs.
test('the whole shell: alone and together, judged, no WRC number changes; new inputs clear it, cancel stops it', async ({ page }) => {
  test.setTimeout(420_000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await expect(calc.locator('.wrc__vessel tbody tr')).toHaveCount(3);

  // The example as it is: two load case names, and the table says which attachment has no case of a name.
  const box = calc.locator('[data-role="whole-shell"]');
  await box.locator('summary').click();
  const status = box.locator('[data-slot="wholeStatus"]');
  await expect(status).toContainText('6 solves');
  await box.locator('[data-act="runWholeShell"]').click();
  await expect(status).toContainText('Solving 1 of 6: the whole shell…');
  await box.locator('[data-act="cancelWholeShell"]').click();
  await expect(status).toContainText('Cancelled.');
  await expect(box.locator('[data-act="runWholeShell"]')).toBeVisible();

  await page.evaluate(() => {
    const key = 'lafea-emp-app/wrc-vessel'; const v = JSON.parse(localStorage.getItem(key));
    v.attachments.length = 2; v.active = 0;
    Object.assign(v.shell, { shellOutsideDiameter: 1000, shellThickness: 20, cylinderLength: 1500 });
    Object.assign(v.attachments[0], { attachmentStation: 750, attachmentAngle: 0 });
    Object.assign(v.attachments[1], { attachmentStation: 750, attachmentAngle: 45 });
    localStorage.setItem(key, JSON.stringify(v));
  });
  await page.reload();
  await expect(calc.locator('.wrc__vessel tbody tr')).toHaveCount(2);
  const wrcBefore = await calc.locator('.wrc__vessel').innerText();
  await box.locator('summary').click();
  await expect(status).toContainText('5 solves');
  await box.locator('[data-act="runWholeShell"]').click();
  const rows = box.locator('[data-role="whole-shell-table"] tbody tr');
  await expect(rows).toHaveCount(2, { timeout: 120_000 });
  await expect(status).toContainText('Solved on the current inputs.', { timeout: 300_000 });
  await expect(rows.nth(0)).toContainText('N1');
  await expect(rows.nth(0).locator('td').nth(2)).toContainText('33.34');
  await expect(rows.nth(0).locator('td').nth(3)).toContainText('31.41');
  await expect(rows.nth(0).locator('td').nth(4)).toHaveText('−6 %');
  await expect(rows.nth(1).locator('td').nth(4)).toHaveText('+13 %');
  for (const i of [0, 1]) await expect(rows.nth(i).locator('.cv-chip')).toHaveAttribute('data-verdict', /^(PASS|NOT_CONVERGED)$/u);
  expect(await calc.locator('.wrc__vessel').innerText()).toBe(wrcBefore);

  // Another place for N1: nothing is shown for it until it is solved; back again, the answer kept is shown.
  await calc.locator('[data-k="attachmentStation"]').fill('740');
  await expect(rows).toHaveCount(0);
  await expect(status).toContainText('5 solves');
  await calc.locator('[data-k="attachmentStation"]').fill('750');
  await expect(rows).toHaveCount(2);

  // One on top of the other: refused in words, by name.
  await calc.locator('[data-k="attachmentAngle"]').fill('45');
  await expect(status).toContainText('N1 and N2 overlap');
  await expect(box.locator('[data-act="runWholeShell"]')).toBeDisabled();
});
