import { expect, test } from '@playwright/test';

const HOST_URL = '/lafea.html';

test('standalone LAFEA entry boots without combined, LFEA, demo, or generic benchmark authority', async ({ page }) => {
  await page.goto(HOST_URL);

  const appRoot = page.locator('[data-lafea-app-root]');
  const workbench = page.locator('[data-role="lafea-workbench"]');
  await expect(appRoot).toHaveCount(1);
  await expect(workbench).toHaveCount(1);
  // The analytical stages LAFEA.1 and LAFEA.2 are one EMP.1 product button now; the FEA stages are LAFEA.3 to LAFEA.6.
  await expect(workbench.locator('.lafea-workbench__stages [data-stage-id]')).toHaveCount(4);
  await expect(workbench.locator('.lafea-workbench__stages [data-method="ANALYTICAL"]')).toHaveCount(1);
  // The old ANALYTICAL_CALC tab and the LAFEA.1/LAFEA.2 stage buttons were replaced upstream by the EMP.1 workflow
  // (covered by the emp1-* specs). What this entry must still guarantee: no demo, no generic benchmark, import and run present.
  await expect(workbench.locator('[data-role="lafea-import"]')).toHaveCount(1); // a file input, hidden behind its label
  await expect(workbench.locator('[data-role="lafea-run"]')).toHaveCount(1); // in the EMP.1 step panel, not shown on boot
  // The shared workbench still renders the [SIMULATED] demo and benchmark buttons; this entry hides them in
  // src/lafea-app/app.css. Hidden (or absent) is what must hold.
  await expect(workbench.locator('[data-role="lafea-mock"]')).toBeHidden();
  await expect(workbench.locator('[data-role="lafea-benchmark"]')).toBeHidden();
  await expect(workbench.locator('[data-role="lafea-benchmark-host"]')).toBeHidden();

  const authority = await page.evaluate(() => ({
    combinedWorkspacePublished: Object.hasOwn(globalThis, 'AnalysisWorkspace'),
    scripts: [...document.scripts].map((script) => script.getAttribute('src') ?? ''),
  }));
  expect(authority.combinedWorkspacePublished).toBe(false);
  expect(authority.scripts.some((src) => src.includes('/src/main.js'))).toBe(false);
  expect(authority.scripts.some((src) => src.includes('/src/lfea/'))).toBe(false);
});
