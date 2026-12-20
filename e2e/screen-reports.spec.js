import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Appendix A step 2 (2026-12-20 handover): Print report and Download report on the pipe trunnion, bare pipe, branch
// connection and vessel skirt tabs. The downloaded report carries the screen's own tables (the same numbers), the
// title typed on the screen, each input's source, and says the FE was not run until it has been run on these inputs;
// a run goes in, and an edit that makes it out of date takes it out again. Print opens the report in a new window.
const flat = (s) => s.replace(/\s+/gu, ' ').trim();
const NOT_RUN = 'The FE was not run on these inputs';

async function openTab(page, id) {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
  await page.reload();
  await page.locator(`#empirical-tab-${id}`).click();
  return page.locator(`[data-empirical-subview="${id}"]`);
}

/** Downloads the report and opens it in a page of its own, so its text is read as the screen's is. */
async function download(page, tab) {
  const [file] = await Promise.all([page.waitForEvent('download'), tab.getByRole('button', { name: 'Download report' }).click()]);
  const html = readFileSync(await file.path(), 'utf8');
  const report = await page.context().newPage();
  await report.setContent(html);
  return { name: file.suggestedFilename(), html, report };
}

const SCREENS = [
  { id: 'TRUNNION', key: 'tk', file: 'pipe-trunnion-report.html', heading: 'Pipe trunnion', word: 'FAIL', table: 'kellogg-table', source: 'Example (CRF trunnion workbook)' },
  { id: 'BAREPIPE', key: 'bp', file: 'bare-pipe-report.html', heading: 'Bare pipe on a bearing', word: 'PASS', table: 'hand-table', source: 'Example (CRF bare pipe workbook)' },
  { id: 'BRANCH', key: 'bk', file: 'branch-connection-report.html', heading: 'Branch connection', word: 'PASS', table: 'branch-steps', source: 'Example (CRF branch reinforcement workbook)' },
  { id: 'SKIRT', key: 'sk', file: 'vessel-skirt-report.html', heading: 'Vessel skirt', word: 'RESULT', table: 'skirt-hand-table', source: 'Example (CRF vessel skirt workbook)' },
];

for (const s of SCREENS) {
  test(`${s.heading}: the downloaded report has the screen's numbers, the title and the sources, and says the FE was not run`, async ({ page }) => {
    const tab = await openTab(page, s.id);
    await expect(tab.locator(`[data-role="${s.table}"]`)).toBeVisible();
    await tab.locator(`[data-${s.key}="title"]`).fill('Job 7 <line 12>');
    const rows = await tab.locator(`[data-role="${s.table}"] tbody tr`).allInnerTexts();
    const verdict = flat(await tab.locator('.shoe__verdict').innerText());
    const { name, html, report } = await download(page, tab);
    expect(name).toBe(`job-7-line-12-${s.file}`);
    expect(html).toContain(`<h1>${s.heading}: Job 7 &lt;line 12&gt;</h1>`);
    expect(flat(await report.locator('[data-role="report-verdict"]').innerText())).toBe(`${s.word} ${verdict}`);
    expect(await report.locator(`[data-role="report-hand"] [data-role="${s.table}"] tbody tr`).allInnerTexts()).toEqual(rows);
    await expect(report.locator('[data-role="report-inputs"]')).toContainText(s.source);
    await expect(report.locator('[data-role="report-fe-not-run"]')).toContainText(NOT_RUN);
    await expect(report.locator('[data-role="report-judgement"] li').first()).toBeVisible();
  });
}

test('vessel skirt: an FE run goes into the report, and an edit that makes it out of date takes it out', async ({ page }) => {
  test.setTimeout(120000);
  const tab = await openTab(page, 'SKIRT');
  await tab.getByLabel('Then a finer mesh, with the change').uncheck();
  await tab.getByRole('button', { name: 'Run the FE' }).click();
  await expect(tab.locator('[data-role="skirt-fe-status"]')).toContainText('Done in', { timeout: 60000 });
  const feRows = await tab.locator('[data-role="skirt-fe-stress"] tbody tr').allInnerTexts();
  const handRows = await tab.locator('[data-role="skirt-hand-table"] tbody tr').allInnerTexts();
  const withFe = await download(page, tab);
  await expect(withFe.report.locator('[data-role="report-fe-not-run"]')).toHaveCount(0);
  expect(await withFe.report.locator('[data-role="report-fe"] [data-role="skirt-fe-stress"] tbody tr').allInnerTexts()).toEqual(feRows);
  expect(await withFe.report.locator('[data-role="report-hand"] [data-role="skirt-hand-table"] tbody tr').allInnerTexts()).toEqual(handRows);

  await tab.locator('[data-sk="skirt.wall"]').fill('20');
  await expect(tab.locator('[data-role="skirt-fe-stale"]')).toBeVisible();
  const stale = await download(page, tab);
  await expect(stale.report.locator('[data-role="report-fe-not-run"]')).toContainText(NOT_RUN);
});

test('Print report opens the report in a new window (pipe trunnion)', async ({ page }) => {
  const tab = await openTab(page, 'TRUNNION');
  await expect(tab.locator('[data-role="kellogg-table"]')).toBeVisible();
  const [popup] = await Promise.all([page.waitForEvent('popup'), tab.getByRole('button', { name: 'Print report' }).click()]);
  await popup.evaluate(() => { window.print = () => {}; });
  await expect(popup.locator('h1')).toHaveText('Pipe trunnion: Trunnion on a pipe');
  await expect(popup.locator('[data-role="report-verdict"]')).toContainText('FAIL');
  await expect(popup.locator('[data-role="report-fe-not-run"]')).toBeVisible();
});
