import { expect, test } from '@playwright/test';

// Roadmap stage B, step B1: one report for the whole vessel.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('the vessel report has every attachment: summary, layout and each full calculation', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  // One attachment: no vessel report, the usual report covers it.
  await expect(calc.locator('[data-role="vessel-report-actions"]')).toHaveCount(0);

  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  const actions = calc.locator('[data-role="vessel-report-actions"]');
  await expect(actions).toBeVisible();
  // N2 typed in next to L1, so the report has a warning to carry.
  await calc.locator('.wrc__atts [data-attachment="1"]').click();
  await calc.locator('[data-k="attachmentStation"]').fill('2850');
  await calc.locator('[data-k="attachmentAngle"]').fill('170');

  const [download] = await Promise.all([page.waitForEvent('download'), actions.locator('[data-act="downloadVessel"]').click()]);
  expect(download.suggestedFilename()).toBe('vessel-with-two-nozzles-and-a-lug-vessel-report.html');
  const report = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  expect(report).toContain('<h1>WRC 537 local stress, whole vessel: Vessel with two nozzles and a lug</h1>');
  expect(report).toContain('<tr data-row="2" class="gov"><td>L1</td><td>lug 200 × 100 mm</td>');
  expect(report).toContain('Highest stress intensity: L1, 153.38 MPa at Au (Case 1).');
  expect(report).toContain('<li class="warn">N2 and L1 are 10 mm apart edge to edge, under 2.5·√(Rm·T) = 236 mm.</li>');
  expect(report).toContain('<h2>3. Layout</h2>');
  for (const heading of ['<h2>4. Attachment N1: nozzle Ø219.1 mm</h2>', '<h2>5. Attachment N2: nozzle Ø168.3 mm</h2>', '<h2>6. Attachment L1: lug 200 × 100 mm</h2>']) {
    expect(report).toContain(heading);
  }
  expect(report).toContain('<h3>5.1 Geometry and design data</h3>');
  // The selected attachment's own report is still there, and still one attachment.
  const [single] = await Promise.all([page.waitForEvent('download'), calc.locator('.wrc__bar [data-act="download"]').click()]);
  const one = await (await import('node:fs/promises')).readFile(await single.path(), 'utf8');
  expect(one).not.toContain('whole vessel');
  expect(one).toContain('Attachment N2, one of 3 on this shell.');
});
