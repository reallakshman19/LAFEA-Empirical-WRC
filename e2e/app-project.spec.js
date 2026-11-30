import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

// Phase 6 (PL-10): one project file for both tabs, one report, CSV tables.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function openMenu(page) {
  const menu = page.locator('[data-role="project-menu"]');
  if (!(await menu.evaluate((el) => el.open))) await menu.locator('summary').click();
  return menu;
}

test('save a project, change everything, open it again: both tabs get their inputs back', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');

  // The plate inputs, as the plate form stores them, without opening the LAFEA tab.
  await page.evaluate(() => localStorage.setItem('lafea-emp-app/lafea-plate', JSON.stringify({
    title: 'Plate from the project', units: 'SI', shape: 'HOLE', length: 500, height: 250, thickness: 12, holeDiameter: 25,
    elasticModulus: 200000, poissonRatio: 0.3, meshSize: 50, probe: null,
    edges: { LEFT: { support: 'FIXED', normal: 0, shear: 0 }, RIGHT: { support: 'FREE', normal: 80, shear: 0 }, BOTTOM: { support: 'FREE', normal: 0, shear: 0 }, TOP: { support: 'FREE', normal: 0, shear: 0 } },
  })));

  const menu = await openMenu(page);
  const downloadPromise = page.waitForEvent('download');
  await menu.locator('[data-project-act="save"]').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('vessel-with-two-nozzles-and-a-lug.lafea-project.json');
  const path = await download.path();
  const saved = JSON.parse(await readFile(path, 'utf8'));
  expect(saved.schema).toBe('lafea-emp-app/project/v1');
  expect(saved.wrc.vessel.attachments).toHaveLength(3);
  expect(saved.lafea.plate.length).toBe(500);

  // Change both tabs, then open the file: a confirmation, then everything is back.
  await calc.locator('[data-act="example"]').selectOption('VESSEL:CAESAR_GLOBAL');
  await expect.poll(async () => page.evaluate(async () => (await globalThis.LafeaEmpApp.project.snapshot()).wrc.vessel.attachments.length)).toBe(1);
  await page.evaluate(() => localStorage.removeItem('lafea-emp-app/lafea-plate'));
  page.once('dialog', (dialog) => dialog.accept());
  await (await openMenu(page)).locator('[data-project-file]').setInputFiles(path);
  await expect.poll(async () => page.evaluate(async () => (await globalThis.LafeaEmpApp.project.snapshot()).wrc.vessel.attachments.length)).toBe(3);
  const back = await page.evaluate(async () => globalThis.LafeaEmpApp.project.snapshot());
  expect({ ...back, savedAt: null }).toEqual({ ...saved, savedAt: null });

  // The LAFEA tab opens on the project's plate.
  await page.locator('[data-app-nav="LAFEA"]').click();
  const form = page.locator('[data-role="lafea-plate"]');
  await form.locator('summary').click();
  await expect(form.locator('[data-plate="length"]')).toHaveValue('500');
  await expect(form.locator('[data-plate="holeDiameter"]')).toHaveValue('25');

  // With the LAFEA tab open, opening a project fills its form directly, and saving reads the form.
  await page.evaluate(async (project) => {
    await globalThis.LafeaEmpApp.project.apply({ ...project, lafea: { ...project.lafea, plate: { ...project.lafea.plate, length: 640 } } });
  }, saved);
  await expect(form.locator('[data-plate="length"]')).toHaveValue('640');
  await form.locator('[data-plate="height"]').fill('300');
  await form.locator('[data-plate="height"]').dispatchEvent('change');
  const fromForm = await page.evaluate(async () => (await globalThis.LafeaEmpApp.project.snapshot()).lafea.plate);
  expect([fromForm.length, fromForm.height]).toEqual([640, 300]);
});

test('the project report has the empirical part and says what is left out; the tables download as CSV', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  await calc.locator('[data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
  const html = await page.evaluate(async () => globalThis.LafeaEmpApp.project.reportHtml());
  expect(html).toContain('Part A. Empirical: WRC 537 local stress');
  expect(html).toContain('Part B, the shell-FE cross-check: not run on the current inputs, so not included.');
  expect(html).toContain('data-role="vessel-summary"');

  const popupPromise = page.waitForEvent('popup');
  await (await openMenu(page)).locator('[data-project-act="report"]').click();
  const popup = await popupPromise;
  await expect(popup.locator('h1').first()).toContainText('Project report');
  await popup.close();

  const names = [];
  page.on('download', (d) => names.push(d.suggestedFilename()));
  await (await openMenu(page)).locator('[data-project-act="csv"]').click();
  await expect.poll(() => names.length).toBe(2);
  expect(names.sort()).toEqual(['vessel-with-two-nozzles-and-a-lug-vessel-summary.csv', 'vessel-with-two-nozzles-and-a-lug-wrc537-stresses.csv']);
});

test('a file that is not a project is refused with a plain message, and nothing changes', async ({ page }) => {
  const before = await page.evaluate(async () => globalThis.LafeaEmpApp.project.snapshot());
  const messages = [];
  page.on('dialog', (dialog) => { messages.push(dialog.message()); dialog.accept(); });
  await (await openMenu(page)).locator('[data-project-file]').setInputFiles({
    name: 'other.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ schema: 'something-else' })),
  });
  await expect.poll(() => messages.length).toBe(1);
  expect(messages[0]).toContain('not a project, vessel or WRC case file');
  const after = await page.evaluate(async () => globalThis.LafeaEmpApp.project.snapshot());
  expect({ ...after, savedAt: null }).toEqual({ ...before, savedAt: null });
});

test('phone: the Project menu fits the screen and the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  const menu = await openMenu(page);
  const list = await menu.locator('.app-project__list').boundingBox();
  expect(list.x).toBeGreaterThanOrEqual(0);
  expect(list.x + list.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
