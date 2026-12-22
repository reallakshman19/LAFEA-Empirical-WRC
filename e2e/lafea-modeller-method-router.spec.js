import { expect, test } from '@playwright/test';

// Roadmap 2.2: the Results card names the method for each attachment, as the vessel tab would, and why.
const rows = (page) => page.locator('[data-role="method-router"] [data-route]');
async function sample(page, name) {
  await page.goto('/modeller.html');
  await page.getByRole('button', { name }).click();
}

for (const [name, route, words] of [
  ['Sample: solid trunnion on a pipe', 'trunnion-wrc', 'Trunnion: WRC 537 Table 5 curves'],
  ['Sample: nozzle through a pipe wall', 'nozzle-wrc', 'Nozzle: WRC 537 Table 5 curves'],
]) {
  test(`${name}: WRC 537, with its reason`, async ({ page }) => {
    await sample(page, name);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toHaveAttribute('data-route', route);
    await expect(rows(page)).toHaveAttribute('data-engine', 'WRC537');
    await expect(rows(page)).toHaveAttribute('data-vessel-method', 'WRC_ROUND');
    await expect(rows(page)).toContainText(words);
    await expect(page.locator(`[data-wrc-screen="${route}"]`)).toHaveAttribute('data-state', 'calculated');
  });
}

test('a trunnion made too large for WRC 537 is sent to its own FE, which runs from here; Undo sends it back', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/modeller.html');
  await page.evaluate(() => localStorage.setItem('lafea-emp-app/pipe-trunnion/case', JSON.stringify({ pad: { on: false }, loads: { FA: 5000, FL: 1000, FC: 800, ML: 0, MC: 0, MT: 0 } })));
  await sample(page, 'Sample: solid trunnion on a pipe');
  await page.locator('[data-feature="trunnion-placed"]').click();
  await page.locator('#fields [name="offset"]').fill('-40');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await page.locator('[data-feature="trunnion-body"]').click();
  await page.locator('#fields [name="radius"]').fill('80');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(rows(page)).toHaveAttribute('data-engine', 'TRUNNION_TAB');
  await expect(rows(page)).toContainText("Kellogg and the Pipe trunnion tab's shell FE");
  await expect(rows(page)).toContainText('is outside 0.05–0.5');
  await page.getByRole('button', { name: 'Run the trunnion shell FE' }).click();
  await expect(page.locator('[data-role="trunnion-link-results"] td[data-fe]')).toHaveCount(2, { timeout: 90000 }); // no pad: the weld alone
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(rows(page)).toHaveAttribute('data-engine', 'WRC537');
  await expect(page.locator('[data-role="trunnion-link-results"]')).toBeEmpty();
});
