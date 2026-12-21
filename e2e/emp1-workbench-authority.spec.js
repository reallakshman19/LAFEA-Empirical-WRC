import { expect, test } from '@playwright/test';

const HOST_URL = '/e2e/fixtures/lafea-guided-workbench.html';
const CONTROLLER_URL = '/src/workspace/lafea-workbench-controller.js';

const destroyWorkbench = async (page) => page.evaluate(() => {
  globalThis.__EMP1_AUTHORITY_BROWSER__?.controller?.destroy?.();
  delete globalThis.__EMP1_AUTHORITY_BROWSER__;
}).catch(() => {});

test.afterEach(async ({ page }) => destroyWorkbench(page));

test('EMP.1 C starts source-incomplete with no result', async ({ page }) => {
  await mountEmp1Workbench(page);
  const workbench = page.locator('[data-role="lafea-workbench"]');
  const cRun = workbench.locator('[data-role="emp1-run-c"]');
  await expect(cRun).toBeDisabled();
  await expect(cRun).toHaveAttribute('data-c-state', 'SOURCE_INCOMPLETE');
  await expect(workbench.locator('[data-role="emp1-c-result-evidence"]')).toHaveCount(0);
  await expect(workbench.locator('[data-role="emp1-c-run-configuration"]'))
    .toHaveAttribute('data-c-state', 'SOURCE_INCOMPLETE');
});

// Rewritten 2026-12-21 (ADV/FEA-29). These two tests were written while the gamma-5 zero-dP route was suspended
// pending requalification, and asserted a prepared-but-blocked C. Upstream then requalified and authorized that
// bounded route (validation/emp1/wrc537-2013/gamma5-zero-dp-route-qualification-v2.json), so the sample now calculates
// C. What must still hold is checked here: the result is current and method-qualified, but it is not code
// compliance and not released.
test('complete EMP.1 qualification sample calculates C under the bounded route, without code compliance or release', async ({ page }) => {
  await mountEmp1Workbench(page);
  const workbench = page.locator('[data-role="lafea-workbench"]');
  const sample = workbench.locator('[data-role="emp1-load-complete-qualification-sample"]');
  await expect(sample).toBeVisible();
  await sample.click();

  const workflow = workbench.locator('[data-role="emp1-workflow"]');
  await workflow.getByRole('button', { name: /^7 Review & export/u }).click();
  const summary = workbench.locator('[data-role="emp1-product-execution-summary"]');
  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute('data-c-state', 'CALCULATED_CURRENT');

  const professional = summary.locator('[data-role="emp1-professional-status"]');
  await expect(professional).toBeVisible();
  await expect(professional.getByRole('row').filter({ hasText: 'CALCULATED' })).toContainText('YES');
  await expect(professional.getByRole('row').filter({ hasText: 'METHOD QUALIFIED' })).toContainText('YES');
  await expect(professional.getByRole('row').filter({ hasText: 'CODE COMPLIANT' })).toContainText('NO');
  await expect(professional.getByRole('row').filter({ hasText: 'RELEASED' })).toContainText('NO');
  await expect(summary).toContainText('It is not approved for final use.');
  await expect(summary).toContainText('EMP1.C.WRC537.CYLINDRICAL.ORIGINAL.GAMMA5.ZERO_DP');
  await expect(summary).toContainText('Interpolation allowedNO');
  await expect(summary).toContainText('Cross-variant fallback allowedNO');

  const evidence = await page.evaluate(() => {
    const execution = globalThis.__EMP1_AUTHORITY_BROWSER__.controller.getEmp1Execution();
    return {
      executed: execution?.authority?.boundedLocalRouteExecuted ?? null,
      stressesPresent: execution?.result?.localCorrelation?.stresses != null,
      codeComplianceProduced: execution?.authority?.codeComplianceProduced ?? null,
      releaseQualified: execution?.authority?.releaseQualified ?? null,
      routeAuthorityHash: execution?.authority?.routeAuthorityHash ?? null,
      routeAuthoritySnapshotHash: execution?.authority?.routeAuthoritySnapshot?.semanticHash ?? null,
    };
  });
  expect(evidence.executed).toBe(true);
  expect(evidence.stressesPresent).toBe(true);
  expect(evidence.codeComplianceProduced).toBe(false);
  expect(evidence.releaseQualified).toBe(false);
  expect(evidence.routeAuthorityHash).toEqual(expect.any(String));
  expect(evidence.routeAuthorityHash).toBe(evidence.routeAuthoritySnapshotHash);
});

test('C setup stays navigable and C can be recalculated under the bounded route', async ({ page }) => {
  await mountEmp1Workbench(page);
  const workbench = page.locator('[data-role="lafea-workbench"]');
  await workbench.locator('[data-role="emp1-load-complete-qualification-sample"]').click();

  const cStep = workbench.locator('[data-role="emp1-backing-step"][data-emp1-step="C"]');
  const cRun = workbench.locator('[data-role="emp1-run-c"]');
  await expect(cStep).toBeEnabled();
  await expect(cRun).toBeEnabled();
  await expect(cRun).toHaveAttribute('data-c-state', 'CALCULATED_CURRENT');
  await cStep.click();
  await expect(workbench.locator('[data-role="emp1-c-run-configuration"]')).toBeVisible();
});

test('synthetic current C presentation uses current authority and an eight-point-only governing result', async ({ page }) => {
  await page.goto(HOST_URL);
  const authoritySnapshot = authoritySnapshotForUi('Q1');
  const localCorrelation = currentCorrelationForUi();
  const execution = executionForUi(authoritySnapshot, localCorrelation);
  const result = await page.evaluate(async (fixture) => {
    const { renderEmp1WorkbenchExecutionSummary } = await import(
      '/src/workspace/emp1-workbench-run-view.js'
    );
    const { renderEmp1CorrelationResultEvidence } = await import(
      '/src/workspace/emp1-engineering-evidence-view.js'
    );
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    const currentness = {
      state: 'CURRENT',
      reasons: [],
      inputCurrent: true,
      cAuthorityCurrent: true,
      cReportable: true,
    };
    const cState = {
      state: 'CALCULATED_CURRENT',
      stageBadge: 'CALCULATED · CURRENT',
      productionUseAuthorized: true,
      currentResultAvailable: true,
      retainedResultAvailable: true,
      reportableResult: fixture.localCorrelation,
      currentExecutionEvidence: fixture.localCorrelation,
      retainedHistoricalEvidence: [],
      blockerCodes: [],
      executionAuthorityHash: fixture.authoritySnapshot.semanticHash,
      currentAuthorityHash: fixture.authoritySnapshot.semanticHash,
      executionAuthoritySnapshot: fixture.authoritySnapshot,
      currentAuthoritySnapshot: fixture.authoritySnapshot,
    };
    const summary = renderEmp1WorkbenchExecutionSummary(
      host, fixture.execution, currentness, cState,
    );
    const currentResult = renderEmp1CorrelationResultEvidence(host, cState.reportableResult);
    host.append(summary);
    if (currentResult) host.append(currentResult);
    return {
      normalResultCards: host.querySelectorAll('[data-role="emp1-c-result-evidence"]').length,
      summaryText: summary.textContent,
      resultText: currentResult?.textContent ?? '',
      professionalText: summary.querySelector('[data-role="emp1-professional-status"]')?.textContent ?? '',
      domainText: summary.querySelector('[data-role="emp1-professional-bounded-domain"]')?.textContent ?? '',
      governingText: currentResult?.querySelector('[data-role="emp1-c-eight-point-governing"]')?.textContent ?? '',
    };
  }, { authoritySnapshot, localCorrelation, execution });
  expect(result.normalResultCards).toBe(1);
  expect(result.summaryText).toContain('C current/reportable resultYES');
  expect(result.summaryText).toContain('AUTH-Q1');
  expect(result.summaryText).toContain('Code compliance producedNO');
  expect(result.summaryText).toContain('Release qualifiedNO');
  expect(result.professionalText).toContain('CALCULATEDYES');
  expect(result.professionalText).toContain('METHOD QUALIFIEDYES');
  expect(result.professionalText).toContain('CODE COMPLIANTNO');
  expect(result.professionalText).toContain('RELEASEDNO');
  expect(result.domainText).toContain('CYLINDRICAL / ROUND');
  expect(result.domainText).toContain('ORIGINAL / 5');
  expect(result.domainText).toContain('0.05 ≤ β ≤ 0.5');
  expect(result.domainText).toContain('Interpolation allowedNO');
  expect(result.domainText).toContain('Cross-variant fallback allowedNO');
  expect(result.resultText).toContain('Eight-location shell stress trace');
  // Shown values are rounded; the exact value is kept in the full-precision table (see emp1-stress-units-presentation).
  expect(result.resultText).toContain('Full-precision retained stress values');
  expect(result.resultText).toContain('72.6728156');
  expect(result.governingText).toContain('Governing among eight evaluated WRC pointsAu · stress intensity 72.67');
  expect(result.governingText).toContain('Continuous/global shell maximumNOT CLAIMED');
  expect(result.governingText).toContain('Nozzle / attachment-wall stressNOT CALCULATED');
  expect(result.governingText).toContain('Code complianceNOT ESTABLISHED BY THIS WRC RESULT');
  expect(result.governingText).toContain('It is not a continuous or global shell maximum');
});

test('stale numerical C is hidden from results but retained in authority evidence', async ({ page }) => {
  await page.goto(HOST_URL);
  const executionAuthoritySnapshot = authoritySnapshotForUi('Q1');
  const currentAuthoritySnapshot = authoritySnapshotForUi('Q2');
  const staleLocalCorrelation = currentCorrelationForUi();
  staleLocalCorrelation.resultHash = 'C-Q1-RESULT';
  const execution = executionForUi(executionAuthoritySnapshot, staleLocalCorrelation);
  execution.decision = 'RETAINED_Q1_ONLY';
  const result = await page.evaluate(async (fixture) => {
    const { renderEmp1WorkbenchExecutionSummary } = await import(
      '/src/workspace/emp1-workbench-run-view.js'
    );
    const { renderEmp1CorrelationResultEvidence } = await import(
      '/src/workspace/emp1-engineering-evidence-view.js'
    );
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    const currentness = {
      state: 'STALE',
      reasons: ['EMP1_WORKBENCH_ROUTE_AUTHORITY_CHANGED'],
      inputCurrent: true,
      cAuthorityCurrent: false,
      cReportable: false,
    };
    const cState = {
      state: 'STALE_AUTHORITY',
      stageBadge: 'STALE · AUTHORITY CHANGED',
      productionUseAuthorized: true,
      currentResultAvailable: false,
      retainedResultAvailable: true,
      reportableResult: null,
      currentExecutionEvidence: fixture.staleLocalCorrelation,
      retainedHistoricalEvidence: [],
      blockerCodes: ['EMP1_WORKBENCH_ROUTE_AUTHORITY_CHANGED'],
      executionAuthorityHash: fixture.executionAuthoritySnapshot.semanticHash,
      currentAuthorityHash: fixture.currentAuthoritySnapshot.semanticHash,
      executionAuthoritySnapshot: fixture.executionAuthoritySnapshot,
      currentAuthoritySnapshot: fixture.currentAuthoritySnapshot,
    };
    const summary = renderEmp1WorkbenchExecutionSummary(
      host, fixture.execution, currentness, cState,
    );
    const normalResult = renderEmp1CorrelationResultEvidence(host, cState.reportableResult);
    host.append(summary);
    if (normalResult) host.append(normalResult);
    return {
      normalResultCards: host.querySelectorAll('[data-role="emp1-c-result-evidence"]').length,
      governingCards: host.querySelectorAll('[data-role="emp1-c-eight-point-governing"]').length,
      authorityDrawer: host.querySelectorAll('[data-role="emp1-c-authority-evidence"]').length,
      reportableFlag: host.querySelector('[data-role="emp1-c-authority-evidence"]')
        ?.dataset.currentResultAvailable ?? null,
      staleWarning: host.querySelector('[data-role="emp1-c-retained-stale-result-warning"]')
        ?.textContent ?? null,
      stalePayload: host.querySelector('[data-role="emp1-c-retained-stale-result-payload"]')
        ?.textContent ?? null,
      summaryText: summary.textContent,
      professionalText: summary.querySelector('[data-role="emp1-professional-status"]')?.textContent ?? '',
    };
  }, { executionAuthoritySnapshot, currentAuthoritySnapshot, staleLocalCorrelation, execution });
  expect(result.normalResultCards).toBe(0);
  expect(result.governingCards).toBe(0);
  expect(result.authorityDrawer).toBe(1);
  expect(result.reportableFlag).toBe('false');
  expect(result.staleWarning).toContain('historical/stale evidence only');
  expect(result.stalePayload).toContain('C-Q1-RESULT');
  expect(result.stalePayload).toContain('72.67281563686576');
  expect(result.summaryText).toContain('AUTH-Q1');
  expect(result.summaryText).toContain('AUTH-Q2');
  expect(result.summaryText).toContain('C current/reportable resultNO');
  expect(result.professionalText).toContain('CALCULATEDNO');
  expect(result.professionalText).toContain('METHOD QUALIFIEDYES');
  expect(result.professionalText).toContain('CODE COMPLIANTNO');
  expect(result.professionalText).toContain('RELEASEDNO');
});

async function mountEmp1Workbench(page) {
  await page.goto(HOST_URL);
  return page.evaluate(async ({ controllerUrl }) => {
    const { LafeaWorkbenchController } = await import(controllerUrl);
    const root = document.querySelector('#lafea-guided-browser-host');
    const controller = new LafeaWorkbenchController(root, { analyticalOnly: true });
    controller.init();
    globalThis.__EMP1_AUTHORITY_BROWSER__ = { controller };
    const state = controller.getState();
    return { stageId: state.activeStageId, status: state.status };
  }, { controllerUrl: CONTROLLER_URL });
}

function authoritySnapshotForUi(qualificationId) {
  return {
    schema: 'emp1-workbench-route-authority-snapshot/v1',
    routeId: 'EMP1.C.WRC537.CYLINDRICAL.ORIGINAL.GAMMA5.ZERO_DP',
    productionUseAuthorized: true,
    routeModuleAuthorized: true,
    registry: {
      registered: true,
      engineeringUseAuthorized: true,
      suspensionReasons: [],
      method: {
        identity: 'WRC537_2013_CYLINDRICAL_ORIGINAL_GAMMA5_TABLE5_ZERO_DP',
        edition: '2013',
        qualificationRecordSha256: `QUAL-${qualificationId}`,
        sourceDocumentSha256: `SOURCE-${qualificationId}`,
        datasetHash: `DATASET-${qualificationId}`,
      },
      scope: {
        shellFamily: 'CYLINDRICAL',
        attachmentShape: 'ROUND',
        variant: 'ORIGINAL',
        gamma: 5,
        betaMinimum: 0.05,
        betaMaximum: 0.5,
        differentialPressure: 0,
        Kn: 1,
        Kb: 1,
        interpolationAllowed: false,
        crossVariantFallbackAllowed: false,
        stressOutputDomain: 'HOST_CYLINDRICAL_SHELL_AT_ATTACHMENT_SHELL_JUNCTURE',
        attachmentStressCalculated: false,
        nozzleStressCalculated: false,
        evaluatedStressLocations: 'WRC_TABLE5_EIGHT_SHELL_JUNCTURE_POINTS',
        eightPointEnvelopeBasis: 'MAXIMUM_OVER_EVALUATED_TABLE5_EIGHT_POINTS_ONLY',
        absoluteShellMaximumAssured: false,
        continuousJunctureSearchPerformed: false,
      },
      limitations: [
        'WRC_TABLE5_EIGHT_POINTS_NOT_GLOBAL_ABSOLUTE_MAXIMUM',
        'UNITY_STRESS_CONCENTRATION_MULTIPLIERS_ONLY',
      ],
      remainingBlocked: [
        'NONZERO_DIFFERENTIAL_PRESSURE',
        'GAMMA_OTHER_THAN_5',
      ],
    },
    semanticHash: `AUTH-${qualificationId}`,
  };
}

function currentCorrelationForUi() {
  return {
    schema: 'emp1-local-correlation-result/v1',
    resultHash: 'C-Q1-RESULT',
    productionRouteAuthority: true,
    stresses: {
      circumferential: [41, 39, 37, 35, 33, 31, 29, 27],
      longitudinal: [21, 20, 19, 18, 17, 16, 15, 14],
      shear: [3, 3, 3, 3, 3, 3, 3, 3],
      stressIntensity: [
        72.67281563686576, 61.1, 52.2, 43.3, 34.4, 25.5, 16.6, 7.7,
      ],
    },
  };
}

function executionForUi(authoritySnapshot, localCorrelation) {
  return {
    status: 'CALCULATED',
    decision: 'BOUNDED_CALCULATION_ONLY',
    sourceHash: 'SOURCE-HASH-Q1',
    invocations: { loadTransfer: 0, sectionScreening: 0, localPreparation: 0, localCorrelation: 1 },
    authority: {
      boundedLocalRoutePrepared: true,
      boundedLocalRouteExecuted: true,
      routeAuthorityHash: authoritySnapshot.semanticHash,
      routeAuthoritySnapshot: authoritySnapshot,
      globalEmp1CRouteAuthority: false,
      codeComplianceProduced: false,
      releaseQualified: false,
    },
    result: {
      loadTransfer: { resultHash: 'A-RESULT' },
      sectionScreening: { resultHash: 'B-RESULT' },
      localCorrelation,
    },
  };
}