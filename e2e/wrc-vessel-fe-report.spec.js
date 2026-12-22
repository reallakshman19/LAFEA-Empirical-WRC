import { expect, test } from '@playwright/test';

// Phase 7, step 7.3: the shell-FE comparison for every attachment in the vessel report and the project report.
// To keep CI short, only one small nozzle (N2 of the example vessel) is solved.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('the reports carry the FE comparison, with its limits, apart from the WRC 537 sections', async ({ page }) => {
  test.setTimeout(240_000);
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await calc.locator('.wrc__vessel tbody tr').nth(1).getByRole('button', { name: 'N2' }).click();
  const actions = calc.locator('[data-role="vessel-report-actions"]');
  const read = async (download) => (await import('node:fs/promises')).readFile(await download.path(), 'utf8');

  // Before any FE run: no FE chapter, and nothing in the project report's Part B.
  const [before] = await Promise.all([page.waitForEvent('download'), actions.locator('[data-act="downloadVessel"]').click()]);
  const plain = await read(before);
  expect(plain).not.toContain('data-role="vessel-fe-chapter"');
  expect(await page.evaluate(async () => globalThis.LafeaEmpApp.project.reportHtml())).not.toContain('data-project-part="B"');

  // Solve N2 only.
  const box = calc.locator('[data-role="vessel-fe"]');
  await box.locator('summary').click();
  await box.locator('[data-act="vfeOnly"]').check();
  await box.locator('[data-act="runVesselFe"]').click();
  await expect(box.locator('[data-role="vessel-fe-table"] tbody tr').first()).toHaveAttribute('data-fe-state', 'done', { timeout: 200_000 });

  const [after] = await Promise.all([page.waitForEvent('download'), actions.locator('[data-act="downloadVessel"]').click()]);
  const report = await read(after);
  expect(report).toContain('<h2>7. Shell FE for every attachment (finite elements, a comparison)</h2>');
  expect(report).toContain('data-role="fe-limits"');
  expect(report).toContain('Pressure and Kn/Kb are not modelled');
  expect(report).toMatch(/<b>1 of \d+ FE runs? solved on the current inputs\.<\/b>/u);
  expect(report).toContain('<tr data-fe-run="1:0" data-fe-state="done"><td>N2</td>');
  expect(report).toContain('data-role="fe-report-map"');
  expect(report).toContain('<div data-fe-detail="1:0">');
  expect(report).toContain('data-role="stress-categories"');
  // The WRC 537 part of the report is as it was before the FE run.
  const head = (html) => html.slice(html.indexOf('<h2>1. Shell</h2>'), html.indexOf('<h2>Limitations'));
  const chapter = report.match(/<section class="fe-chapter" data-role="vessel-fe-chapter">[\s\S]*?<\/section>\n/u)[0];
  expect(head(report.replace(chapter, ''))).toBe(head(plain));

  // The project report: Part B is the chapter, and Part A has none of it.
  const project = await page.evaluate(async () => globalThis.LafeaEmpApp.project.reportHtml());
  const partA = project.slice(project.indexOf('data-project-part="A"'), project.indexOf('data-project-part="B"'));
  const partB = project.slice(project.indexOf('data-project-part="B"'));
  expect(partB).toContain('<h2>B.1. Shell FE for every attachment (finite elements, a comparison)</h2>');
  expect(partB).toContain('<tr data-fe-run="1:0" data-fe-state="done"><td>N2</td>');
  expect(partB).toContain('data-role="stress-categories"');
  expect(partA).not.toContain('vessel-fe-chapter');
  expect(partA).not.toContain('Shell FE');
});
