import { expect, test } from '@playwright/test';

// Roadmap 2.5: Open CASCADE (LGPL 2.1) ships with this page, so the page names it, offers the source and has every licence text.
const LINE = 'Exact geometry uses Open CASCADE Technology (LGPL 2.1 with the Open CASCADE exception).';

for (const size of [{ width: 1400, height: 900 }, { width: 900, height: 800 }]) {
  test(`the licence line is in view at ${size.width} px, and opens the full notice`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/modeller.html');
    await page.getByRole('button', { name: 'Sample: nozzle through a pipe wall' }).click();
    await expect(page.locator('[data-wrc-screen="nozzle-wrc"]')).toHaveAttribute('data-state', 'calculated', { timeout: 60000 });
    const line = page.locator('.model-results > .model-licence-line');
    await expect(line).toContainText(LINE);
    await expect(line).toBeInViewport({ ratio: 1 });
    await line.getByRole('button', { name: 'Licences and source' }).click();
    const notice = page.getByRole('dialog', { name: 'Licences and source of the local stress modeller' });
    await expect(notice).toContainText('For at least three years');
    await expect(notice.getByRole('link', { name: /commit bb368e27/ })).toHaveAttribute('href', /Open-Cascade-SAS\/OCCT\/tree\/bb368e27/);
    await expect(notice.locator('details')).toHaveCount(10);
    await notice.getByText('GNU Lesser General Public License 2.1').click();
    await expect(notice.locator('details[open] pre')).toContainText('END OF TERMS AND CONDITIONS');
    await notice.getByRole('button', { name: 'Close' }).click();
    await expect(notice).toBeHidden();
  });
}

test('the licence line is also in Settings', async ({ page }) => {
  await page.goto('/modeller.html');
  await page.locator('#model-settings summary').click();
  await expect(page.locator('.model-settings__panel .model-licence-line')).toContainText(LINE);
});
