// TEMPORARY (ADV/FEA-29): prints the runtime facts behind the failing unlisted tests. Removed before ready.
import { test } from '@playwright/test';
import { destroyStage17, mountStage17 } from './helpers/lafea-stage17-playwright.js';

const out = (label, value) => console.log(`DEBUG_${label} ${JSON.stringify(value)}`);

for (const [qid, x, y] of [['DISPLACEMENT_X', 30.3, 20.7], ['DISPLACEMENT_Y', 30.3, 20.7]]) {
  test(`debug: A17 convergence study ${qid}`, async ({ page }) => {
    await mountStage17(page, { buildSha: 'd'.repeat(40), targetElementLength: 25 });
    const r = await page.evaluate(({ qid: q, x: px, y: py }) => {
      const { controller, api } = globalThis.__A17__;
      api.authorizeAndRun(controller);
      let study = null; let thrown = null;
      try {
        study = controller.runContinuumConvergenceStudy({
          schema: 'lafea-continuum-convergence-study-request/v1', studyId: 'a17-debug',
          probe: { schema: 'lafea-continuum-physical-probe/v1', probeId: 'a17-debug/probe', physicalCoordinate: { x: px, y: py },
            coordinateFrame: 'GLOBAL_XY', loadCaseId: 'L1', quantityId: q, representation: 'PHYSICAL_POINT_DIRECT',
            recoveryMethod: 'ELEMENT_SHAPE_INTERPOLATION', units: 'mm', singularityClassification: 'NOT_APPLICABLE' },
          levels: [{ levelId: 'COARSE', h: 25 }, { levelId: 'MEDIUM', h: 12.5 }, { levelId: 'FINE', h: 6.25 }],
        });
      } catch (e) { thrown = String(e?.code ?? e?.message ?? e); }
      const s = controller.getState().stages['LAFEA.3'];
      return { thrown, status: study?.status ?? null, classification: study?.projection?.classification ?? null,
        levels: study?.study?.levels?.map((l) => [l.h, l.authoritativeValue]) ?? null,
        diag: (controller.getState().diagnostics ?? []).slice(0, 2).map((d) => d.code),
        resultReady: s.lifecycleReadiness.resultReady, blocking: s.lifecycleReadiness.blockingReasons,
        modes: [...document.querySelectorAll('[data-live-viewport-mode]')].map((n) => n.dataset.liveViewportMode),
        overlay: document.querySelectorAll('[data-role="lafea-bc-load-glyph-overlay"]').length };
    }, { qid, x, y });
    out(`A17_STUDY_${qid}`, r);
    await destroyStage17(page);
  });
}

test('debug: A17 temperature fixture, after Check solve readiness', async ({ page }) => {
  await mountStage17(page, { includeTemperature: true });
  const root = page.locator('#a17-root');
  const prep = await page.evaluate(() => globalThis.__A17__.controller.getState().stages['LAFEA.3'].preparationProjection?.state ?? null);
  await root.locator('[data-role="lafea-discretization-advance"]').click();
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const st = globalThis.__A17__.controller.getState();
    const buttons = [...document.querySelectorAll('#a17-root button')].filter((b) => b.offsetParent !== null)
      .map((b) => `${(b.dataset.role ?? '')}|${b.textContent.trim().slice(0, 40)}|${b.disabled}`);
    return { status: st.status, diag: (st.diagnostics ?? []).slice(0, 2).map((d) => d.code),
      primary: document.querySelector('[data-role="lafea-solve-readiness-primary"]')?.textContent ?? null, buttons };
  });
  out('A17_TEMP_PREP', prep);
  out('A17_TEMP_AFTER_ADVANCE', r);
  const run = root.locator('[data-role="lafea-overview-run"]');
  if (await run.count() && await run.isEnabled()) {
    await run.click();
    await page.waitForTimeout(500);
    out('A17_TEMP_AFTER_RUN', await page.evaluate(() => { const st = globalThis.__A17__.controller.getState();
      return { status: st.status, diag: (st.diagnostics ?? []).slice(0, 2).map((d) => d.code),
        primary: document.querySelector('[data-role="lafea-solve-readiness-primary"]')?.textContent ?? null,
        exec: st.stages['LAFEA.3'].execution?.status ?? null }; }));
  } else out('A17_TEMP_RUN', 'absent-or-disabled');
  await destroyStage17(page);
});
