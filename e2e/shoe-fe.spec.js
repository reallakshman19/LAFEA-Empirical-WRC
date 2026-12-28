import { expect, test } from '@playwright/test';

// Batch 5c2: the Pipe shoe tab's "Shell FE cross-check". It loads only when opened, solves the tab's shoe in a Web
// Worker (a small 6" shoe on one coarse mesh, so the test is quick), and shows Kellogg without its pressure term beside
// the FE's weld-toe hot spots for each load case; an edit afterwards says the run is out of date. No number on the tab
// changes (SHOE-B5-AC3).
const CASE_KEY = 'lafea-emp-app/pipe-shoe/case';
const shoeCase = {
  pipe: { outsideDiameter: 168.3, wall: 7.11, corrosionAllowance: 1, millTolerance: { value: 12.5, unit: '%' } },
  pad: { on: false, width: 200, length: 200, thickness: 7.11, millTolerance: { value: 12.5, unit: '%' } },
  shoe: { type: 'A', webLength: 150, gussetLength: 60, plateThickness: 10, height: 150, weldLeg: 6 },
  cases: [{ name: 'Sustained', kind: 'SUSTAINED', W: 10, WL: 2, WC: 3, pressure: '' }],
};

test('the shell FE cross-check runs in the background and sits beside Kellogg', async ({ page }) => {
  test.setTimeout(240000);
  const chunks = [];
  page.on('request', (r) => { if (/shoe-fe/u.test(r.url())) chunks.push(r.url()); });
  await page.goto('/');
  await page.evaluate(([key, v]) => { localStorage.setItem(key, JSON.stringify(v)); localStorage.setItem('lafea-emp-app/empirical-subview', 'SHOE'); }, [CASE_KEY, shoeCase]);
  await page.goto('/#EMPIRICAL');
  const section = page.locator('[data-role="shoe-fe"]');
  await expect(section).toBeVisible();
  const summary = await page.locator('#empirical-panel-SHOE [data-slot="summary"]').innerText();
  expect(chunks, 'nothing of the FE is loaded before the section is opened').toEqual([]);

  await section.locator('summary').click();
  const run = section.getByRole('button', { name: 'Run the shell FE' });
  await expect(run).toBeVisible();
  await section.getByLabel('Then two finer meshes, to judge whether each number has converged (about seven times as long)').uncheck();
  // The fatigue screen reads a run of its own, with the weld in the model: started here too, so that both solve side by side.
  const fatigue = section.locator('[data-role="shoe-fatigue"]');
  await expect(fatigue.locator('[data-role="shoe-fatigue-none"]')).toContainText('Press "Solve with the weld"');
  await fatigue.getByRole('button', { name: 'Solve with the weld' }).click();
  await expect(fatigue.locator('[data-role="shoe-weld-state"]').last()).toContainText('of 3 meshes done');
  await run.click();
  await expect(section.locator('[data-role="shoe-fe-status"]')).toContainText('Solving mesh 1 of 1');
  await expect(section.locator('[data-act="feStop"]')).toBeVisible(); // the run with the weld has a Stop of its own
  await expect(section.locator('[data-role="shoe-fe-status"]')).toContainText('Done in', { timeout: 200000 });

  // No pad: SL and SC at the shoe; each with Kellogg, the FE, their ratio and where it was read.
  const table = section.locator('[data-role="shoe-fe-table"]');
  await expect(table).toHaveCount(1);
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('At the shoe, SL, along the pipe');
  await expect(rows.nth(1)).toContainText('At the shoe, SC, around the pipe');
  for (const i of [0, 1]) {
    const cells = rows.nth(i).locator('td');
    expect(Number(await cells.nth(1).innerText())).toBeGreaterThan(0);
    expect(Number(await cells.nth(2).innerText())).toBeGreaterThan(0);
    expect(Number(await cells.nth(3).innerText())).toBeGreaterThan(0);
    await expect(cells.nth(5).locator('.cv-chip')).toHaveAttribute('data-verdict', 'NOT_JUDGED'); // one mesh (roadmap 1.1)
    await expect(cells.nth(6)).toContainText(/web 1|the pad/u);
  }
  await expect(section.locator('[data-role="shoe-fe-mesh"]')).toContainText('unknowns');
  // Roadmap 3.2: the fatigue screen, sides and ends apart, on the pipe and on the plates, from the run with the weld; one web alone can get a pass (docs/FATIGUE.md
  // section 14). Between the load case and no load the signs are kept, so no range is above the one with the signs disregarded.
  const spots = fatigue.locator('[data-fatigue-row]');
  await expect(fatigue.locator('[data-role="shoe-weld-state"]').last()).toContainText('reads both sides of the weld', { timeout: 200000 });
  await expect(spots).toHaveCount(4);
  await expect(fatigue.locator('[data-role="shoe-fatigue-not-read"]')).toContainText('Against solid models of 11 shoes');
  await expect(fatigue.getByText('At the weld toe on the plates, at their ends')).toHaveCount(1);
  const ranges = async () => (await spots.locator('td:nth-child(3)').allInnerTexts()).map(Number);
  const disregarded = await ranges();
  await fatigue.locator('[data-fatigue="mode"]').selectOption('STATES');
  await expect(fatigue.locator('[data-role="shoe-fatigue-none"]')).toContainText('choose load state A and load state B');
  await fatigue.locator('[data-fatigue="A.case"]').selectOption({ label: 'Sustained' });
  await fatigue.locator('[data-fatigue="B.case"]').selectOption({ label: 'No load' });
  await expect(spots).toHaveCount(4);
  (await ranges()).forEach((v, i) => { expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(disregarded[i] + 0.05); });
  await fatigue.locator('[data-fatigue="mode"]').selectOption('ZERO');
  // Roadmap 1.2: the toe sections of the case as stress categories, on the tab's Sh; one mesh judges nothing.
  const categories = section.locator('[data-role="stress-categories"]');
  await expect(categories).toHaveCount(1);
  await expect(categories).toHaveAttribute('data-status', 'CALCULATED');
  await expect(categories.locator('[data-role="category-row"]')).toContainText('by analogy');
  await expect(categories.locator('[data-role="category-table"] tbody tr')).toHaveCount(3);
  await expect(categories.locator('[data-role="category-table"] .cv-chip[data-verdict="PASS"]')).toHaveCount(0);
  expect(await page.locator('#empirical-panel-SHOE [data-slot="summary"]').innerText(), 'the tab\'s results are as they were').toBe(summary);
  await expect(section.locator('[data-role="shoe-fe-stale"]')).toBeHidden();

  // The categories use the allowable, so a new Sh says the run is out of date, and the old one again says it is not.
  const sh = page.locator('#empirical-panel-SHOE [data-sk="materials.Sh"]');
  const was = await sh.inputValue();
  await sh.fill('100');
  await expect(section.locator('[data-role="shoe-fe-stale"]')).toBeVisible();
  await sh.fill(was);
  await expect(section.locator('[data-role="shoe-fe-stale"]')).toBeHidden();
  // So does an S_PS typed from the engineer's own code.
  const sps = page.locator('#empirical-panel-SHOE [data-sk="materials.Sps"]');
  await sps.fill('280');
  await expect(section.locator('[data-role="shoe-fe-stale"]')).toBeVisible();
  await sps.fill('');
  await expect(section.locator('[data-role="shoe-fe-stale"]')).toBeHidden();

  // An edit after the run: both runs say they are out of date.
  await page.locator('#empirical-panel-SHOE [data-sk="shoe.weldLeg"]').fill('8');
  await expect(fatigue.locator('[data-role="shoe-fatigue-none"]')).toContainText('the shoe has changed since');
  await expect(section.locator('[data-role="shoe-fe-stale"]')).toBeVisible();
  await expect(section.locator('[data-role="shoe-fe-stale"]')).toContainText('changed since this run');
});
