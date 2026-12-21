import { expect, test } from '@playwright/test';

// The Pipe external pressure tab: CS-2 as a material table for UG-28 (docs/EXTERNAL-PRESSURE-MORE.md), and the
// stayed plate check (UG-47) with its own inputs, apart from the FE.
test('the pipe external pressure tab: CS-2 and the stayed plate', async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await page.locator('#empirical-tab-EXTPRESSURE').click();
  const tab = page.locator('[data-empirical-subview="EXTPRESSURE"]');

  // CS-2 at 20 °C: its "up to 150 °C" curve. The example pipe's A, 2.574e-4, is on that curve (it starts at 1.76e-5).
  await tab.locator('[data-ep="ug28.chart"]').selectOption('CS-2');
  await tab.locator('[data-ep="ug28.temperature"]').fill('20');
  await expect(tab.locator('[data-role="ug28-shell-table"]')).toContainText('Factor B');
  await expect(tab.locator('[data-role="ug28-shell-verdict"]')).toBeVisible();
  await tab.locator('[data-ep="ug28.temperature"]').fill('500');
  await expect(tab.locator('[data-role="ug28-shell-error"]')).toContainText('outside the CS-2 temperatures');

  // The stayed plate: the example's values (6.016 in, 5,500 psi), then a pitch over the limit, then a blank input.
  await tab.locator('[data-role="stayed-plate"] > summary').click();
  await expect(tab.locator('[data-source="stays.C"]')).toHaveText('Source: Example (not from a workbook)');
  await expect(tab.locator('[data-role="stays-table"]')).toContainText('152.82 mm'); // 6.016 in
  await expect(tab.locator('[data-role="stays-table"]')).toContainText('37.92 MPa'); // 5,500 psi
  await expect(tab.locator('[data-role="stays-plate-verdict"]')).toContainText('acceptable by UG-47');
  await expect(tab.locator('[data-role="stays-limits"] li')).toHaveCount(3);
  await expect(tab.locator('[data-role="stays-limits"]')).toContainText('Appendix 1-8');
  await tab.locator('[data-ep="stays.p"]').fill('160');
  await expect(tab.locator('[data-source="stays.p"]')).toHaveText('Source: Typed');
  await expect(tab.locator('[data-role="stays-plate-verdict"]')).toContainText('not acceptable by UG-47');
  await tab.locator('[data-ep="stays.C"]').fill('');
  await expect(tab.locator('[data-role="stays-problems"]')).toContainText('Factor C');
});
