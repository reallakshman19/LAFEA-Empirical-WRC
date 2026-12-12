# Alpha A4: Reopen a model with WRC results

Base: A3, `d8be993`. This change does not alter the WRC calculation, make FEM part of the WRC method, or qualify the model for a design decision.

## User path

1. Open or build a model, send a case to WRC 537, and use **Send result to model** in the calculator.
2. Click **Save project**. Keep the downloaded JSON. It holds editable geometry and engineering inputs, kernel settings, the selected WRC case, and checked WRC point results with the revision they were calculated for.
3. In any new browser session, use **Open model** with that project JSON. The modeller rebuilds geometry, checks the case basis and rechecks the recorded numbers using the existing WRC engine. Verified cases open in **View Result**, with the 3D markers, point table, CSV and printable report available.
4. **Save model** still writes the original `local-stress/1` editable model only. Existing model and engineering JSON files still open without importing results.

Changed inputs, missing geometry or mismatched result values never provide current stresses. A case already stale at save time stays stale after reopening, with its old calculation revision but no numerical results in the stale record. An invalid result need not invalidate the model or unrelated cases. A case title can change without invalidating its engineering result.

## Boundaries

The versioned project records the same exact case basis used by live invalidation: linked geometry, signed loads, method and thrust settings, plus kernel settings. It does not treat revisions or IDs alone as proof. Results are reconstructed from the calculator on reopen after matching the saved output; the file is not a signed authority. The original model remains the geometry authority. The standalone file does not archive FE mesh output, FE contours, external results, camera, or undo history. Existing in-tab recovery can still retain a matching FE contour. An older browser recovery cache that did not record its settings and case basis is not treated as current.

## Evidence

- Windows Chrome, compiled Vite build, on D:. Fresh browser contexts restored 32/32 reinforced-nozzle points (two load cases) and 8/8 trunnion points. The unchanged nozzle case was 108.779556868 MPa at Cu on the pad edge, and the trunnion 89.142515683 MPa at Du. No numerical or CSV change through reopen. Legacy feature JSON still round-trips without results.
- Browser falsifiers changed a real load, modified a stored point, and reopened an explicitly stale case. A wrong result did not erase the other current case. Node checks also change geometry, kernel settings, revision, pointers, point counts and report locations.
- Compiled Windows Chrome regression: 28/28 passed, including project reopen/report/CSV, five frozen WRC baselines, FE tab recovery, existing model editing, and native Mesh export. The separate WRC and focused Node checks passed. GitHub CI was not run for this local checkpoint.
- **A4 does not persist an external mesh or its results.** Continue to use the existing Mesh handoff tools for those artifacts.
