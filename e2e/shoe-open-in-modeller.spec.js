import { expect, test } from '@playwright/test';

// Batch 5b: "Open in modeller" both ways (SHOE-B5-AC1). The tab's shoe opens on its pipe in the Local modeller; an
// edit there comes back to the tab as the same shoe; one Undo in either place puts things back.
const CASE_KEY = 'lafea-emp-app/pipe-shoe/case';
const shoeCase = {
  pipe: { outsideDiameter: 273.05, wall: 9.27, corrosionAllowance: 1.5, millTolerance: { value: 12.5, unit: '%' } },
  pad: { on: true, width: 300, length: 400, thickness: 9.27, millTolerance: { value: 12.5, unit: '%' } },
  shoe: { type: 'E', webLength: 300, gussetLength: 120, plateThickness: 10, height: 200, weldLeg: 6 },
};

async function openShoeTab(page, value = shoeCase) {
  await page.goto('/');
  await page.evaluate(([key, v]) => { localStorage.setItem(key, JSON.stringify(v)); localStorage.setItem('lafea-emp-app/empirical-subview', 'SHOE'); }, [CASE_KEY, value]);
  await page.goto('/#EMPIRICAL');
  await expect(page.locator('[data-act="openModeller"]')).toBeVisible();
}

test('the shoe goes to the modeller and back: an edit there is the same shoe on the tab, and Undo puts it back', async ({ page }) => {
  test.setTimeout(180000);
  await openShoeTab(page);
  await page.locator('[data-act="openModeller"]').click();

  // The modeller: the tab's pipe with the shoe half way along, underneath; the address no longer asks to open it.
  await expect(page).toHaveURL(/\/modeller\.html$/);
  await expect(page.locator('#model-status')).toContainText("The Pipe shoe tab's shoe opened on its pipe");
  await expect(page.locator('#feature-count')).toHaveText('22 / 22 features');
  for (const id of ['pipe-section', 'pipe', 'shoe-plate-1', 'shoe-centred', 'shoe-placed', 'shoe-weld', 'shoe-reinforcement', 'shoe-on-pad']) {
    await expect(page.locator(`[data-feature="${id}"]`)).toHaveCount(1);
  }
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 90000 });
  await expect(page.locator('[data-kernel-feature="shoe-on-pad"]')).toBeVisible();
  expect(Number(await page.locator('[data-kernel-feature="shoe-on-pad"]').getAttribute('data-volume'))).toBeGreaterThan(0);

  // One Undo takes the whole model the tab sent away; Redo brings it back.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('[data-feature="shoe-on-pad"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.locator('[data-feature="shoe-on-pad"]')).toHaveCount(1);

  // An edit in the modeller: the second plate (a gusset) moved 10 mm along the pipe.
  await page.locator('[data-feature="shoe-plate-2-at"]').click();
  await page.locator('#fields [name="dx"]').fill('10');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(page.locator('#model-status')).toContainText('Feature saved');
  await page.getByRole('button', { name: 'Send the shoe to the Pipe shoe tab' }).click();

  // Back on the tab: the same shoe, now its own plates, and what changed said in plain words.
  await expect(page).toHaveURL(/\/index\.html#EMPIRICAL$/);
  const note = page.locator('[data-role="shoe-from-modeller"]');
  await expect(note).toContainText('Plates: arrangement E → your own plates (3)');
  await expect(note).toContainText('Plate 2 x: 0 → 10');
  await expect(page.getByLabel('Plate 2: x, mm')).toHaveValue('10');
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CASE_KEY);
  expect(saved.shoe.plates.map((p) => [p.kind, p.x, p.y, p.length, p.thickness])).toEqual([['web', 150, 60, 300, 10], ['gusset', 10, 60, 120, 10], ['gusset', 300, 60, 120, 10]]);
  expect(saved.cases).toHaveLength(3);
  expect(saved.shoe.weldLeg).toBe(6);

  // One Undo: the arrangement as it was, the note gone.
  await page.locator('#empirical-panel-SHOE [data-act="undo"]').click();
  await expect(note).toBeHidden();
  await expect(page.getByLabel('Web length L1 (along the pipe)')).toHaveValue('300');
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).shoe.plates, CASE_KEY)).toBeNull();
});

test('the modeller opens the tab\'s shoe over a model as one step, and refuses a pipe it cannot build', async ({ page }) => {
  test.setTimeout(120000);
  await openShoeTab(page, { ...shoeCase, pad: { ...shoeCase.pad, on: false } });
  await page.goto('/modeller.html');
  await page.getByRole('group', { name: 'Load a sample model' }).getByRole('button', { name: 'Sample: solid trunnion on a pipe' }).click();
  await expect(page.locator('#feature-count')).toHaveText('9 / 9 features');

  await page.getByRole('button', { name: "Open the Pipe shoe tab's shoe" }).click();
  await expect(page.locator('[data-feature="shoe-attachment"]')).toHaveCount(1);
  await expect(page.locator('[data-feature="shoe-reinforcement"]')).toHaveCount(0);
  await expect(page.locator('[data-feature="trunnion"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('#feature-count')).toHaveText('9 / 9 features');
  await expect(page.locator('[data-feature="trunnion"]')).toHaveCount(1);

  await page.evaluate((key) => { const c = JSON.parse(localStorage.getItem(key)); c.pipe.wall = 200; localStorage.setItem(key, JSON.stringify(c)); }, CASE_KEY);
  await page.getByRole('button', { name: "Open the Pipe shoe tab's shoe" }).click();
  await expect(page.locator('[data-role="shoe-link-status"]')).toContainText('the wall less than half the diameter');
  await expect(page.locator('#feature-count')).toHaveText('9 / 9 features');
});
