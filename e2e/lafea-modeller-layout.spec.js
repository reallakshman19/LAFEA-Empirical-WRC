import { expect, test } from '@playwright/test';

// The modeller page is laid out like the WRC calculator: one bar, then three columns that each scroll on their own.
// From 851 px wide the page is exactly one screen: the 3-D view, the drawing and the WRC result are all in view
// together, so a dimension edit on the drawing and the stress it changes can be watched at the same time.

const box = locator => locator.evaluate(element => {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
});
const inWindow = (r, size) => r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 && r.right <= size.width + 1 && r.bottom <= size.height + 1;
const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const pageSize = page => page.evaluate(() => ({ scrollHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));

async function loadNozzle(page) {
  await page.goto('/modeller.html');
  await page.getByRole('group', { name: 'Load a sample model' }).getByRole('button', { name: 'Sample: nozzle through a pipe wall' }).click();
  await expect(page.locator('#feature-count')).toHaveText('14 / 14 features');
  await expect(page.locator('[data-wrc-screen="nozzle-wrc"]')).toHaveAttribute('data-state', 'calculated', { timeout: 60000 });
  await expect(page.locator('#vessel-drawing svg[data-view="side"]')).toBeVisible();
}

for (const size of [{ width: 1400, height: 900 }, { width: 1280, height: 800 }]) {
  test(`at ${size.width}×${size.height} the page is one screen with the 3-D view, drawing and WRC result in view`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize(size);
    await loadNozzle(page);
    const measured = await pageSize(page);
    expect(measured.scrollHeight).toBeLessThanOrEqual(size.height + 1);
    expect(measured.scrollWidth).toBeLessThanOrEqual(measured.clientWidth + 1);
    const canvas = await box(page.locator('#canvas'));
    const drawing = await box(page.locator('.model-drawing-pane'));
    const side = await box(page.locator('#vessel-drawing svg[data-view="side"]'));
    const wrc = await box(page.locator('[data-wrc-screen="nozzle-wrc"]'));
    expect(inWindow(canvas, size)).toBe(true);
    expect(inWindow(drawing, size)).toBe(true);
    expect(overlap(canvas, drawing)).toBe(0);
    // Side by side: the drawing starts to the right of the 3-D view, on the same rows.
    expect(drawing.left).toBeGreaterThanOrEqual(canvas.right - 1);
    expect(Math.abs(drawing.top - canvas.top)).toBeLessThan(2);
    // The side view starts inside the drawing pane, and the WRC row starts inside the window.
    expect(side.top).toBeGreaterThanOrEqual(drawing.top - 1);
    expect(side.top).toBeLessThan(drawing.bottom);
    expect(wrc.top).toBeGreaterThanOrEqual(0);
    expect(wrc.top + 20).toBeLessThanOrEqual(size.height);
  });
}

test('help text and settings are hidden until asked for, and the bar keeps every action', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/modeller.html');
  const intro = page.locator('.model-intro');
  await expect(intro).toBeHidden();
  await page.getByLabel('Help text').check();
  await expect(intro).toBeVisible();
  await page.getByLabel('Help text').uncheck();
  await expect(intro).toBeHidden();

  const settings = page.locator('#model-settings');
  await expect(page.getByLabel('History limit')).toBeHidden();
  await settings.locator('summary').click();
  await expect(page.getByLabel('History limit')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry exact geometry' })).toBeVisible();
  // The drop-down covers the page instead of moving it.
  expect((await pageSize(page)).scrollHeight).toBeLessThanOrEqual(901);
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('History limit')).toBeHidden();
  await settings.locator('summary').click();
  await page.locator('#canvas').click({ position: { x: 5, y: 5 } });
  await expect(page.getByLabel('History limit')).toBeHidden();

  for (const name of ['New model (clear current)', 'Save model', 'Export engineering model', 'New feature', 'Delete selected', 'Undo', 'Redo', 'Fit']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }
  for (const label of ['Open model', 'Recover committed edits in this tab', 'Show construction bodies', 'Section offset (mm)']) {
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByLabel('Projection', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Aligned view', { exact: true })).toBeVisible();
  // Each bar group and the view strip sit on one line at this width.
  expect((await box(page.locator('.model-bar'))).height).toBeLessThan(60);
  expect((await box(page.locator('.model-viewbar'))).height).toBeLessThan(50);
});

// CI's Linux font is wider than Windows': the bar once wrapped there (80 px) while passing here. Force a wide font
// so a Windows run sees the same: from 1280 px the title shortens instead, and every control stays on screen.
for (const width of [1400, 1280]) {
  test(`with a wide font at ${width} px the bar and the view strip stay on one line with every control on screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/modeller.html');
    await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
    expect((await box(page.locator('.model-bar'))).height).toBeLessThan(60);
    expect((await box(page.locator('.model-viewbar'))).height).toBeLessThan(50);
    for (const control of await page.locator('.model-bar :is(button, summary, a, input), .model-viewbar :is(button, select, input)').all()) {
      const r = await box(control);
      expect(r.right, await control.evaluate(e => e.id || e.textContent)).toBeLessThanOrEqual(width + 1);
    }
    expect((await pageSize(page)).scrollWidth).toBeLessThanOrEqual(width + 1);
    // Nothing in the centre spills over the right-hand panel (CI: the drawing pane covered "Apply feature" and four
    // modeller tests timed out), and no control in the view strip spills over its neighbour.
    const right = await box(page.locator('.model-layout > .model-col').last());
    for (const part of ['.model-viewbar', '.model-drawing-pane', '#vessel-drawing']) expect((await box(page.locator(part))).right, part).toBeLessThanOrEqual(right.left);
    for (const label of await page.locator('.model-viewbar > label').all()) {
      expect(await label.evaluate(e => e.scrollWidth - e.clientWidth), await label.textContent()).toBeLessThanOrEqual(1);
    }
    expect(await page.locator('.model-viewbar').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  });
}

test('the 3D share slider and the workspace choice divide the centre', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1400, height: 900 });
  await loadNozzle(page);
  const width = async () => [(await box(page.locator('#canvas'))).width, (await box(page.locator('.model-drawing-pane'))).width];
  const [canvasAtHalf, drawingAtHalf] = await width();
  expect(Math.abs(canvasAtHalf - drawingAtHalf)).toBeLessThan(40);
  await page.locator('#canvas-height').fill('70');
  await expect.poll(async () => (await width())[0]).toBeGreaterThan(canvasAtHalf * 1.25);
  await page.locator('#workspace-layout').selectOption('three');
  await expect(page.locator('.model-drawing-pane')).toBeHidden();
  await page.locator('#workspace-layout').selectOption('drawing');
  await expect(page.locator('#canvas')).toBeHidden();
  await page.locator('#workspace-layout').selectOption('split');
  await expect(page.locator('#canvas')).toBeVisible();
  await expect(page.locator('.model-drawing-pane')).toBeVisible();
});

test('a smaller window stacks the 3-D view over the drawing, and a narrow one is a single scrolling column', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1100, height: 700 });
  await loadNozzle(page);
  let measured = await pageSize(page);
  expect(measured.scrollHeight).toBeLessThanOrEqual(701);
  const canvas = await box(page.locator('#canvas'));
  const drawing = await box(page.locator('.model-drawing-pane'));
  expect(inWindow(canvas, { width: 1100, height: 700 })).toBe(true);
  expect(inWindow(drawing, { width: 1100, height: 700 })).toBe(true);
  expect(drawing.top).toBeGreaterThanOrEqual(canvas.bottom - 1);

  await page.setViewportSize({ width: 800, height: 1000 });
  measured = await pageSize(page);
  expect(measured.scrollHeight).toBeGreaterThan(1000);
  expect(measured.scrollWidth).toBeLessThanOrEqual(measured.clientWidth + 1);
  const narrowCanvas = await box(page.locator('#canvas'));
  const features = await box(page.locator('#features'));
  expect(narrowCanvas.height).toBeGreaterThan(280);
  // One column, the view first.
  expect(features.top).toBeGreaterThan(narrowCanvas.bottom);
});
