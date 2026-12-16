import { expect, test } from '@playwright/test';

// Decision 25, batch 3b: editing the shoe's plates on the plan view, with undo.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
});

const shoeOf = (page) => page.locator('[data-empirical-subview="SHOE"]');
const shoeCase = (page) => page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());
const engineMatchesTable = async (page, shoe) => {
  const engine = await page.evaluate(async () => {
    const { runShoeCase } = await import('/src/app/shoe/shoe-case.js');
    const r = runShoeCase(window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());
    return r.cases.map((c) => c.worst.ratio);
  });
  const shown = await shoe.locator('[data-case-result] [data-ratio]').evaluateAll((cells) => cells.map((c) => Number(c.dataset.ratio)));
  expect(shown).toEqual(engine);
};

test('dragging a plate moves it on a 5 mm grid, the results follow the engine, and one undo puts it back', async ({ page }) => {
  const shoe = shoeOf(page);
  const before = await shoe.locator('[data-role="shoe-summary"]').getAttribute('data-ratio');
  const web = shoe.locator('[data-plate-id="web-1"]');
  await web.scrollIntoViewIfNeeded();
  const box = await web.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 6; i += 1) await page.mouse.move(box.x + box.width / 2 + 2 * i, box.y + box.height / 2 - 6 * i);
  await page.mouse.up();

  const c = await shoeCase(page);
  expect(Array.isArray(c.shoe.plates)).toBe(true);
  const moved = c.shoe.plates.find((p) => p.id === 'web-1');
  expect(moved.y).toBeGreaterThan(60);
  expect(moved.x % 5).toBe(0);
  expect(moved.y % 5).toBe(0);
  await expect(shoe.locator('[data-role="custom-note"]')).toBeVisible();
  await expect(shoe.locator('[data-role="arrangement-fields"]')).toBeHidden();
  await expect(shoe.locator('[data-role="shoe-summary"]')).not.toHaveAttribute('data-ratio', before);
  await engineMatchesTable(page, shoe);

  await shoe.locator('[data-act="undo"]').click();
  const back = await shoeCase(page);
  expect(back.shoe.plates).toBeNull();
  await expect(shoe.locator('[data-role="shoe-summary"]')).toHaveAttribute('data-ratio', before);
  await expect(shoe.locator('[data-act="undo"]')).toBeDisabled();
  await shoe.locator('[data-act="redo"]').click();
  expect((await shoeCase(page)).shoe.plates.find((p) => p.id === 'web-1').y).toBe(moved.y);
});

test('keyboard: arrows move the focused plate, Delete removes it, Enter types its size, Ctrl+Z undoes', async ({ page }) => {
  const shoe = shoeOf(page);
  const gusset = shoe.locator('[data-plate-id="gusset-3"]');
  await gusset.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  await expect(shoe.locator('[data-plate-id="gusset-3"]')).toBeFocused();
  let c = await shoeCase(page);
  expect(c.shoe.plates.find((p) => p.id === 'gusset-3')).toMatchObject({ x: 310, y: 61 });

  await page.keyboard.press('Enter');
  const size = shoe.locator('[data-plate="gusset-3.length"]');
  await expect(size).toBeFocused();
  await size.fill('150');
  c = await shoeCase(page);
  expect(c.shoe.plates.find((p) => p.id === 'gusset-3').length).toBe(150);
  await engineMatchesTable(page, shoe);

  // One undo takes back the typing; the next takes back the arrow moves (one step for the run of key presses).
  await page.keyboard.press('Control+z');
  expect((await shoeCase(page)).shoe.plates.find((p) => p.id === 'gusset-3').length).toBe(120);
  await page.keyboard.press('Control+z');
  expect((await shoeCase(page)).shoe.plates).toBeNull();
  await page.keyboard.press('Control+y');
  expect((await shoeCase(page)).shoe.plates.find((p) => p.id === 'gusset-3')).toMatchObject({ x: 310, y: 61 });

  await shoe.locator('[data-plate-id="gusset-3"]').focus();
  await page.keyboard.press('Delete');
  await expect(shoe.locator('.shoe__plate')).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(shoe.locator('.shoe__plate')).toHaveCount(3);
});

test('add and remove plates, type every value, double-click a plate, and choose an arrangement again', async ({ page }) => {
  const shoe = shoeOf(page);
  await shoe.locator('[data-act="addGusset"]').click();
  await expect(shoe.locator('.shoe__plate')).toHaveCount(4);
  await expect(shoe.locator('[data-plate-row]')).toHaveCount(4);
  const added = (await shoeCase(page)).shoe.plates.at(-1);
  await expect(shoe.locator(`[data-plate-id="${added.id}"]`)).toBeFocused();
  await shoe.locator(`[data-plate="${added.id}.x"]`).fill('150');
  await shoe.locator(`[data-plate="${added.id}.faces"]`).selectOption('both');
  const c = await shoeCase(page);
  expect(c.shoe.plates.at(-1)).toMatchObject({ x: 150, faces: 'both' });
  await engineMatchesTable(page, shoe);

  await shoe.locator(`[data-plate-id="${added.id}"]`).dblclick();
  await expect(shoe.locator(`[data-plate="${added.id}.length"]`)).toBeFocused();

  await shoe.locator(`[data-act="removePlate"][data-id="${added.id}"]`).click();
  await expect(shoe.locator('.shoe__plate')).toHaveCount(3);

  await shoe.locator(`[data-plate="web-1.length"]`).fill('0');
  await expect(shoe.locator('[data-role="shoe-problems"]')).toContainText('its length must be more than 0');

  await shoe.locator('[data-sk="shoe.type"]').selectOption('H');
  expect((await shoeCase(page)).shoe.plates).toBeNull();
  await expect(shoe.locator('.shoe__plate')).toHaveCount(5);
  await expect(shoe.locator('[data-role="arrangement-fields"]')).toBeVisible();
});

test('own plates are kept after a reload and in the project file, and a phone width still edits', async ({ page }) => {
  const shoe = shoeOf(page);
  await shoe.locator('[data-act="addWeb"]').click();
  const project = await page.evaluate(() => window.LafeaEmpApp.project.snapshot());
  expect(project.shoe.shoe.plates).toHaveLength(4);
  await page.reload();
  await page.locator('#empirical-tab-SHOE').click();
  await expect(shoe.locator('.shoe__plate')).toHaveCount(4);
  await shoe.locator('[data-sk="shoe.type"]').selectOption('E');
  await expect(shoe.locator('.shoe__plate')).toHaveCount(3);
  await page.evaluate((p) => window.LafeaEmpApp.project.apply(p), project);
  await expect(shoe.locator('.shoe__plate')).toHaveCount(4);

  await page.setViewportSize({ width: 375, height: 812 });
  await shoe.locator('[data-plate-id="web-1"]').focus();
  await page.keyboard.press('ArrowUp');
  expect((await shoeCase(page)).shoe.plates.find((p) => p.id === 'web-1').y).toBe(65);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
