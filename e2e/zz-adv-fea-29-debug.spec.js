// TEMPORARY (ADV/FEA-29): prints the runtime facts behind the failing unlisted tests. Removed before ready.
import { test } from '@playwright/test';
import { destroyStage17, mountStage17 } from './helpers/lafea-stage17-playwright.js';

const out = (label, value) => console.log(`DEBUG_${label} ${JSON.stringify(value)}`);
const STUDY = {
  schema: 'lafea-continuum-convergence-study-request/v1', studyId: 'a17-debug',
  probe: { schema: 'lafea-continuum-physical-probe/v1', probeId: 'a17-debug/probe', physicalCoordinate: { x: 30.3, y: 20.7 },
    coordinateFrame: 'GLOBAL_XY', loadCaseId: 'L1', quantityId: 'DISPLACEMENT_Y', representation: 'PHYSICAL_POINT_DIRECT',
    recoveryMethod: 'ELEMENT_SHAPE_INTERPOLATION', units: 'mm', singularityClassification: 'NOT_APPLICABLE' },
  levels: [{ levelId: 'COARSE', h: 25 }, { levelId: 'MEDIUM', h: 12.5 }, { levelId: 'FINE', h: 6.25 }],
};

test('debug: A17 overlay after a passing convergence study', async ({ page }) => {
  await mountStage17(page, { buildSha: 'd'.repeat(40), targetElementLength: 25 });
  await page.evaluate((study) => { const { controller, api } = globalThis.__A17__; api.authorizeAndRun(controller); controller.runContinuumConvergenceStudy(study); }, STUDY);
  await page.waitForTimeout(1500);
  const snap = async () => page.evaluate(() => {
    const s = globalThis.__A17__.controller.getState().stages['LAFEA.3'];
    return { resultReady: s.lifecycleReadiness.resultReady, exec: s.execution?.status, glyphs: (s.execution?.bcLoadGlyphProjection?.glyphs ?? []).length,
      modes: [...document.querySelectorAll('[data-live-viewport-mode]')].map((n) => n.dataset.liveViewportMode),
      overlay: document.querySelectorAll('[data-role="lafea-bc-load-glyph-overlay"]').length,
      overlayVisible: [...document.querySelectorAll('[data-role="lafea-bc-load-glyph-overlay"]')].map((n) => n.getBoundingClientRect().width > 0),
      resultsButtons: [...document.querySelectorAll('#a17-root button')].filter((b) => /Result/u.test(b.textContent)).map((b) => `${b.dataset.role ?? ''}|${b.textContent.trim().slice(0, 30)}|${b.disabled}`) };
  });
  out('A17_OVERLAY_AFTER_STUDY', await snap());
  const res = page.locator('#a17-root button', { hasText: /^Results/u }).first();
  if (await res.count()) { await res.click(); await page.waitForTimeout(800); out('A17_OVERLAY_AFTER_RESULTS_CLICK', await snap()); }
  await destroyStage17(page);
});

test('debug: A17 temperature fixture preflight by API', async ({ page }) => {
  await mountStage17(page, { includeTemperature: true });
  const r = await page.evaluate(() => {
    const { controller } = globalThis.__A17__;
    const stage = controller.getState().stages['LAFEA.3'];
    const before = { dfp: stage.domainFirstProfileActive, prep: stage.preparationProjection?.state ?? null, preflight: stage.retainedContinuumPreflightEvidence ?? null };
    let ret; let thrown = null;
    try { ret = controller.attemptContinuumPreflight(); } catch (e) { thrown = String(e?.code ?? e?.message ?? e); }
    const st = controller.getState(); const s2 = st.stages['LAFEA.3'];
    return { before, thrown, retType: ret === null ? 'null' : typeof ret, retState: ret?.projection?.state ?? ret?.state ?? null,
      retKeys: ret && typeof ret === 'object' ? Object.keys(ret).slice(0, 12) : null,
      status: st.status, diag: (st.diagnostics ?? []).slice(0, 3).map((d) => d.code),
      prepAfter: s2.preparationProjection?.state ?? null, preflightAfter: s2.retainedContinuumPreflightEvidence ? 'SET' : null };
  });
  out('A17_TEMP_API', r);
  await destroyStage17(page);
});

test('debug: EMP.1 C backing step clickability', async ({ page }) => {
  await page.goto('/e2e/fixtures/lafea-guided-workbench.html');
  await page.evaluate(async () => {
    const { LafeaWorkbenchController } = await import('/src/workspace/lafea-workbench-controller.js');
    const controller = new LafeaWorkbenchController(document.querySelector('#lafea-guided-browser-host'), { analyticalOnly: true });
    controller.init(); globalThis.__D__ = controller;
  });
  const wb = page.locator('[data-role="lafea-workbench"]');
  await wb.locator('[data-role="emp1-load-complete-qualification-sample"]').click();
  await page.waitForTimeout(500);
  out('EMP1_C_STEP', await page.evaluate(() => [...document.querySelectorAll('[data-role="emp1-backing-step"]')].map((b) => {
    const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
    return `${b.dataset.emp1Step}|${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.x)},${Math.round(r.y)}|display=${cs.display}|vis=${cs.visibility}|parentOpen=${b.closest('details')?.open ?? 'n/a'}`;
  })));
  out('EMP1_C_CONFIG_COUNT', await page.evaluate(() => document.querySelectorAll('[data-role="emp1-c-run-configuration"]').length));
});
