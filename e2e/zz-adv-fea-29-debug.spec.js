// TEMPORARY (ADV/FEA-29): prints the runtime facts behind the 8 failing tests of the unlisted specs. Removed before ready.
import { test } from '@playwright/test';
import { destroyStage17, mountStage17 } from './helpers/lafea-stage17-playwright.js';

const out = (label, value) => console.log(`DEBUG_${label} ${JSON.stringify(value)}`);

test('debug: A17 run readiness, viewport mode and glyph overlay', async ({ page }) => {
  await mountStage17(page, { buildSha: 'd'.repeat(40), targetElementLength: 25 });
  const r = await page.evaluate(() => {
    const { controller, api } = globalThis.__A17__;
    api.authorizeAndRun(controller);
    const s = controller.getState().stages['LAFEA.3'];
    const after1 = { exec: s.execution?.status, readiness: s.lifecycleReadiness,
      modes: [...document.querySelectorAll('[data-live-viewport-mode]')].map((n) => n.dataset.liveViewportMode),
      overlay: document.querySelectorAll('[data-role="lafea-bc-load-glyph-overlay"]').length,
      glyphs: (s.execution?.bcLoadGlyphProjection?.glyphs ?? []).length,
      apiKeys: Object.keys(api), controllerKeys: Object.getOwnPropertyNames(Object.getPrototypeOf(controller)).filter((k) => /onvergence|tudy|erif/u.test(k)) };
    return after1;
  });
  out('A17_AFTER_RUN', r);
  await destroyStage17(page);
});

test('debug: A17 conflicting replay', async ({ page }) => {
  await mountStage17(page);
  const r = await page.evaluate(() => {
    const { controller } = globalThis.__A17__;
    const original = structuredClone(controller.selectRetainedAnalysisMeshEvidenceV2());
    const firstId = original.mesh.elements[0].elementId;
    controller.refineAnalysisMesh({ commandId: 'A17-CONFLICT-REFINE', targetType: 'ELEMENT', targetIds: [firstId],
      targetElementLength: 12.5, lengthUnit: 'mm', reason: 'A17 conflict fixture' });
    const refinedHash = controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash ?? null;
    let returned; let thrown = null;
    try { returned = controller.store.recoverAnalysisMeshEvidenceV2(original); } catch (e) { thrown = String(e?.code ?? e?.message ?? e); }
    const state = controller.getState();
    return { originalHash: original.meshHash, refinedHash, thrown, returnedType: returned === null ? 'null' : typeof returned,
      returnedMeshHash: returned?.meshHash ?? null, returnedKeys: returned && typeof returned === 'object' ? Object.keys(returned).slice(0, 20) : null,
      status: state.status, diagnostics: (state.diagnostics ?? []).slice(0, 3),
      retainedHash: controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash ?? null };
  });
  out('A17_CONFLICT', r);
  await destroyStage17(page);
});

test('debug: EMP.1 workbench after loading the qualification sample', async ({ page }) => {
  await page.goto('/e2e/fixtures/lafea-guided-workbench.html');
  await page.evaluate(async () => {
    const { LafeaWorkbenchController } = await import('/src/workspace/lafea-workbench-controller.js');
    const controller = new LafeaWorkbenchController(document.querySelector('#lafea-guided-browser-host'), { analyticalOnly: true });
    controller.init(); globalThis.__D__ = controller;
  });
  await page.locator('[data-role="emp1-load-complete-qualification-sample"]').click();
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({
    workflowButtons: [...document.querySelectorAll('[data-role="emp1-workflow"] button')].map((b) => `${b.textContent.trim().slice(0, 60)}|disabled=${b.disabled}|step=${b.dataset.emp1Step ?? ''}|role=${b.dataset.role ?? ''}`),
    stepEls: [...document.querySelectorAll('[data-emp1-step]')].map((n) => `${n.tagName}|role=${n.dataset.role ?? ''}|step=${n.dataset.emp1Step}|disabled=${n.disabled ?? ''}`),
    runC: [...document.querySelectorAll('[data-role="emp1-run-c"]')].map((n) => `${n.textContent.trim().slice(0, 60)}|disabled=${n.disabled}|c=${n.dataset.cState}`),
    summary: document.querySelectorAll('[data-role="emp1-product-execution-summary"]').length,
    primary: document.querySelector('[data-emp1-primary-action="true"]')?.textContent ?? null,
  }));
  out('EMP1_AFTER_SAMPLE', r);
});

test('debug: lafea.html stages', async ({ page }) => {
  await page.goto('/lafea.html');
  await page.waitForSelector('[data-role="lafea-workbench"]');
  const r = await page.evaluate(() => [...document.querySelectorAll('.lafea-workbench__stages [data-stage-id]')].map((n) => `${n.dataset.stageId}|${n.textContent.trim().slice(0, 60)}`));
  out('LAFEA_STAGES', r);
});

test('debug: A17 refine result', async ({ page }) => {
  await mountStage17(page);
  const r = await page.evaluate(() => {
    const { controller } = globalThis.__A17__;
    const before = controller.selectRetainedAnalysisMeshEvidenceV2();
    const firstId = before.mesh.elements[0].elementId;
    let ret; let thrown = null;
    try { ret = controller.refineAnalysisMesh({ commandId: 'D-REFINE', targetType: 'ELEMENT', targetIds: [firstId],
      targetElementLength: 12.5, lengthUnit: 'mm', reason: 'debug' }); } catch (e) { thrown = String(e?.code ?? e?.message ?? e); }
    const st = controller.getState();
    let globalRet = null; let globalThrown = null;
    return { elementCount: before.mesh.elements.length, firstId, thrown, retType: ret === null ? 'null' : typeof ret,
      retKeys: ret && typeof ret === 'object' ? Object.keys(ret) : null, changed: ret?.changed ?? null,
      status: st.status, diagnostics: (st.diagnostics ?? []).slice(0, 3).map((d) => d.code ?? d),
      after: controller.selectRetainedAnalysisMeshEvidenceV2()?.meshHash === before.meshHash ? 'SAME' : 'CHANGED',
      hasStudy: typeof controller.runContinuumConvergenceStudy };
  });
  out('A17_REFINE', r);
  await destroyStage17(page);
});

test('debug: EMP.1 review step and C step texts', async ({ page }) => {
  await page.goto('/e2e/fixtures/lafea-guided-workbench.html');
  await page.evaluate(async () => {
    const { LafeaWorkbenchController } = await import('/src/workspace/lafea-workbench-controller.js');
    const controller = new LafeaWorkbenchController(document.querySelector('#lafea-guided-browser-host'), { analyticalOnly: true });
    controller.init(); globalThis.__D__ = controller;
  });
  const wb = page.locator('[data-role="lafea-workbench"]');
  await wb.locator('[data-role="emp1-load-complete-qualification-sample"]').click();
  await wb.locator('[data-role="emp1-workflow"]').getByRole('button', { name: /^7 Review & export/u }).click();
  await page.waitForTimeout(800);
  const t = async (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((n) => n.textContent.replace(/\s+/gu, ' ').trim().slice(0, 1500)), sel);
  out('EMP1_REVIEW_SUMMARY', await t('[data-role="emp1-product-execution-summary"]'));
  await wb.locator('[data-role="emp1-backing-step"][data-emp1-step="C"]').click();
  await page.waitForTimeout(800);
  out('EMP1_C_CONFIG', await t('[data-role="emp1-c-run-configuration"]'));
  out('EMP1_C_PROD', await t('[data-role="emp1-c-production-authority"]'));
  out('EMP1_C_RUN', await page.evaluate(() => [...document.querySelectorAll('[data-role="emp1-run-c"]')].map((n) => `${n.textContent}|${n.disabled}|${n.dataset.cState}`)));
  await wb.locator('[data-role="emp1-backing-step"][data-emp1-step="B"]').click();
  await page.waitForTimeout(500);
  out('EMP1_B', await page.evaluate(() => ({ backing: document.querySelector('[data-role="lafea-analytical-calc"]')?.dataset.backingStageId,
    h1: document.querySelector('[data-role="lafea-workbench"] h1')?.textContent, scope: document.querySelector('[data-role="lafea-analytical-scope-boundary"]')?.textContent })));
});
