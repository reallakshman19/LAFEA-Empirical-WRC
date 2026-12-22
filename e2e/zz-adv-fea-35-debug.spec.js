// TEMPORARY (ADV/FEA-35): ways to build a conflicting mesh for the golden-journey conflict test. Removed before ready.
import { test } from '@playwright/test';
import { destroyStage17, mountStage17 } from './helpers/lafea-stage17-playwright.js';

const out = (label, value) => console.log(`DEBUG_${label} ${JSON.stringify(value)}`);

test('debug: conflict by source change and regeneration', async ({ page }) => {
  await mountStage17(page);
  const r = await page.evaluate(() => {
    const { controller, api } = globalThis.__A17__;
    const steps = [];
    const original = structuredClone(controller.selectRetainedAnalysisMeshEvidenceV2());
    const note = (label) => { const st = controller.getState(); const s = st.stages['LAFEA.3'];
      steps.push({ label, status: st.status, diag: (st.diagnostics ?? []).slice(0, 2).map((d) => d.code),
        meshHash: controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash ?? null, profileHash: original.meshProfileHash }); };
    try { api.changeSourceMaterial(controller); } catch (e) { steps.push({ thrown: String(e?.code ?? e?.message) }); }
    note('after-material');
    let gen; try { gen = controller.generateAnalysisMesh(); } catch (e) { steps.push({ thrown: String(e?.code ?? e?.message) }); }
    note('after-generate'); steps.push({ genQual: gen?.evidence?.qualification ?? null });
    let ret; let thrown = null;
    try { ret = controller.store.recoverAnalysisMeshEvidenceV2(original); } catch (e) { thrown = String(e?.code ?? e?.message); }
    note('after-recover');
    return { originalHash: original.meshHash, thrown, retType: ret === null ? 'null' : typeof ret, steps };
  });
  out('CONFLICT_SOURCE', r);
  await destroyStage17(page);
});

test('debug: conflict by mesh profile change', async ({ page }) => {
  await mountStage17(page);
  const r = await page.evaluate(() => {
    const { controller, api } = globalThis.__A17__;
    const original = structuredClone(controller.selectRetainedAnalysisMeshEvidenceV2());
    const res = {};
    try { controller.bindAnalysisMeshProfile(api.meshProfile(12.5)); controller.generateAnalysisMesh(); } catch (e) { res.t1 = String(e?.code ?? e?.message); }
    res.mid = controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash ?? null;
    try { controller.bindAnalysisMeshProfile(api.meshProfile(25)); } catch (e) { res.t2 = String(e?.code ?? e?.message); }
    res.afterRebind = controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash ?? null;
    let ret; try { ret = controller.store.recoverAnalysisMeshEvidenceV2(original); } catch (e) { res.t3 = String(e?.code ?? e?.message); }
    const st = controller.getState();
    Object.assign(res, { originalHash: original.meshHash, retType: ret === null ? 'null' : typeof ret, status: st.status,
      diag: (st.diagnostics ?? []).slice(0, 2).map((d) => d.code), final: controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash ?? null });
    return res;
  });
  out('CONFLICT_PROFILE', r);
  await destroyStage17(page);
});
