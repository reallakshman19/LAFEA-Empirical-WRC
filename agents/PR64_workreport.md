# M01–M03 — PR64 work report
## 0. PR Mission Control
| Field | State |
|---|---|
| Mission | Linked assembly edit, chained nozzle openings, coordinated 2D/3D |
| Source | Owner approval following PR63 engineering review |
| PR | 64 (draft, stacked on PR63, no merge) |
| Branch | work/m01-m03-parametric-modeller |
| Base | df1bd90abe09d80dc899b436c718824f0969ecb9 |
| Prior implementation HEAD | 477f1bc110ad54e1f4695ab1a72ba76e55ca3adf |
| Stage | 2 — draft implementation |
| Engineering status | M04–M06 initial implementation; prior 415 Node PASS, 132/135 Chromium; new native/UI/falsifiers pending |
| Exact next action | Inspect CI, run native OCCT five-nozzle benchmark and browser drawing journeys; correct any failures |
Handover in 60 seconds: common feature writer, explicit recipe links and chained cuts are implemented. Drawing reuses existing WRC scene and sketch editor. Highest remaining risk: legacy ambiguous links and exact OCCT cut behavior at the native wall seam. No claim of geometry or browser acceptance.
## 1. Mission and engineering intent
One authoritative feature document. Preserve native OCCT and WRC numerics. No independent drawing store. Existing WRC code untouched. Non-goal: new WRC solver or general CAD.
## 2. Mission status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| M01 linked dimensions | P0 | IMPLEMENTED | 2 | prior baseline check passed; R2 ownership/copy pending |
| M02 chained host | P0 | IMPLEMENTED | 2 | prior 3/3 native volume matrices passed; R2 seam and bore inspection pending |
| M03 integrated drawing | P0 | IMPLEMENTED | 2 | prior 3/3 browser configurations passed; R2 draft/copy/layout tests pending |
## 3. Engineering item register
ISS-001 stable recipe links; legacy fallback uses existing weld/inspection and names. ISS-002 atomic updates. ISS-003 middle-cut deletion and shared operands. ISS-004 chained physical host. RISK-001 exact kernel seam. RISK-002 mixed host ownership. RISK-003 CI and browser unavailable locally. DEC-001 stack on exact PR63 rather than modifying its branch. DEC-002 use existing sketch controls. 
## Concept note
Feature graph owns geometry; the drawing projects it. A single analytical host and one cumulative physical cut chain; editing or deleting one nozzle must not affect surviving geometry. Reuse WRC and OCCT, keep existing data and warnings. Do not merge without Owner approval.
## Next three tasks
1. Real kernel: 1–5 nozzles, 4 azimuths, 3 diameter ranges; native BRep and independent volume comparison.
2. Live UI: 15 browser journeys, 2 projections, 3 screen configurations; direct editing, undo and synchronized selection.
3. Ownership: 24 edit scenarios, mixed legacy/new links, copy, deletion, shared operands, three critical and two general falsifiers per task.

Stage 2 targeted evidence authored: 3 browser viewport tests with five user journeys each, plus three independent native-volume matrices of five cumulative bores and middle deletion. CI execution remains pending; no passing claims.

## R2 continuation
M01-R2 explicit ownership correction, conflict isolation, reverse bore dimensions, geometry-only copy (no silent load duplication). M02-R2 physical host seam placement and cumulative bore inspection using own-cut incremental volume and final-host residual. M03-R2 optional untrimmed green analytic draft in real 3D viewport, workspace layout and height controls. Five additional mutations authored, not yet executed. Legacy independent branches are not silently unified. Prior lint, isolation, build, bundle and single-view build passed; Node/browser pending. No merge.

## R2 CI reconciliation and regression correction
Prior head 385da87e: actual Chromium 131 passed / 1 failed; all six newly introduced linked drawing/native cumulative geometry tests passed, including three independent five-nozzle volume matrices. Existing native connection witnesses failed at duplicate nozzle0-check. Root cause: recipe included rewrites of existing inspections in its creation-only features array. Restore append-only contract via separate updates; production controller applies both atomically. Explicit known legacy cut consolidation and new live draft/copy/mode browser journeys added. R2 exact native and mutation execution remains pending. No expected test values changed.

ISS-010: append-only recipe contract regression corrected; prior browser 131/132 and Node 412/413 (12 known exclusions). ISS-011: previous mutation suite failed; added assertions on returned cut operands before applying the graph, so missing dependencies or invalid branches are reported as assertion failures rather than incidental runtime crashes. No frozen expected value changed. Latest candidate must be measured independently.
## Next three packages (reconciled)
M04-R: reuse unrolled layout and snapping; atomic combined station/angle edits, 12 drag/keyboard/cancel cases. M05-R: reuse spacing and WRC stress-map functions with real revision-bound result batches, six spacing cases and six stale-result cases. M06-R: rectangular attachment local axes and exact footprints plus inclined representation, 12 geometries and six UI journeys. Continue correcting actual R2 CI failures within the same PR before or alongside these changes. No merge.

## M04-R / M05-R / M06-R implementation and IR onboarding
Stage 1 cold prompt prepared in project Drive; coordinator-only Stage 2 prepared separately. No reviewer receipt or verdict. Owner-authorized production continues. Prior exact head 04c412ee browser 132/135: nine new linked/draft/native tests passed; two duplicate Azimuth labels and one profile drag regression. Unique copy label and restore non-clipped property sidebar; rerun existing tests unchanged. M04: shared unrolled layout and snap, single atomic position commit and cancel/keyboard. M05: shared spacing math, explicit configurable corrosion basis, actual document-bound WRC screen batches, estimated map only when compatible current results; no combined stress claim. M06: centered rectangular extrusion through existing native polygon kernel, local axes and editable dims, actual inclination and roll, rectangular WRC adapter only for aligned radial external geometry. Tilted/arbitrary roll excluded from spacing/map rather than falsely using radial footprint; full physical model remains editable. Pad screening now carries linked pad geometry. Exact current verification pending. No merge.

Exact prior 04c412ee CI: 415 PASS, 12 known exclusions, both five-mutation suites PASS (10/10 killed); 132/135 Chromium, all nine new linked geometry/workspace tests passed. M04–M06 validation authored: six independent spacing pairs, six current/stale/mixed result checks with actual solver, 12 native rectangular/inclined cases against independent ray integration, three viewport tests with atomic drag/undo/cancel/keyboard and rectangle edits, five additional mutation challenges. Maintained previous copy-azimuth mutation anchor because recipe now has rectangular dimensions. Do not claim new results until observed. IR Stage1 and Stage2 prepared; review not executed. Native review return remains PR64 / Owner.
Next three: M04–06 corrective closure of actual CI and native footprint review; M07-R native JSON interoperability; M08-R clash/clearance last.

## M04–M06 corrective closure / M07 / M08 continuation
Baseline exact 4ce45856: lint/isolation/build/bundle/single-view succeeded; full Node/Chromium still running when inspected; log downloads not available until completion. Do not manufacture PASS. M07: verified actual external producer formats/engineering/export-lafea.js at GLB-PCF-2.5-Editor PR30 0b64577a1744ea952c064c8c18c3546ba2abd924. Native local-stress/1 is already the producer contract. Preserve its world frame, source component identity, explicit graph, and source warnings; recognize source-bound nozzle saddle/cutter links for meridional and explicit frames, propagate native dimensions and frame edits, open engineering envelope using only its native source, not stale derived records. M08 (last priority): explicit native BRep pair/all final visible bodies intersection-volume and minimum-distance advisory with user-entered tolerances, no automatic calculation or editing restrictions; result bound to current document and request. Native engine and WRC core unchanged. Exact CI and independent reviewer return pending. Known limits: source identification only for the verified producer naming/provenance contract; oblique frame retains native property edits but no unrolled WRC footprint. Native clash classifications are not weld/FE acceptance. No merge.

Intermediate production candidate 486c50c actual CI browser 135/135 passed (run 48727346475), confirming old duplicate label and profile-drag regressions corrected. New 4ce45856 extended CI still pending at inspection. M07 added shared external host/nozzle world frame edits; no arbitrary reprojection or silent material duplication. Test scope: 12 independent source-contract nozzles across three axis orientations, exact provenance and dimensions, native/engineering roundtrip and source identity negative cases; 5 targeted mutations. These are independent generated contract fixtures, NOT downloaded producer bytes or a new cross-app replay. M08: 20 actual OCCT box-pair calculations (10 overlap, 10 separation), 10 independent clearance comparisons, UI freshness and nonblocking save/undo; 5 classifier mutations authored, not yet executed. Exact candidate CI pending. Remaining known gap: copying or adding a new attachment to a transformed imported host requires explicit world placement reconciliation; arbitrary oblique attachment not shown in unrolled view. Native all-pairs scales quadratically; no industrial performance claim. Independent review not yet received. No merge.

M07 continuation: new geometry/copy on a source-authoritative transformed host now receives its native world wrapper and updates the physical host wrapper to the cumulative cut. Shared world edits follow host plus original/new attachment wrappers without copying source identity. Imported radial load mapping uses the actual world frame (rotated directions, translated junction), retaining WRC canonical local components. Arbitrary explicit oblique placement remains editable but does not claim WRC load mapping. Added actual document/analytic frame checks across three host axes. This supersedes the earlier known gap concerning new attachments on transformed imported hosts; all new execution remains pending. No merge.
