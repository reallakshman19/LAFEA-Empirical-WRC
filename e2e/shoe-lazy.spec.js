import { expect, test } from '@playwright/test';

// The pipe-shoe screen loads the first time its tab is shown (src/app/shoe/shoe-lazy.js). Before that, the case is
// the one saved in this browser: a project saves and opens it, and the screen starts from it.

const shoeCase = (page) => page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.getCase());
const panelRequested = (requests) => requests.some((url) => /shoe-panel/u.test(url));

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lafea-emp-app/empirical-subview', 'WRC'); });
});

test('the shoe screen is not loaded until its tab is opened, and a project opened before then reaches it', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.reload();
  await expect(page.locator('[data-empirical-subview="WRC"] [data-act="example"]')).toBeVisible();
  expect(panelRequested(requests), 'the shoe screen is not part of the first load').toBe(false);
  await expect(page.locator('[data-empirical-subview="SHOE"] [data-role="shoe-loading"]')).toHaveCount(1);

  // Before it loads: the case is the browser's saved one (the starting case here), and a project's shoe is saved.
  const start = await shoeCase(page);
  expect(start.title).toBe('Pipe shoe');
  const project = await page.evaluate(async () => (await globalThis.LafeaEmpApp.project.snapshot()));
  expect(project.shoe.title).toBe('Pipe shoe');
  await page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.setCase({ title: 'Rack 7 shoe', pressure: 33 }));
  expect(panelRequested(requests), 'setting the case does not load the screen').toBe(false);
  expect((await shoeCase(page)).title).toBe('Rack 7 shoe');

  // Opening the tab loads the screen, which starts from that case.
  await page.locator('#empirical-tab-SHOE').click();
  const shoe = page.locator('[data-empirical-subview="SHOE"]');
  await expect(shoe.locator('[data-sk="title"]')).toHaveValue('Rack 7 shoe');
  await expect(shoe.locator('[data-sk="pressure"]')).toHaveValue('33');
  await expect(shoe.locator('[data-role="shoe-loading"]')).toHaveCount(0);
  expect(panelRequested(requests)).toBe(true);
  expect((await shoeCase(page)).pressure).toBe(33);

  // Once loaded, the case goes to the screen, as before.
  await page.evaluate(() => window.LafeaEmpApp.getController('EMPIRICAL').shoe.setCase({ title: 'Rack 8 shoe' }));
  await expect(shoe.locator('[data-sk="title"]')).toHaveValue('Rack 8 shoe');
});

test('a reload on the shoe tab loads the screen straight away', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('lafea-emp-app/empirical-subview', 'SHOE'));
  await page.reload();
  await expect(page.locator('[data-empirical-subview="SHOE"] [data-sk="title"]')).toHaveValue('Pipe shoe');
});
