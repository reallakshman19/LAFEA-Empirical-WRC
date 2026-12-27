import { expect, test } from '@playwright/test';

// Decision 25, batch 3a: the pipe-shoe calculator (Empirical tab, "Pipe shoe").

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
});

const shoeOf = (page) => page.locator('[data-empirical-subview="SHOE"]');

test('the example shoe is checked case by case, and the panel shows what the engine gives', async ({ page }) => {
  const shoe = shoeOf(page);
  const summary = shoe.locator('[data-role="shoe-summary"]');
  await expect(summary).toHaveAttribute('data-pass', 'true');
  await expect(shoe.locator('[data-case-result]')).toHaveCount(3);
  await expect(shoe.locator('[data-role="shoe-kellogg"] tbody tr')).toHaveCount(2);
  await expect(shoe.locator('[data-slot="criteriaNote"]')).toContainText('Example, set your own');
  await expect(shoe.locator('.shoe__plate')).toHaveCount(3);

  // The engine, run in the page on the panel's own case, gives the same numbers as the table.
  const engine = await page.evaluate(async () => {
    const { runShoeCase } = await import('/src/app/shoe/shoe-case.js');
    const c = window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase();
    return runShoeCase(c).cases[0].kellogg.places.map((p) => [p.SL, p.SC]);
  });
  const shown = await shoe.locator('[data-role="shoe-kellogg"] tbody tr').evaluateAll((rows) => rows.map((r) => [Number(r.querySelector('[data-sl]').dataset.sl), Number(r.querySelector('[data-sc]').dataset.sc)]));
  expect(shown).toEqual(engine);

  // WRC 537 refuses this 10-inch shoe on a pad, with its own reason.
  await expect(shoe.locator('[data-role="shoe-wrc"]')).toHaveAttribute('data-ok', 'false');
  await expect(shoe.locator('[data-role="shoe-wrc"]')).toContainText('WRC 537 does not cover this shoe');
  await expect(shoe.locator('[data-role="shoe-wrc"] li').first()).toContainText('β');
});

test('a big axial load fails, the criteria change the allowable, and a bad input is named', async ({ page }) => {
  const shoe = shoeOf(page);
  const summary = shoe.locator('[data-role="shoe-summary"]');
  await shoe.locator('[data-case="2.WL"]').fill('200');
  await expect(summary).toHaveAttribute('data-pass', 'false');
  await expect(summary).toContainText('FAIL');
  await expect(summary).toContainText('Occasional');

  // The occasional case's allowable doubles (b from 1.33 to 2.66 × Sh), and its Kellogg ratios halve.
  await shoe.locator('[data-act="pickCase"][data-index="2"]').click();
  const allowable = shoe.locator('[data-case-result="2"] td').nth(2);
  await expect(allowable).toHaveText('159.6');
  const sc = await shoe.locator('[data-role="shoe-kellogg"] [data-place="SHOE"] [data-sc]').getAttribute('data-sc');
  await shoe.locator('[data-crit="OCCASIONAL.b"]').fill('2.66');
  await expect(shoe.locator('[data-slot="criteriaNote"]')).not.toContainText('Example');
  await expect(allowable).toHaveText('319.2');
  await expect(shoe.locator('[data-role="shoe-kellogg"] [data-place="SHOE"] [data-sc]')).toHaveAttribute('data-sc', sc);
  await expect(shoe.locator('[data-role="shoe-kellogg"] caption')).toContainText('Allowable 319.2 MPa');

  // The sketch shows the loads of the case picked, not always the first's (docs/TABS-2-TO-7-REVIEW.md).
  await expect(shoe.locator('[data-role="sketch-loads"]')).toContainText('WL 200 kN');
  await shoe.locator('[data-act="pickCase"][data-index="0"]').click();
  await expect(shoe.locator('[data-role="sketch-loads"]')).not.toContainText('WL 200 kN');
  // A wall that cannot be.
  await shoe.locator('[data-sk="pipe.wall"]').fill('200');
  await expect(shoe.locator('[data-role="shoe-problems"]')).toContainText('The pipe cannot exist');
  await expect(summary).toHaveAttribute('data-pass', 'blocked');
  await shoe.locator('[data-sk="pipe.wall"]').fill('9.27');

  await shoe.locator('[data-sk="shoe.weldLeg"]').fill('0');
  await expect(shoe.locator('[data-role="shoe-problems"]')).toContainText('The weld leg must be more than 0.');
  await expect(summary).toHaveAttribute('data-pass', 'blocked');
});

test('a blank plate size draws no broken plan, and comes back when it is typed', async ({ page }) => {
  const shoe = shoeOf(page);
  const drawing = [];
  page.on('console', (m) => { if (/NaN/u.test(m.text())) drawing.push(m.text()); });
  await expect(shoe.locator('.shoe__plate')).toHaveCount(3);
  await shoe.locator('[data-sk="shoe.webLength"]').fill('');
  await expect(shoe.locator('[data-role="shoe-plan-blank"]')).toContainText('a dimension is blank');
  await expect(shoe.locator('[data-role="input-status"]')).toContainText('INPUT_REQUIRED: The web length');
  await expect(shoe.locator('[data-role="shoe-summary"]')).toHaveAttribute('data-pass', 'blocked');
  // The Plates table keeps no old length beside the blank one.
  await expect(shoe.locator('[data-slot="plates"] [data-plate$=".length"]').first()).toHaveValue('');
  await shoe.locator('[data-sk="shoe.webLength"]').fill('300');
  await expect(shoe.locator('.shoe__plate')).toHaveCount(3);
  expect(drawing).toEqual([]);
});

test('arrangements, load cases, the pad switch, and the case kept after a reload and in the project file', async ({ page }) => {
  const shoe = shoeOf(page);
  await shoe.locator('[data-act="preset"]').selectOption('H');
  await expect(shoe.locator('[data-sk="shoe.type"]')).toHaveValue('H');
  await expect(shoe.locator('.shoe__plate')).toHaveCount(5);

  await shoe.locator('[data-act="addCase"]').click();
  await expect(shoe.locator('[data-case-result]')).toHaveCount(4);
  await shoe.locator('[data-case="3.kind"]').selectOption('HYDROTEST');
  await shoe.locator('[data-case="3.pressure"]').fill('15');
  await shoe.locator('[data-act="pickCase"][data-index="3"]').click();
  await expect(shoe.locator('[data-slot="detail"] h3')).toContainText('15.0 bar');

  await shoe.locator('[data-sk="pad.on"]').uncheck();
  await expect(shoe.locator('[data-role="shoe-kellogg"] tbody tr')).toHaveCount(1);

  await shoe.locator('[data-act="rememberCriteria"]').click();
  await expect(shoe.locator('[data-slot="criteriaNote"]')).toContainText('My criteria');

  const project = await page.evaluate(() => window.LafeaEmpApp.project.snapshot());
  expect(project.shoe.shoe.type).toBe('H');
  expect(project.shoe.cases).toHaveLength(4);
  expect(project.shoe.pad.on).toBe(false);

  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  await expect(shoe.locator('[data-sk="shoe.type"]')).toHaveValue('H');
  await expect(shoe.locator('[data-case-result]')).toHaveCount(4);

  // A new case keeps my criteria; opening the project brings the shoe back.
  await shoe.locator('[data-act="reset"]').click();
  await expect(shoe.locator('[data-sk="shoe.type"]')).toHaveValue('E');
  await expect(shoe.locator('[data-slot="criteriaNote"]')).toContainText('My criteria');
  await page.evaluate((p) => window.LafeaEmpApp.project.apply(p), project);
  await expect(shoe.locator('[data-sk="shoe.type"]')).toHaveValue('H');
  await expect(shoe.locator('[data-sk="pad.on"]')).not.toBeChecked();
});

test('keyboard: the sub-tab and the form are reachable, and a phone width keeps the results', async ({ page }) => {
  await page.locator('#empirical-tab-WRC').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#empirical-tab-SHOE')).toBeFocused();
  await page.keyboard.press('Enter');
  const shoe = shoeOf(page);
  await expect(shoe).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(shoe.locator('[data-role="shoe-summary"]')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

// The reviews' T2-03 (docs/TABS-2-TO-7-REVIEW.md): the plates' and the load cases' tables were wider than the input card.
test('the plate and load case tables fit the input card, with room to type in', async ({ page }) => {
  const shoe = shoeOf(page);
  for (const width of [1440, 1024, 375]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [slot, columns] of [['plates', 7], ['cases', 7]]) {
      const box = shoe.locator(`[data-slot="${slot}"]`);
      await expect(box.locator('thead th')).toHaveCount(columns);
      const m = await box.evaluate((el) => {
        const { right } = el.getBoundingClientRect();
        const line = (sel) => [...el.querySelectorAll(`${sel} > *`)].map((x) => Math.round(x.getBoundingClientRect().left));
        return { over: el.scrollWidth - el.clientWidth, past: Math.max(...[...el.querySelectorAll('input, select, button')].map((x) => x.getBoundingClientRect().right)) - right, least: Math.min(...[...el.querySelectorAll('input')].map((i) => i.getBoundingClientRect().width)), head: line('thead tr'), row: line('tbody tr:first-child'), clipped: [...el.querySelectorAll('input[type="number"]')].filter((i) => i.scrollWidth > i.clientWidth).length };
      });
      expect(m.over, `${slot} at ${width} px`).toBeLessThanOrEqual(0);
      expect(m.past).toBeLessThanOrEqual(0.5);
      expect(m.least).toBeGreaterThan(50);
      expect(m.clipped, `${slot}: every number whole at ${width} px`).toBe(0);
      expect(m.row, 'each box under its heading').toEqual(m.head);
    }
  }
});
