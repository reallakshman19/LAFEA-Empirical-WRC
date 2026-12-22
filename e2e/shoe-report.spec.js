import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Decision 25, batch 6c (SHOE-B6-AC2): the pipe-shoe report holds every number on the screen.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
});

const shoeOf = (page) => page.locator('[data-empirical-subview="SHOE"]');
const NUMBER = /-?\d+(?:\.\d+)?/gu;
const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/u, '').replace(/<[^>]+>/gu, ' ').replace(/&amp;/gu, '&').replace(/\s+/gu, ' ');

test('every number on the screen is in the downloaded report, for every load case, with supports and sizes', async ({ page }) => {
  const shoe = shoeOf(page);
  const supports = shoe.locator('[data-role="shoe-supports"]');
  await supports.locator('summary').click();
  await supports.locator('[data-spaste="text"]').fill('Support\tCase\tW\tWL\tWC\n100\tThermal\t21\t3\t1\n110\tOccasional\t26\t30\t21');
  await supports.locator('[data-act="supportsPaste"]').click();
  const sizes = shoe.locator('[data-role="shoe-sizes"]');
  await sizes.locator('summary').click();
  await sizes.locator('[data-zpaste="text"]').fill('Size\tOD\tWall\n6"\t168.28\t7.11\n10"\t273.05\t9.27');
  await sizes.locator('[data-act="sizesPaste"]').click();
  await sizes.locator('[data-zpaste="factor"]').check();
  await shoe.locator('[data-role="shoe-limits"] summary').click();
  await expect(shoe.locator('[data-limit-case]')).toHaveCount(3);

  const shown = new Set();
  const collect = async (selector) => {
    for (const t of await shoe.locator(selector).allInnerTexts()) for (const n of t.match(NUMBER) ?? []) shown.add(n);
  };
  await collect('[data-role="shoe-cases"] td');
  await collect('[data-role="shoe-limits-table"] td');
  await collect('[data-role="shoe-supports-table"] td');
  await collect('[data-role="shoe-sizes-table"] td');
  const cases = await shoe.locator('[data-case-result]').count();
  for (let i = 0; i < cases; i += 1) {
    await shoe.locator(`[data-case-result="${i}"] [data-act="pickCase"]`).click();
    await expect(shoe.locator('[data-case-result].is-gov')).toHaveAttribute('data-case-result', String(i));
    await collect('[data-slot="detail"] td');
    await collect('[data-slot="detail"] caption');
    await collect('[data-role="shoe-wrc"]');
  }
  expect(shown.size).toBeGreaterThan(80);

  const [download] = await Promise.all([page.waitForEvent('download'), shoe.locator('[data-act="downloadReport"]').click()]);
  expect(download.suggestedFilename()).toBe('pipe-shoe-pipe-shoe-report.html');
  const report = textOf(readFileSync(await download.path(), 'utf8'));
  const inReport = new Set(report.match(NUMBER));
  const missing = [...shown].filter((n) => !inReport.has(n));
  expect(missing).toEqual([]);
  expect(report).toContain('Kellogg line-load method');
  expect(report).toContain('Prepared by / date');
});

test('Print report opens the report in a new window', async ({ page }) => {
  const shoe = shoeOf(page);
  await page.evaluate(() => { window.print = () => {}; });
  const [popup] = await Promise.all([page.waitForEvent('popup'), shoe.locator('[data-act="printReport"]').click()]);
  await popup.evaluate(() => { window.print = () => {}; });
  await expect(popup.locator('h1')).toHaveText('Pipe shoe: Pipe shoe');
  await expect(popup.locator('[data-role="report-verdict"]')).toContainText('PASS');
  await expect(popup.locator('table[data-role="report-kellogg"]')).toHaveCount(3);
});

// Roadmap R5.3 (docs/SHOE-RECORD.md): Input required names a blank input; the validation record to download, with
// its sketch and its benchmark cases.
test('Input required names a blank input, and the validation record downloads with its sketch and benchmark cases', async ({ page }) => {
  const shoe = shoeOf(page);
  await shoe.locator('[data-sk="pipe.wall"]').fill('');
  await expect(shoe.locator('[data-role="shoe-problems"]')).toContainText('Input required: The pipe wall.');
  await shoe.locator('[data-sk="pipe.wall"]').fill('9.27');
  await expect(shoe.locator('[data-role="shoe-problems"]')).toHaveCount(0);

  const download = page.waitForEvent('download');
  await shoe.getByRole('button', { name: 'Download record' }).click();
  const html = readFileSync(await (await download).path(), 'utf8');
  expect(html).toContain('Pipe shoe: validation record');
  expect(html).toContain('6 of 6 cases pass');
  expect(html).toContain('data-role="shoe-sketch"');
  expect(html).toContain('Kellogg 3810 Table A');
});
