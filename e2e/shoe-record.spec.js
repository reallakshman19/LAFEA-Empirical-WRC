import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

// Roadmap R5.3 (docs/SHOE-RECORD.md): Input required names a blank input; the validation record to download, with
// its sketch and its benchmark cases.
test('the pipe shoe tab: input required and the validation record', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  const shoe = page.locator('[data-empirical-subview="SHOE"]');

  await shoe.locator('[data-sk="pipe.wall"]').fill('');
  await expect(shoe.locator('[data-role="shoe-problems"]')).toContainText('Input required: The pipe wall.');
  await shoe.locator('[data-sk="pipe.wall"]').fill('9.27');
  await expect(shoe.locator('[data-role="shoe-problems"]')).not.toContainText('Input required');

  const download = page.waitForEvent('download');
  await shoe.getByRole('button', { name: 'Download record' }).click();
  const html = await readFile(await (await download).path(), 'utf8');
  expect(html).toContain('Pipe shoe: validation record');
  expect(html).toContain('6 of 6 cases pass');
  expect(html).toContain('data-role="shoe-sketch"');
  expect(html).toContain('Kellogg 3810 Table A');
});
