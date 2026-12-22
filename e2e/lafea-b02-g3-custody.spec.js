import { expect, test } from '@playwright/test';
import { destroyStage17, mountStage17 } from './helpers/lafea-stage17-playwright.js';

test.afterEach(async ({ page }) => destroyStage17(page));

test('B02 G3: real run transaction and canonical BC/load glyph custody', async ({ page }) => {
  await mountStage17(page, { buildSha: 'd'.repeat(40), targetElementLength: 25 });
  const result = await page.evaluate(() => {
    const { controller, api } = globalThis.__A17__;
    const observed = [];
    const unsubscribe = controller.store.subscribe((state) => {
      observed.push(state.stages['LAFEA.3'].execution?.status ?? 'NONE');
    });
    api.authorizeAndRun(controller);
    unsubscribe();
    const stage = controller.getState().stages['LAFEA.3'];
    return {
      observed,
      executionHash: stage.execution.compiledExecutionHash,
      canonicalExecutionInputHash: stage.execution.canonicalExecutionInputHash,
      transactionStatus: stage.execution.runTransactionReceipt?.status ?? null,
      transactionExecutionHash: stage.execution.runTransactionReceipt?.executionHash ?? null,
      solverStorage: stage.execution.runtimeSolverDiagnostics?.storageRoute ?? null,
      solverMethods: stage.execution.runtimeSolverDiagnostics?.methods ?? [],
      progressPolicy: stage.execution.runtimeSolverDiagnostics?.progressPolicy ?? null,
      glyphProjectionHash: stage.execution.bcLoadGlyphProjection?.canonicalExecutionInputHash ?? null,
      glyphIds: (stage.execution.bcLoadGlyphProjection?.glyphs ?? []).map((row) => row.glyphId).sort(),
      glyphAuthority: (stage.execution.bcLoadGlyphProjection?.glyphs ?? []).every(
        (row) => row.authority === 'CANONICAL_EXECUTION_INPUT',
      ),
    };
  });

  expect(result.observed).toContain('RUNNING');
  expect(result.observed.at(-1)).toBe('QUALIFIED');
  expect(result.transactionStatus).toBe('COMPLETED');
  expect(result.transactionExecutionHash).toBe(result.executionHash);
  expect(result.canonicalExecutionInputHash).toMatch(/^sha256:/);
  expect(result.glyphProjectionHash).toBe(result.canonicalExecutionInputHash);
  expect(result.glyphIds.length).toBeGreaterThan(0);
  expect(result.glyphAuthority).toBe(true);
  expect(['DENSE', 'CSR_FULL_SYMMETRIC']).toContain(result.solverStorage);
  expect(result.solverMethods.length).toBeGreaterThan(0);
  expect(result.progressPolicy).toBe('REAL_MILESTONES_ONLY_NO_PERCENTAGE');
});

// FIXME (app gap, ADV/FEA-35, 2026-12-22): the overlay is drawn only when the viewport is in QUALIFIED_RESULT mode,
// and that mode needs a display render packet bound with controller.setDisplayRenderPacket(). Nothing in the app
// produces one (result-render-request.js says it does not create a packet), so after a solve and a passing
// convergence study the viewport stays in SOURCE_AUTHORING and the overlay is never drawn. The test is right about
// what should be shown; it stays skipped until the app builds a render packet from a qualified current result.
test.fixme('B02 G3: the BC/load glyph overlay is drawn over a published result', async ({ page }) => {
  await mountStage17(page, { buildSha: 'd'.repeat(40), targetElementLength: 25 });
  const result = await page.evaluate(() => {
    const { controller, api } = globalThis.__A17__;
    api.authorizeAndRun(controller);
    controller.runContinuumConvergenceStudy(api.convergenceStudyRequest());
    const stage = controller.getState().stages['LAFEA.3'];
    return {
      executionHash: stage.execution.compiledExecutionHash,
      canonicalExecutionInputHash: stage.execution.canonicalExecutionInputHash,
      glyphIds: (stage.execution.bcLoadGlyphProjection?.glyphs ?? []).map((row) => row.glyphId).sort(),
    };
  });
  const overlay = page.locator('[data-role="lafea-bc-load-glyph-overlay"]');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveAttribute('data-execution-hash', result.executionHash);
  await expect(overlay).toHaveAttribute('data-canonical-input-hash', result.canonicalExecutionInputHash);
  const visibleGlyphIds = await overlay.locator('[data-glyph-id]').evaluateAll(
    (nodes) => nodes.map((node) => node.dataset.glyphId).sort(),
  );
  expect(visibleGlyphIds).toEqual(result.glyphIds);
  await expect(overlay.locator('[data-authority="CANONICAL_EXECUTION_INPUT"]')).toHaveCount(result.glyphIds.length);
});
