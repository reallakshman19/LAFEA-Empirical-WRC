import { expect, test } from '@playwright/test';

// The two sample icons in the modeller toolbar each load a whole model, and its WRC 537 screen is calculated.
test('the sample icons load the trunnion and the nozzle models', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  const samples = page.getByRole('group', { name: 'Load a sample model' });
  for (const [name, count, screen] of [
    ['Sample: solid trunnion on a pipe', '9 / 9 features', 'trunnion-wrc'],
    ['Sample: nozzle through a pipe wall', '14 / 14 features', 'nozzle-wrc'],
  ]) {
    await samples.getByRole('button', { name }).click();
    await expect(page.locator('#feature-count')).toHaveText(count);
    await expect(page.locator(`[data-wrc-screen="${screen}"]`)).toHaveAttribute('data-state', 'calculated', { timeout: 60000 });
    await expect(page.locator(`[data-wrc-screen="${screen}"]`)).toContainText('SOURCE_QUALIFIED');
  }
});
