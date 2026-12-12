# MP4: WRC recalculation and revision provenance

Baseline: local MP2, 7aacf3e. The WRC solver, formulas, and handoff input schema are unchanged.

- View Result names each out-of-date case and both revisions, without showing old stresses. Recalculate in WRC uses the same revision-bound handoff as Model. The user sends results back explicitly from the calculator.
- Current CSVs mark ready-but-stale cases as stale, with empty result fields. Cases no longer ready still report the existing unavailable reason.
- Opening, starting, or replacing a model clears the old model's result history, even for a reused case ID. Undo creates a new revision and requires a fresh return. View-only actions do not invalidate a result.
- Stale notices are in-session. This does not add stale-result recovery after reload; the existing current-result recovery behavior is unchanged.
- Verification uses the compiled preview, installed Windows Chrome and D: evidence directories. Tests cover an edited nozzle, a late calculator return, overlay and CSV invalidation, recalculation after Undo, model replacement, and fresh modeller/direct-WRC numeric comparisons. Numerical parity is not independent physical validation.

Windows Chrome: 25 tests passed in the main run; the 10-inch trunnion FE replay passed separately with the frozen baseline and screenshot output directory supplied. This covers 26 distinct tests. The nine fresh benchmark models (including the three-attachment vessel) matched 96 WRC stress points within 1.43e-13 MPa. Production build and the Node production checks passed. GitHub CI not run on this local branch.
