import { expect, test } from '@playwright/test';

// A round post trimmed to the outside of a straight pipe, at every quarter position and five sizes.
// Before the fix, the pipe envelope's seam sat at 0° and OCCT's cut failed from 35 mm radius at 0°.
// Each OCCT volume is compared with an independent integral of the part of the post outside the pipe.
const R = 110, LENGTH = 70, OFFSET = -10;

/** Volume of a radius-r post, axis radial, base at R+OFFSET, outside a cylinder of radius R. */
function outsideVolume(r) {
  const x0 = R + OFFSET, top = x0 + LENGTH, n = 20000, h = Math.PI / n;
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const t = -Math.PI / 2 + i * h, c = Math.cos(t), y = r * Math.sin(t);
    const f = 2 * r * r * c * c * (top - Math.max(x0, Math.sqrt(R * R - y * y)));
    sum += f * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2);
  }
  return (sum * h) / 3;
}

test('posts of 25–60 mm radius trim cleanly at 0°, 90°, 180° and 270° on a straight pipe', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/modeller.html');
  const radii = [25, 35, 40, 50, 60], azimuths = [0, 90, 180, 270];
  const result = await page.evaluate(async ({ radii, azimuths, R, LENGTH, OFFSET }) => {
    const [{ createDocument, createEvaluator }, { operations }, { kernelPlan }, { createKernelClient }] = await Promise.all([
      import('/src/app/modeller/document.js'), import('/src/app/modeller/analytic-operations.js'),
      import('/src/app/modeller/solid-operations.js'), import('/src/app/modeller/kernel-client.js'),
    ]);
    const fs = [];
    const add = (id, op, params = {}, inputs = []) => { fs.push({ id, op, params, inputs }); return id; };
    add('section', 'annulus', { outerRadius: R, thickness: 20 });
    add('path', 'line-path', { length: 300 });
    add('pipe', 'sweep-annulus', {}, ['section', 'path']);
    for (const r of radii) {
      const body = add(`post${r}`, 'solid-cylinder', { radius: r, length: LENGTH });
      for (const az of azimuths) {
        const placed = add(`placed${r}-${az}`, 'place-on-surface', { station: 0.5, azimuth: az, offset: OFFSET, inclination: 0, roll: 0 }, [body, 'pipe']);
        add(`trim${r}-${az}`, 'trim-exterior', {}, [placed, 'pipe']);
      }
    }
    const doc = createDocument(fs, 0), evaluated = createEvaluator(operations).evaluate(doc), plan = kernelPlan(doc, evaluated.values);
    const actual = await new Promise((resolve, reject) => {
      const client = createKernelClient((r) => { client.destroy(); resolve(r); }, (e) => { client.destroy(); reject(new Error(e)); });
      client.submit({ solids: plan, tolerance: 0.2, angularTolerance: 0.15, volumeTolerance: 1e-5 });
    });
    return {
      graph: [...evaluated.diagnostics],
      diagnostics: actual.diagnostics,
      volumes: Object.fromEntries(actual.results.filter(([id]) => id.startsWith('trim')).map(([id, v]) => [id, v.volume])),
    };
  }, { radii, azimuths, R, LENGTH, OFFSET });
  expect(result.graph).toEqual([]);
  expect(result.diagnostics).toEqual([]);
  for (const r of radii) {
    const want = outsideVolume(r);
    for (const az of azimuths) {
      const got = result.volumes[`trim${r}-${az}`];
      expect(got, `r=${r} at ${az}° was built`).toBeTruthy();
      expect(Math.abs(got - want) / want, `r=${r} at ${az}°: ${got} vs ${want}`).toBeLessThan(1e-4);
    }
  }
});
