# 3D modeller to WRC screening: before/after baseline

Baseline: `ed51fedaf6bc05db1d66601ce8ae507318e31649` on `work/m01-m05-local-stress`. Candidate: `fix/modeller-wrc-screening-inputs`. This change reuses the stock WRC calculator and existing case transfer. It does not change coefficient tables, interpolation, FE solvers, mesh acceptance, or code-check equations.

## Reproduction

1. Open `/modeller.html` with no model or recovery state. Open **New model from engineering template**, select **nozzle on pipe**, and enter the dimensions and signed local loads from `e2e/lafea-modeller-wrc-authoring.spec.js`.
2. For the screening run, enter `S = 40 MPa`, `SPS = 120 MPa`, and choose `Q`. These are acceptance fixture inputs only, not recommended material allowables. Create the exact geometry; verify the geometry build reports ready. The case does not load an example or import geometry.
3. Open the current result using **Open in WRC calculator**. Do not enter anything on the calculator page. Verify all eight points, the six signed WRC loads, dimensions, source revision, assumptions and the allowable screen. Edit bending classification in the modeller, verify it switches the pass/fail outcome, then undo and reopen a saved model.
4. A second run with S and SPS blank calculates stresses only. Invalid or incomplete allowable settings do not produce a screening result. If S is explicitly entered and SPS left blank, the UI discloses the pre-existing calculator rule.

## Independent agreement and witnessed gap

- Before integration: direct WRC checks pass. The no-allowables UI case can transfer. The fresh-screening acceptance case fails because the modeller has no allowable inputs and case export forces blank allowables. Core Windows Chrome suites: 27 passed, 1 failed; the existing 12-point drawing probe fails because the second point is clipped by the scroll pane and the results panel receives the click.
- After integration: actual governing value 72.67281563686575 MPa (Au). All 8 points agree with the repository's independent hand-calculation oracle; maximum absolute numeric difference 1.4210854715202004e-14 MPa. Same-browser governing transfer difference: 0 MPa. The dedicated Windows Chrome path also verifies PASS in the calculator and the change to FAIL and back in the modeller.
- The unrolled drawing now stays within a workable viewport size; the original 12-point probe test passes without a change to the assertions. This change does not alter coordinate transforms or stress estimates.

## Scope

This pass qualifies the tested radial nozzle on a straight cylindrical host only. It does not validate other shape families, coupled native FE pressure coverage, or full code compliance. The direct WRC diagnostic compares methods only where its original oracle supports comparison; the CAESAR II interpolated reference still has its existing 2.0% worst-point difference.

Use `npm run check:wrc` and `npx playwright test e2e/lafea-modeller-wrc-authoring.spec.js`. Set `PLAYWRIGHT_BROWSER_CHANNEL=chrome` for installed desktop Chrome. Local evidence includes separate before/after WRC, browser, and build logs.

Final Windows Chrome candidate: 31/31 core and authoring checks, 11/11 drawing and layout checks. Focused ESLint and production build passed. Direct WRC before/after text logs have identical SHA-256: F5A64F7C705892E279608F27BC620AC2A464FCB2FB6D9F5AE73BD28E64ADEB81.
