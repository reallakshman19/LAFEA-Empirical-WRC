import { expect, test } from '@playwright/test';

// The two sample icons in the modeller toolbar each load a whole model, and its WRC 537 screen is calculated.
test('the sample icons load the trunnion and the nozzle models', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  const samples = page.getByRole('group', { name: 'Load a sample model' });
  for (const [name, count, screen] of [
    ['Sample: solid trunnion on a pipe', '9 / 9 features', 'trunnion-wrc'],
    ['Sample: nozzle through a pipe wall', '14 / 14 features', 'nozzle-wrc'],
  ]) {
    await samples.getByRole('button', { name }).click();
    await expect(page.locator('#feature-count')).toHaveText(count);
    await expect(page.locator(`[data-wrc-screen="${screen}"]`)).toHaveAttribute('data-state', 'calculated', { timeout: 60000 });
    await expect(page.locator(`[data-wrc-screen="${screen}"]`)).toContainText('WRC 537, γ = 5 row');
  }
});

// UI audit (docs/modelling-tool/MODELLER-UI-AUDIT.md): what you select, type and set shows on the 3-D view.
async function trunnion(page) {
  await page.goto('/modeller.html');
  await page.getByRole('button', { name: 'Sample: solid trunnion on a pipe' }).click();
  await expect(page.locator('[data-wrc-screen="trunnion-wrc"]')).toHaveAttribute('data-state', 'calculated', { timeout: 60000 });
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 60000 });
}
const pick = (page, id) => page.locator(`#features [data-feature="${id}"]`).click();

test('every selected feature has a mark, and a typed size shows before it is saved', async ({ page }) => {
  test.setTimeout(120000);
  await trunnion(page);
  const canvas = page.locator('#canvas');
  for (const [id, marks] of [['pipe-section', 'line line'], ['pipe-path', 'line'], ['trunnion-body', 'body'], ['trunnion-placed', 'body arrow line'],
    ['trunnion-weld', 'line'], ['trunnion-load', 'line arrow arrow'], ['trunnion-wrc', 'line arrow arrow'], ['trunnion', '']]) {
    await pick(page, id);
    await expect(canvas, id).toHaveAttribute('data-selection-marks', marks);
  }
  await pick(page, 'trunnion-body');
  const radius = page.locator('#model-field-radius'), note = page.locator('#draft-note');
  await radius.fill('40');
  await expect(canvas).toHaveAttribute('data-draft-bodies', '1');
  await expect(note).toContainText('Not saved yet');
  await expect(page.locator('#model-status')).toContainText('Model revision 0');
  await radius.fill('');
  await expect(note).toHaveText('INPUT_REQUIRED: Radius (mm).');
  await expect(canvas).toHaveAttribute('data-draft-bodies', '0');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(page.locator('#model-status')).toContainText('Model revision 0');
  await radius.press('Escape');
  await expect(radius).toHaveValue('25');
  await expect(note).toHaveText('');
});

test('an attachment that misses its host warns while typing, on the view and on its WRC result', async ({ page }) => {
  test.setTimeout(120000);
  await trunnion(page);
  const warning = page.locator('[data-contact-warning="trunnion"]'), wrc = page.locator('[data-wrc-screen="trunnion-wrc"]');
  await expect(warning).toHaveCount(0);
  await expect(wrc).toHaveAttribute('data-contact', 'full');
  await pick(page, 'trunnion-placed');
  const offset = page.locator('#model-field-offset');
  await offset.fill('20');
  await expect(page.locator('#draft-note')).toContainText('its base is 20.0 mm clear of it');
  await expect(warning).toHaveCount(0);
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(warning).toContainText('Set "Normal offset" of trunnion-placed to -2.9 mm or lower.');
  await expect(page.locator('#canvas')).toHaveAttribute('data-warning-marks', 'line line');
  await expect(wrc).toHaveAttribute('data-contact', 'clear');
  await expect(wrc).toContainText('Does not apply here');
  await expect(wrc.getByRole('button', { name: 'Download record' })).toBeDisabled();
  await warning.getByRole('button', { name: 'Edit trunnion-placed' }).click();
  await expect(offset).toBeFocused();
  await offset.fill('-2.9');
  await page.getByRole('button', { name: 'Apply feature' }).click();
  await expect(warning).toHaveCount(0);
  await expect(wrc).toHaveAttribute('data-contact', 'full');
  await expect(wrc).not.toContainText('Does not apply here');
  await expect(wrc.getByRole('button', { name: 'Download record' })).toBeEnabled();
  // The built shape agrees: at the suggested offset its contact area can be measured all round.
  await expect(page.locator('[data-region="trunnion-weld"]')).toHaveAttribute('data-state', 'footprint', { timeout: 60000 });
});

test('display segments change the built shape on the view, and the WRC record has its equations', async ({ page }) => {
  test.setTimeout(120000);
  await trunnion(page);
  const triangles = async () => Number(await page.locator('#canvas').getAttribute('data-display-triangles'));
  const volume = page.locator('[data-kernel-feature="trunnion"]'), before = await triangles(), built = await volume.getAttribute('data-volume');
  await page.locator('#model-settings summary').click();
  const segments = page.locator('#segments');
  const set = async (value) => { await segments.fill(value); await segments.press('Tab'); await expect(page.locator('#kernel-status')).toHaveAttribute('data-state', 'ready', { timeout: 60000 }); };
  await set('120');
  await expect.poll(triangles).toBeGreaterThan(before * 2);
  await expect(page.locator('#kernel-angle')).toHaveValue('0.0524');
  await set('8');
  await expect.poll(triangles).toBeLessThan(before);
  await expect(volume).toHaveAttribute('data-volume', built);
  await page.keyboard.press('Escape');
  const pending = page.waitForEvent('download');
  await page.locator('[data-wrc-screen="trunnion-wrc"]').getByRole('button', { name: 'Download record' }).click();
  const file = await (await pending).createReadStream();
  let html = '';
  for await (const chunk of file) html += chunk;
  expect(html).toContain('WRC 537');
  expect(html).toContain('32.08');
  expect(html).toContain('Loads act at the junction on the pipe surface; pressure thrust is not added.');
});
