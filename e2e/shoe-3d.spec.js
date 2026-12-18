import { expect, test } from '@playwright/test';

// Batch 5a: the Pipe shoe tab's shoe, built in the 3D modeller with the solid kernel, plates standing on their pad.
const CASE_KEY = 'lafea-emp-app/pipe-shoe/case';
const shoeCase = {
  pipe: { outsideDiameter: 220, wall: 20, corrosionAllowance: 0, millTolerance: { value: 0, unit: 'mm' } },
  pad: { on: true, width: 150, length: 200, thickness: 8, millTolerance: { value: 0, unit: 'mm' } },
  shoe: { type: 'E', webLength: 150, gussetLength: 80, plateThickness: 10, height: 100, weldLeg: 6 },
};

test('the Pipe shoe tab\'s shoe is built in the modeller: one body per plate, on its pad, by the solid kernel', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/modeller.html');
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [CASE_KEY, shoeCase]);
  // The sample's straight pipe: outside diameter 220 mm, 300 mm long.
  await page.getByRole('group', { name: 'Load a sample model' }).getByRole('button', { name: 'Sample: solid trunnion on a pipe' }).click();
  await expect(page.locator('#feature-count')).toHaveText('9 / 9 features');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 60000 });

  await page.locator('#assembly-tools summary').click();
  await page.getByLabel('Assembly configuration').selectOption('pipe-shoe');
  await page.getByLabel('Assembly host', { exact: true }).selectOption('pipe');
  await expect(page.getByLabel('Assembly azimuth (degrees; underneath = 180)', { exact: true })).toHaveValue('180');
  await expect(page.getByLabel('Assembly overlap offset (mm)', { exact: true })).toHaveCount(0);
  await page.getByLabel('Assembly feature prefix', { exact: true }).fill('shoe');
  await page.getByLabel('Assembly host station (0–1)', { exact: true }).fill('0.5');
  await page.getByRole('button', { name: 'Create editable assembly' }).click();
  await expect(page.locator('#assembly-tools [role="status"]')).toContainText('Created');

  // Type E is three plates (a web, two gussets), joined twice; then placed, trimmed, welded (5c2), the pad, the plates on it.
  for (const id of ['shoe-plate-1', 'shoe-plate-2', 'shoe-plate-3', 'shoe-plates-3', 'shoe-placed', 'shoe-attachment', 'shoe-weld', 'shoe-reinforcement', 'shoe-pad-cut', 'shoe-on-pad']) {
    await expect(page.locator(`[data-feature="${id}"]`)).toHaveCount(1);
  }
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 90000 });
  const body = page.locator('[data-kernel-feature="shoe-on-pad"]');
  await expect(body).toBeVisible();
  const volume = Number(await body.getAttribute('data-volume'));
  // Less than the three plates as flat prisms of the full height (they are trimmed to the pipe and cut by the pad),
  // and more than the plates above the pad alone.
  const prisms = (150 * 10 + 2 * 10 * 80) * 100;
  const abovePad = (150 * 10 + 2 * 10 * 80 - 10 * 10 * 2) * (100 - 8 - 12);
  expect(volume).toBeLessThan(prisms);
  expect(volume).toBeGreaterThan(abovePad);
  // The pad is a body of its own: 200 mm along, its 150 mm arc wrapped on the 110 mm radius, 8 mm thick. Its flat
  // footprint is the chord, so at radius r it covers 2·asin(chord / 2r) of the circle.
  const pad = page.locator('[data-kernel-feature="shoe-reinforcement"]');
  await expect(pad).toBeVisible();
  const chord = 2 * 110 * Math.sin(150 / 220);
  let band = 0;
  for (let i = 0; i < 1000; i += 1) { const r = 110 + (i + 0.5) * 0.008; band += 2 * Math.asin(chord / (2 * r)) * r * 0.008; }
  expect(Number(await pad.getAttribute('data-volume'))).toBeCloseTo(200 * band, -1);

  // One undo takes the whole shoe away; a refusal is in plain words.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('[data-feature="shoe-on-pad"]')).toHaveCount(0);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify({ ...value, pipe: { ...value.pipe, outsideDiameter: 323.85 } })), [CASE_KEY, shoeCase]);
  await page.getByRole('button', { name: 'Create editable assembly' }).click();
  await expect(page.locator('#assembly-tools [role="status"]')).toContainText("The host pipe's outside diameter is 220.0 mm, the shoe's pipe 323.9 mm");
});
