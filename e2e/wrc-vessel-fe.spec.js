import { expect, test } from '@playwright/test';

// Phase 7, step 7.1 (decision 14: one FE model per attachment): shell FE for every attachment, on request.
// To keep CI short, only one small nozzle is solved; cancel is checked on the whole vessel.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('FE for the selected attachment: progress, result next to WRC 537, no WRC number changes, reused by the single check', async ({ page }) => {
  test.setTimeout(240_000);
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  const vesselRows = calc.locator('.wrc__vessel tbody tr');
  await expect(vesselRows).toHaveCount(3);
  const wrcBefore = await calc.locator('.wrc__vessel').innerText();

  const box = calc.locator('[data-role="vessel-fe"]');
  await box.locator('summary').click();
  const table = box.locator('[data-role="vessel-fe-table"] tbody tr');
  await expect(table).toHaveCount(3);
  await expect(table.nth(0)).toContainText('not run');
  await expect(box.locator('[data-slot="vfeStatus"]')).toContainText('3 runs, 3 still to solve');

  // Only N2 (selected from the vessel table).
  await vesselRows.nth(1).getByRole('button', { name: 'N2' }).click();
  await box.locator('[data-act="vfeOnly"]').check();
  await expect(table).toHaveCount(1);
  await box.locator('[data-act="runVesselFe"]').click();
  await expect(box.locator('[data-act="cancelVesselFe"]')).toBeVisible();
  await expect(box.locator('[data-slot="vfeStatus"]')).toContainText('Solving 1 of 1: N2, Operating');
  await expect(calc.locator('[data-act="runFe"]')).toBeDisabled();

  await expect(table.nth(0)).toHaveAttribute('data-fe-state', 'done', { timeout: 200_000 });
  await expect(table.nth(0)).toContainText('58.64');
  // FE 81.05 (FE / WRC 1.38) at its true place along the shell (docs/VESSEL-MESH.md section 5, 2026-12-25); 81.62 and 1.39 as
  // if it stood as far from the other end.
  await expect(table.nth(0)).toContainText('81.05');
  await expect(table.nth(0)).toContainText('1.38');
  // The number comes first; the two meshes that judge it follow (roadmap 1.1).
  await expect(table.nth(0).locator('.cv-cell')).toContainText('Judging');
  await expect(box.locator('[data-slot="vfeStatus"]')).toContainText('All 1 runs are solved', { timeout: 200_000 });
  await expect(table.nth(0).locator('.cv-chip')).toHaveAttribute('data-verdict', /^(PASS|NOT_CONVERGED)$/u);
  await expect(table.nth(0)).toContainText('81.05'); // unchanged by them
  await expect(box.locator('[data-act="runVesselFe"]')).toBeVisible();
  expect(await calc.locator('.wrc__vessel').innerText()).toBe(wrcBefore);

  // The single cross-check for N2 shows the same result without solving again.
  await expect(calc.locator('.wrc__fetable caption')).toContainText('FE 81.05 at Du');
  await calc.locator('[data-act="runFe"]').click();
  await expect(calc.locator('.wrc__fetable caption')).toContainText('FE 81.05 at Du');

  // A change to N2 makes its row "not run" again; changing it back shows the kept result.
  await calc.locator('[data-k="attachmentStation"]').fill('2500');
  await expect(table.nth(0)).toHaveAttribute('data-fe-state', 'none');
  await calc.locator('[data-k="attachmentStation"]').fill('2400');
  await expect(table.nth(0)).toHaveAttribute('data-fe-state', 'done');
});

test('FE for every attachment can be cancelled, and nothing is kept from the cancelled run', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  const box = calc.locator('[data-role="vessel-fe"]');
  await box.locator('summary').click();
  await box.locator('[data-act="runVesselFe"]').click();
  await expect(box.locator('[data-slot="vfeStatus"]')).toContainText('Solving 1 of 3: N1, Operating');
  await box.locator('[data-act="cancelVesselFe"]').click();
  await expect(box.locator('[data-act="runVesselFe"]')).toBeVisible();
  await expect(box.locator('[data-act="cancelVesselFe"]')).toBeHidden();
  await expect(box.locator('[data-slot="vfeStatus"]')).toContainText('3 runs, 3 still to solve');
  await expect(box.locator('[data-role="vessel-fe-table"] tbody tr[data-fe-state="none"]')).toHaveCount(3);
  await expect(calc.locator('[data-role="wrc-live"]')).toContainText('Shell FE for every attachment cancelled: 0 solved, 3 not run.');
});
