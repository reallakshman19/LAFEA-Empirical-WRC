import { expect, test } from '@playwright/test';

// The Pipe external pressure tab: CS-2 as a material table for UG-28 (docs/EXTERNAL-PRESSURE-MORE.md), and the
// half-pipe jacket (Appendix EE) and stayed plate (UG-47) checks with their own inputs, apart from the FE.
test('the pipe external pressure tab: CS-2, the half-pipe jacket and the stayed plate', async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await page.locator('#empirical-tab-EXTPRESSURE').click();
  const tab = page.locator('[data-empirical-subview="EXTPRESSURE"]');

  // CS-2 at 20 °C: its "up to 150 °C" curve. The example pipe's A, 2.574e-4, is on that curve (it starts at 1.76e-5).
  await tab.locator('[data-ep="ug28.chart"]').selectOption('CS-2');
  await tab.locator('[data-ep="ug28.temperature"]').fill('20');
  const shell = tab.locator('[data-role="ug28-shell-table"]');
  await expect(shell).toContainText('Factor B');
  await expect(tab.locator('[data-role="ug28-shell-verdict"]')).toBeVisible();
  await tab.locator('[data-ep="ug28.temperature"]').fill('500');
  await expect(tab.locator('[data-role="ug28-shell-error"]')).toContainText('outside the CS-2 temperatures');

  // The jacket and stayed plate: the example's values, K asked for, then 262 psi with K 105.
  await tab.locator('[data-role="jacket-stays"] > summary').click();
  await expect(tab.locator('[data-role="jacket-needs-k"]')).toContainText('Factor K is needed');
  await expect(tab.locator('[data-source="jacket.K"]')).toHaveText('Source: Blank');
  await tab.locator('[data-ep="jacket.K"]').fill('105');
  await expect(tab.locator('[data-source="jacket.K"]')).toHaveText('Source: Typed');
  await expect(tab.locator('[data-role="jacket-table"]')).toContainText('1.8074 MPa'); // 262 psi: 1.5 × 126.5196 / 105
  await expect(tab.locator('[data-role="jacket-verdict"]')).toContainText('acceptable by Appendix EE');
  await expect(tab.locator('[data-role="stays-table"]')).toContainText('152.82 mm'); // 6.016 in
  await expect(tab.locator('[data-role="stays-plate-verdict"]')).toContainText('acceptable by UG-47');
  await expect(tab.locator('[data-role="jacket-stays-limits"] li')).toHaveCount(6);
  await expect(tab.locator('[data-role="jacket-stays-limits"]')).toContainText('Appendix 1-8');

  // A pitch over the limit fails, and a blank input is named in words.
  await tab.locator('[data-ep="stays.p"]').fill('160');
  await expect(tab.locator('[data-role="stays-plate-verdict"]')).toContainText('not acceptable by UG-47');
  await tab.locator('[data-ep="jacket.tv"]').fill('');
  await expect(tab.locator('[data-role="jacket-problems"]')).toContainText('Shell wall used');
});
