// TEMPORARY (ADV/FEA-35): square-domain refinement facts. Removed before ready.
import { test } from '@playwright/test';
import { destroyStage17, mountStage17 } from './helpers/lafea-stage17-playwright.js';

test('debug: square refine', async ({ page }) => {
  let mountError = null;
  try { await mountStage17(page, { square: true }); } catch (e) { mountError = String(e?.message ?? e).slice(0, 400); }
  if (mountError) { console.log(`DEBUG_SQUARE_MOUNT ${JSON.stringify(mountError)}`); return; }
  const r = await page.evaluate(() => {
    const { controller } = globalThis.__A17__;
    const before = controller.selectRetainedAnalysisMeshEvidenceV2();
    let ret; let thrown = null;
    try { ret = controller.refineAnalysisMesh({ commandId: 'D', targetType: 'ELEMENT', targetIds: [(() => { const n = new Map(before.mesh.nodes.map((x) => [x.nodeId, x])); const d = (e) => { const p = e.nodeIds.map((i) => n.get(i)); return Math.hypot(p.reduce((s, q) => s + q.x, 0) / p.length - 50, p.reduce((s, q) => s + q.y, 0) / p.length - 50); }; return before.mesh.elements.reduce((b, e) => (d(e) < d(b) ? e : b)).elementId; })()],
      targetElementLength: 12.5, lengthUnit: 'mm', reason: 'debug' }); } catch (e) { thrown = String(e?.code ?? e?.message); }
    const st = controller.getState();
    return { elements: before.mesh.elements.length, thrown, changed: ret?.changed ?? null, status: st.status,
      diag: (st.diagnostics ?? []).slice(0, 2).map((d) => d.code),
      same: controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash === before.meshHash };
  });
  console.log(`DEBUG_SQUARE_REFINE ${JSON.stringify(r)}`);
  await destroyStage17(page);
});
