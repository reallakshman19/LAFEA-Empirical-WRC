import { expect, test } from '@playwright/test';

test.setTimeout(180000);

test('LAFEA example: load → mesh → solve → convergence → results published', async ({ page }) => {
  await page.goto('/index.html#LAFEA');
  // The workbench is lazy-loaded when the LAFEA tab opens: wait for the tab, not the page load.
  await page.evaluate(() => globalThis.LafeaEmpApp.whenReady('LAFEA'));
  await expect(page.locator('[data-app-view="LAFEA"] [data-role="lafea-loading"]')).toHaveCount(0);
  const bar = page.locator('[data-role="lafea-example-bar"]');
  await expect(bar.locator('[data-lafea-example="solve"]')).toBeDisabled();
  // Duplicate EMP.1 entry and unimplemented LAFEA.6 are hidden in this view
  await expect(page.locator('[data-app-view="LAFEA"] .lafea-workbench__stages [data-product-id="EMP.1"]')).toBeHidden();

  await bar.locator('[data-lafea-example="load"]').click();
  await expect(bar.locator('[data-lafea-example-status]')).toContainText('Mesh 40 mm qualified');

  const summary = await page.evaluate(() => globalThis.LafeaEmpApp.getController('LAFEA').solveExample());
  expect(summary.status).toBe('CURRENT_PASS');
  expect(summary.classification).toBe('MONOTONIC_CONVERGING');
  expect(summary.resultReady).toBe(true);
  expect(summary.levels.map((l) => l.h)).toEqual([40, 20, 10]);
  // Converging monotonically towards beam theory (Timoshenko): within 3% on the fine mesh
  const values = summary.levels.map((l) => Math.abs(l.value));
  expect(values[1]).toBeGreaterThan(values[0]);
  expect(values[2]).toBeGreaterThan(values[1]);
  expect(Math.abs(summary.differencePercent)).toBeLessThan(3);
  await expect(bar.locator('[data-lafea-example-status]')).toContainText('Results are published');
  await expect(page.locator('[data-app-view="LAFEA"]')).toContainText('Results are ready for review');

  // The result view draws the contour colours, under the drawing of the mesh, with their scale (ADV/FEA-73).
  const view = page.locator('[data-app-view="LAFEA"] [data-result-status]').first();
  await expect(view).toHaveAttribute('data-result-status', 'READY');
  await expect(view).toHaveAttribute('data-result-renderer', 'THREE_WEBGL');
  await expect(view.locator('[data-role="lafea-result-colour-scale"]')).toContainText('Displacement, load case');
  await view.scrollIntoViewIfNeeded();
  const mesh = await view.locator('[data-role="lafea-retained-mesh-overlay"]').boundingBox();
  const frame = { x: mesh.x - 12, y: mesh.y - 12, width: mesh.width + 24, height: mesh.height + 24 };
  const shot = (await page.screenshot({ clip: frame, scale: 'css' })).toString('base64');
  const seen = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
    const lit = (x, y) => { const [r, g, b] = ctx.getImageData(x, y, 1, 1).data; return Math.max(r, g, b); };
    const [w, h] = [image.width, image.height]; const hues = { blue: 0, green: 0, red: 0 }; let inside = 0;
    for (let x = 14; x < w - 14; x += 3) for (let y = 14; y < h - 14; y += 3) {
      const [r, g, b] = ctx.getImageData(x, y, 1, 1).data; inside += 1;
      if (b > 120 && b > r + 60 && g < 200) hues.blue += 1; else if (g > 120 && g > b + 40 && r < 220) hues.green += 1; else if (r > 120 && r > g + 60) hues.red += 1;
    }
    // Just outside the mesh's four sides, at a quarter of each (the loads and supports stand on the corners and the middles).
    const outside = [[w * 0.3, 3], [w * 0.3, h - 4], [3, h * 0.3], [w - 4, h * 0.3]].map(([x, y]) => lit(Math.round(x), Math.round(y)));
    return { share: Object.fromEntries(Object.entries(hues).map(([k, v]) => [k, v / inside])), outside };
  }, shot);
  for (const [hue, share] of Object.entries(seen.share)) expect(share, `${hue} in ${JSON.stringify(seen)}`).toBeGreaterThan(0.05);
  for (const v of seen.outside) expect(v, `nothing is drawn outside the mesh: ${JSON.stringify(seen)}`).toBeLessThan(90);
});
