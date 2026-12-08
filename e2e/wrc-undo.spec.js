import { expect, test } from '@playwright/test';

// Shared drawing step K2 (decision 21): undo and redo of every vessel edit; selecting is not an edit.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('undo and redo walk back and forth through the edits, by button and by keyboard', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const undo = calc.locator('[data-act="undo"]');
  const redo = calc.locator('[data-act="redo"]');
  const od = calc.locator('[data-k="shellOutsideDiameter"]');
  const atts = calc.locator('.wrc__atts [data-attachment]');
  const sketch = calc.locator('[data-slot="sketch"]');
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  // Typing in a box is one step, however many keys; leaving the box ends it.
  await od.fill('');
  await od.pressSequentially('1250');
  await od.press('Tab');
  await expect(sketch.locator('[data-dim="Ø1250 mm"]')).toHaveCount(2);
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(od).toHaveValue('1000');
  await expect(sketch.locator('[data-dim="Ø1000 mm"]')).toHaveCount(2);
  await expect(calc.locator('.wrc__gov strong')).toBeVisible();
  await expect(undo).toBeDisabled();
  await redo.click();
  await expect(od).toHaveValue('1250');
  await expect(redo).toBeDisabled();

  // An edit on the sketch is a step too.
  await sketch.locator('svg[data-view="side"] [data-field="shellOutsideDiameter"]').dblclick();
  await calc.locator('[data-role="sketch-editor"] input').fill('1300');
  await calc.locator('[data-role="sketch-editor"] input').press('Enter');
  await expect(od).toHaveValue('1300');

  // Adding an attachment is a step; selecting one is not.
  await calc.locator('[data-act="addAttachment"]').click();
  await expect(atts).toHaveCount(2);
  await calc.locator('.wrc__atts [data-attachment="0"]').click();
  await expect(calc.locator('.wrc__atts [data-attachment="0"]')).toHaveAttribute('aria-pressed', 'true');
  // Ctrl+Z, with the focus on a button (not in a box being typed in).
  await page.keyboard.press('Control+z');
  await expect(atts).toHaveCount(1, { timeout: 5000 });
  await expect(od).toHaveValue('1300');
  await page.keyboard.press('Control+z');
  await expect(od).toHaveValue('1250');
  // Ctrl+Y and Ctrl+Shift+Z redo.
  await page.keyboard.press('Control+y');
  await expect(od).toHaveValue('1300');
  await page.keyboard.press('Control+Shift+z');
  await expect(atts).toHaveCount(2);
  await expect(redo).toBeDisabled();

  // A new edit after an undo drops what could be redone.
  await undo.click();
  await expect(atts).toHaveCount(1);
  await expect(redo).toBeEnabled();
  await calc.locator('[data-k="shellThickness"]').fill('14');
  await calc.locator('[data-k="shellThickness"]').press('Tab');
  await expect(redo).toBeDisabled();
});

test('a loaded example, the units and a drag can each be undone', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const undo = calc.locator('[data-act="undo"]');
  const atts = calc.locator('.wrc__atts [data-attachment]');

  // An example replaces the vessel: one step back brings the old one again.
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  await expect(atts).toHaveCount(3);
  await undo.click();
  await expect(atts).toHaveCount(1);
  await expect(calc.locator('[data-k="shellOutsideDiameter"]')).toHaveValue('1000');

  // The units: back to SI, with the same stored values.
  await calc.locator('[data-k="units"]').selectOption('US');
  await expect(calc.locator('[data-k="shellOutsideDiameter"]')).toHaveValue('39.37008');
  await undo.click();
  await expect(calc.locator('[data-k="units"]')).toHaveValue('SI');
  await expect(calc.locator('[data-k="shellOutsideDiameter"]')).toHaveValue('1000');

  // A drag on the unrolled shell is one step, however far it went.
  await calc.locator('.wrc__unrolled > summary').click();
  const station = calc.locator('[data-k="attachmentStation"]');
  const before = await station.inputValue();
  await calc.locator('[data-view="unrolled"]').scrollIntoViewIfNeeded();
  const box = await calc.locator('[data-move="0"] .vunroll__hit').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(station).not.toHaveValue(before);
  await undo.click();
  await expect(station).toHaveValue(before);
  await expect(undo).toBeDisabled();

  // A drag put back with Esc leaves no step.
  await calc.locator('[data-view="unrolled"]').scrollIntoViewIfNeeded();
  const again = await calc.locator('[data-move="0"] .vunroll__hit').first().boundingBox();
  await page.mouse.move(again.x + again.width / 2, again.y + again.height / 2);
  await page.mouse.down();
  await page.mouse.move(again.x + again.width / 2 + 120, again.y + again.height / 2, { steps: 8 });
  await expect(station).not.toHaveValue(before);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(station).toHaveValue(before);
  await expect(undo).toBeDisabled();
});
