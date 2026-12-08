import { expect, test } from '@playwright/test';

// Canvas step A1 (roadmap stage A): a dimensioned sketch of the WRC calculator's inputs.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('the sketch draws the inputs, follows typing and units, and can be folded away', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const sketch = calc.locator('[data-role="vessel-sketch"]');
  await expect(sketch).toBeVisible();
  await expect(sketch.locator('svg[role="img"]')).toHaveCount(2);
  await expect(sketch.locator('svg[data-view="side"]')).toHaveAttribute('aria-label', /outside diameter 1000 mm and thickness 12 mm; nozzle of outside diameter 219\.1 mm, 1500 mm from one end of a 3000 mm cylinder\./u);
  // The default nozzle: its diameter in both views, its station and the cylinder length in the side view.
  await expect(sketch.locator('[data-dim="Ø219.1 mm"]')).toHaveCount(2);
  await expect(sketch.locator('[data-dim="1500 mm"]')).toHaveCount(1);
  await expect(sketch.locator('[data-dim="3000 mm"]')).toHaveCount(1);
  await expect(sketch.locator('[data-dim="Ø1000 mm"]')).toHaveCount(2);

  // Typing redraws it at once; the results are still there.
  await calc.locator('[data-k="attachmentOutsideDiameter"]').fill('300');
  await expect(sketch.locator('[data-dim="Ø300 mm"]')).toHaveCount(2);
  await expect(calc.locator('.wrc__gov strong')).toBeVisible();
  await calc.locator('[data-k="attachmentStation"]').fill('');
  await expect(calc.locator('.vsketch__caption')).toContainText('No attachment position given: it is drawn at mid-length.');

  // US units: the same sketch in inches.
  await calc.locator('[data-k="units"]').selectOption('US');
  await expect(sketch.locator('[data-dim="Ø39.37 in"]')).toHaveCount(2);
  await expect(sketch.locator('[data-dim="Ø11.81 in"]')).toHaveCount(2);

  // A lug: its length along the shell in the side view, its width around in the end section.
  await calc.locator('[data-k="units"]').selectOption('SI');
  await calc.locator('[data-act="example"]').selectOption('LUG_200X100');
  await expect(sketch.locator('svg[data-view="side"] [data-dim="200 mm"]')).toHaveCount(1);
  await expect(sketch.locator('svg[data-view="end"] [data-dim="100 mm"]')).toHaveCount(1);
  await expect(sketch.locator('svg[data-view="end"]')).toHaveAttribute('aria-label', /rectangular attachment 200 mm along by 100 mm around/u);

  // Folded away and back.
  await calc.locator('.wrc__sketch > summary').click();
  await expect(sketch).toBeHidden();
  await calc.locator('.wrc__sketch > summary').click();
  await expect(sketch).toBeVisible();
});

// Canvas steps S1 and S2: select an attachment and edit a dimension on the sketch.
test('a dimension on the sketch can be edited, and another attachment selected', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const sketch = calc.locator('[data-slot="sketch"]');
  const editor = calc.locator('[data-role="sketch-editor"] input');
  await expect(calc.locator('.vsketch__caption')).toContainText('Double-click a dimension to change it');

  // Double-click the shell OD in the side view: the box shows the form value; Enter keeps the new one.
  await sketch.locator('svg[data-view="side"] [data-field="shellOutsideDiameter"]').dblclick();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue('1000');
  await expect(calc.locator('[data-role="sketch-editor"] em')).toHaveText('mm');
  await editor.fill('1200');
  await editor.press('Enter');
  await expect(editor).toHaveCount(0);
  await expect(calc.locator('[data-k="shellOutsideDiameter"]')).toHaveValue('1200');
  await expect(sketch.locator('[data-dim="Ø1200 mm"]')).toHaveCount(2);
  await expect(calc.locator('.wrc__gov strong')).toBeVisible();
  await expect(sketch.locator('svg[data-view="side"] [data-field="shellOutsideDiameter"]')).toBeFocused();

  // Keyboard: Enter opens it again; Esc puts the old value back.
  await page.keyboard.press('Enter');
  await editor.fill('900');
  await editor.press('Escape');
  await expect(editor).toHaveCount(0);
  await expect(calc.locator('[data-k="shellOutsideDiameter"]')).toHaveValue('1200');

  // Tab keeps the value and opens the next dimension: the end section's attachment diameter.
  await page.keyboard.press('Enter');
  await editor.press('Tab');
  await expect(editor).toHaveAccessibleName('Attachment outside diameter, mm');
  await expect(editor).toHaveValue('219.1');

  // A value the form would not take is refused, with a message, and the box stays open.
  await editor.fill('-5');
  await editor.press('Enter');
  await expect(calc.locator('[data-role="sketch-editor"] small')).toHaveText('Enter 0 or more.');
  await editor.fill('');
  await editor.press('Enter');
  await expect(calc.locator('[data-role="sketch-editor"] small')).toHaveText('Enter a number: this one is needed.');
  await editor.press('Escape');
  await expect(calc.locator('[data-k="attachmentOutsideDiameter"]')).toHaveValue('219.1');

  // An optional input can be emptied: no cylinder length, so the note says so.
  await sketch.locator('[data-field="cylinderLength"]').dblclick();
  await editor.fill('');
  await editor.press('Enter');
  await expect(calc.locator('[data-k="cylinderLength"]')).toHaveValue('');
  await expect(calc.locator('.vsketch__caption')).toContainText('No cylinder length given');

  // US units: the box is in inches and writes inches to the form.
  await calc.locator('[data-k="units"]').selectOption('US');
  await sketch.locator('svg[data-view="end"] [data-field="shellThickness"]').dblclick();
  await expect(calc.locator('[data-role="sketch-editor"] em')).toHaveText('in');
  await editor.fill('0.5');
  await editor.press('Enter');
  await expect(calc.locator('[data-k="shellThickness"]')).toHaveValue('0.5');
  await expect(sketch.locator('[data-field="shellThickness"]')).toContainText('t 0.5 in');
  await calc.locator('[data-k="units"]').selectOption('SI');
  await expect(calc.locator('[data-k="shellThickness"]')).toHaveValue('12.7');

  // Clicking elsewhere keeps a good value, as leaving a form box does.
  await sketch.locator('[data-field="shellThickness"]').dblclick();
  await editor.fill('14');
  await calc.locator('[data-k="title"]').click();
  await expect(editor).toHaveCount(0);
  await expect(calc.locator('[data-k="shellThickness"]')).toHaveValue('14');

  // Two attachments: the other one is drawn as a button; a click selects it, as its button above does.
  await calc.locator('[data-act="addAttachment"]').click();
  await expect(calc.locator('.wrc__atts [data-attachment="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(sketch.locator('.vsketch__att[data-attachment="0"]')).toHaveCount(2);
  await sketch.locator('svg[data-view="end"] .vsketch__att[data-attachment="0"]').click();
  await expect(calc.locator('.wrc__atts [data-attachment="0"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(sketch.locator('.vsketch__att[data-attachment="1"]')).toHaveCount(2);
  // By keyboard: focus it and press Enter.
  await sketch.locator('svg[data-view="side"] .vsketch__att[data-attachment="1"]').focus();
  await page.keyboard.press('Enter');
  await expect(calc.locator('.wrc__atts [data-attachment="1"]')).toHaveAttribute('aria-pressed', 'true');
  // The angle of the selected attachment (a quarter turn round) is editable too.
  await sketch.locator('[data-field="attachmentAngle"]').dblclick();
  await expect(editor).toHaveValue('90');
  await editor.fill('135');
  await editor.press('Enter');
  await expect(calc.locator('[data-k="attachmentAngle"]')).toHaveValue('135');
  await expect(sketch.locator('[data-dim="135°"]')).toHaveCount(1);
});

test('the sketch fits a phone screen without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  const sketch = page.locator('[data-empirical-subview="WRC"] [data-role="vessel-sketch"]');
  await expect(sketch.locator('svg')).toHaveCount(2);
  for (const view of await sketch.locator('svg').all()) {
    const box = await view.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
