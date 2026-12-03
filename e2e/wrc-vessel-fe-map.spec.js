import { expect, test } from '@playwright/test';

// Phase 7, step 7.2: the shell-FE field on the unrolled shell, next to the estimate, on one colour scale.
// To keep CI short, only one small nozzle (N2 of the example vessel) is solved.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('the FE field is drawn next to the estimate, says what it covers, and the probe reads both', async ({ page }) => {
  test.setTimeout(240_000);
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await calc.locator('.wrc__vessel tbody tr').nth(1).getByRole('button', { name: 'N2' }).click();
  await calc.locator('.wrc__unrolled summary').click();
  const estimate = calc.locator('svg[data-view="unrolled"]');
  await expect(estimate.locator('[data-role="stress-map"]')).toHaveCount(1);
  const estimateBefore = await calc.locator('[data-slot="unrolled"]').innerHTML();

  // Shown before any FE run: it says there is nothing yet.
  const view = calc.locator('[data-role="fe-map-view"]');
  await expect(view).toBeHidden();
  await calc.locator('[data-act="feMapToggle"]').check();
  await expect(view.locator('[data-role="fe-map-empty"]')).toBeVisible();

  // Solve N2 only (selected above).
  const box = calc.locator('[data-role="vessel-fe"]');
  await box.locator('summary').click();
  await box.locator('[data-act="vfeOnly"]').check();
  await box.locator('[data-act="runVesselFe"]').click();
  await expect(box.locator('[data-role="vessel-fe-table"] tbody tr').first()).toHaveAttribute('data-fe-state', 'done', { timeout: 200_000 });

  const fe = view.locator('svg[data-view="unrolled-fe"]');
  await expect(fe.locator('[data-role="fe-map"] path').first()).toBeAttached();
  await expect(fe.locator('[tabindex]')).toHaveCount(0); // a picture: nothing to move
  await expect(view.locator('[data-role="fe-map-legend"]')).toContainText('Shell FE stress intensity (MPa)');
  await expect(view.locator('[data-role="fe-map-caption"]')).toContainText('FE shown for N2 its load case. No FE yet for N1, L1.');
  await expect(view.locator('[data-role="fe-map-caption"]')).toContainText('Same colours as the estimate above');
  // The estimate is exactly as it was.
  expect(await calc.locator('[data-slot="unrolled"]').innerHTML()).toBe(estimateBefore);

  // The probe, over the FE drawing just outside N2's footprint: both readings.
  const n2 = fe.locator('[data-move="1"] .vunroll__foot');
  await n2.scrollIntoViewIfNeeded();
  const b = await n2.boundingBox();
  await page.mouse.move(b.x + b.width + 2, b.y + b.height / 2);
  const probe = calc.locator('[data-role="stress-probe"]');
  await expect(probe).toContainText(/estimated .* MPa/u);
  await expect(probe).toContainText(/Shell FE: \d+(\.\d)? MPa, from N2's model \(no pressure or Kn\/Kb\)\./u);
  // Over the estimate at the same point.
  const e2 = estimate.locator('[data-move="1"] .vunroll__foot');
  await e2.scrollIntoViewIfNeeded();
  const eb = await e2.boundingBox();
  await page.mouse.move(eb.x + eb.width + 2, eb.y + eb.height / 2);
  await expect(probe).toContainText(/Shell FE: \d+(\.\d)? MPa, from N2's model/u);
  // Far from every attachment: no FE there.
  const sb = await estimate.locator('.vunroll__surface').boundingBox();
  await page.mouse.move(sb.x + 4, sb.y + sb.height / 2);
  await expect(probe).toContainText('Shell FE: none here (outside every FE patch).');

  // Hidden again.
  await calc.locator('[data-act="feMapToggle"]').uncheck();
  await expect(view).toBeHidden();
});
