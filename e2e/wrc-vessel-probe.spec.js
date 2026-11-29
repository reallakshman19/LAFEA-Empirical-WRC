import { expect, test } from '@playwright/test';

// Roadmap stage B, step B4: the probe on the stress map, and overlapping zones.

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html#EMPIRICAL');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('[data-empirical-subview="WRC"] [data-act="example"]').selectOption('VESSEL:TWO_NOZZLES_LUG');
});

/** The screen point of a spot on the drawing: an attachment's centre, or a pixel offset from it. */
async function screenOf(page, move, dx = 0, dy = 0) {
  return page.evaluate(({ move, dx, dy }) => {
    const svg = document.querySelector('[data-slot="unrolled"] svg');
    const box = svg.querySelector(`[data-move="${move}"] .vunroll__foot`).getBBox();
    const p = new DOMPoint(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy).matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  }, { move, dx, dy });
}

test('the probe reads the map; overlapping zones are hatched and listed', async ({ page }) => {
  const calc = page.locator('[data-empirical-subview="WRC"]');
  const probe = calc.locator('[data-role="stress-probe"]');
  await calc.locator('.wrc__unrolled summary').click();
  await expect(probe).toHaveText('Point at the shell (or tap it) to read the estimated stress there.');
  await expect(calc.locator('[data-role="vessel-checks"] li[data-level="zone"]')).toHaveCount(0);

  // N2 next to L1: their zones overlap.
  await calc.locator('.wrc__atts [data-attachment="1"]').click();
  await calc.locator('[data-k="attachmentStation"]').fill('2850');
  await calc.locator('[data-k="attachmentAngle"]').fill('170');
  await expect(calc.locator('[data-role="vessel-checks"] li[data-level="zone"]')).toHaveText('≈ N2 and L1: their estimated stress zones overlap (hatched on the stress map). WRC 537 does not cover this; each is checked on its own and nothing is added.');
  await expect(calc.locator('[data-role="stress-map-overlap"] rect').first()).toBeAttached();
  await expect(calc.locator('[data-role="stress-map-legend"]')).toContainText('two zones overlap');

  await calc.locator('[data-slot="unrolled"] svg').scrollIntoViewIfNeeded();
  let p = await screenOf(page, 2);
  await page.mouse.move(p.x, p.y);
  await expect(probe).toHaveText(/inside L1's footprint\. Its stresses are the 8 WRC 537 points in its results\.$/u);
  p = await screenOf(page, 2, 0, 0);
  await page.mouse.move(p.x + 14, p.y); // just past L1's end along the shell
  await expect(probe).toHaveText(/estimated [\d.]+ MPa, from L1, \d+ mm from its edge \(its WRC 537 governing value: 153\.38 MPa at Au, Case 1\)\..*App's estimate, not WRC 537\.$/u);
  p = await screenOf(page, 0, 40, 60);
  await page.mouse.move(p.x, p.y);
  await expect(probe).toHaveText(/outside every attachment's zone, so about the pressure stress\. App's estimate, not WRC 537\.$/u);

  // Map hidden: the probe says so, and the overlap is still listed.
  await calc.locator('[data-act="mapToggle"]').uncheck();
  p = await screenOf(page, 2, 20, 0);
  await page.mouse.move(p.x, p.y);
  await expect(probe).toHaveText('Turn the stress map on to read it here.');
  await expect(calc.locator('[data-role="vessel-checks"] li[data-level="zone"]')).toHaveCount(1);

  // Moved apart again: no overlap.
  await calc.locator('[data-k="attachmentStation"]').fill('2400');
  await calc.locator('[data-k="attachmentAngle"]').fill('90');
  await expect(calc.locator('[data-role="vessel-checks"] li[data-level="zone"]')).toHaveCount(0);
});
