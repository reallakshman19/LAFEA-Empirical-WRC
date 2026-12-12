# 0. PR Mission Control

| Field | Value |
|---|---|
| Mission | M01–M05: parametric local stress modelling, engineering intent, solver interoperability and scale |
| Source task | Owner approved all five tasks, 2026-12-11 |
| PR | #66, draft, unmerged |
| Branch | work/m01-m05-local-stress |
| Base | PR65 feat/modeller-layout @ fa2587839b1c6a64027c679581de6a2a0a575633 |
| Latest production HEAD | 5fff861b78b510eab6e039fe83e7d8e87430b566 (subsequent report-only commit) |
| Current stage | 2 — PR metadata reconciled; production implementation in progress |
| Last completed stage | 1 — initialized pending work report and branch |
| Engineering status | IN_PROGRESS; R17 browser163/164 and Node428/430, R18 cut witness and regression repairs pending |
| Exact next action | Inspect R18 native48790034087 and CI48789866375, physical cut and pressure coverage |

## Handover in 60 seconds
R17 actual 2/5/10 attachments, 43/83 feature wait/save timings, CSV/compare passed; 163/164 Chromium,428 Node pass with two failures. R16 native linked pair rejects identical inner offset at local cut .510782mm across3 densities, source and native station cycles correct. R18 finite CAD cut witness and regression repairs committed;18 local cases and8 mutations passed. Actual R18 native and CI underway. Highest risk: trimmed pressure coverage and false cut correspondence, not general solid FE. No merge or independent review return.

# 1. Mission and engineering intent
Single authoritative feature graph, linked geometry edits, explicit physical region and load intent, separate WRC and FE consumers, no global piping solver. Preserve existing kernel and empirical values. No mocks, hidden engineering defaults, or artificial application gates. Native meshing groups provide mappings, not solver acceptance.

# 2. Mission status

| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| M01 four templates, parameters, viewport | P0 | VALIDATED | 2 | R9 actual browser; remaining integrated actions not fully counted |
| M01 catalogue | P0 | IMPLEMENTED | 2 | 47 pinned legacy records; independent ASME certification not claimed |
| M02 engineering source ownership | P0 | IMPLEMENTED | 2 | pressure, material, restraint provenance; R10 packet digest 8/8 mutations; native remaps outstanding |
| M03 WRC handoff and coupled shell | P0 | IN_PROGRESS | 2 | R15 45 existing variants and 3 independent linked solves; new linked pair 0/3, diagnosis pending |
| M03 native solid pressure/support | P0 | VALIDATED | 2 | R11 12/12 actual meshes, 24/24 boundary records, no solid solver |
| M04 professional tools | P1 | IN_PROGRESS | 2 | R14 12 graphical measurements; R16 copy/probes and R17 CSV/compare authored, browser pending |
| M05 performance/recovery | P1 | IN_PROGRESS | 2 | 60 analytic edits, 15 warm OCCT edits measured; complex workload and recovery matrix outstanding |
| R10 source identity falsifiers | P0 | VALIDATED | 2 | 6 critical + 2 general killed; exact committed blob |
| Full CI | P0 | IN_PROGRESS | 2 | R17 428 PASS and163/164 Chromium, R18 repairs pending |
| Independent review | P0 | NOT_STARTED | 2 | Stage1/2 and concept prepared; no reviewer return |

# 3. Engineering item register

| ID | Type | Priority | Status | Summary | Current PR |
|---|---|---|---|---|---|
| DEC-001 | Decision | P0 | ACCEPTED | Stack from exact PR65 head rather than duplicate or change its branch | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | No real browser/native checkout in current runtime; rely on actual CI or another environment, not fabricated pass | Yes |
| ISS-001 | Defect | P0 | IMPLEMENTED | Linked parameter edits must propagate to bore and pad | Yes |
| ISS-002 | Defect | P0 | VALIDATED | Unique WRC transfer identities and one-time consumption (isolated test) | Yes |
| IMP-001 | Improvement | P0 | IN_PROGRESS | Source-verified catalogue and material reference ownership | Yes |
| RISK-002 | Risk | P0 | INVESTIGATING | Gmsh group creation does not establish FE coupling, load application, thrust or stability | Yes |
| IMP-002 | Improvement | P1 | IN_PROGRESS | Remaining model comparison workflows, measurement, CSV and stress probe | Yes |
| IMP-003 | Improvement | P1 | IN_PROGRESS | Native performance and cancellation; no measured improvement claim yet | Yes |

# 4. Evidence and falsifiers
Exact production blobs copied and checked with git hash-object: modeller-handoff.js da3a465214ac68dbd086f00a0257ead7ee6eb9d1; solver-intent.js 2abf2c3de302165c55aded4bfdf040f12d2f541c; mesh-size-advisory.js 8284f1e13e683f691c7c9105f5e3d9fa35cd1ceb. Node Web Storage used, no mocked storage. Baseline passed. CF1 consumed case replay, CF2 free support counted restrained, CF3 outer region pressure accepted, GF1 wrong local sizing formula, GF2 stale region accepted: 5/5 mutations killed in isolated tests. This does not certify browser/native workflows. CI 48752413878 completed: checks success, 430 PASS and 12 KNOWN, including production check and falsifier suite. Chromium 148/151 (both new journeys passed), 3 failures: toolbar 80.59375 px vs <60 and two feature-tree counts due to added button. Native diagnostic skipped. R2 corrected checkbox semantics and desktop bar compactness; new CI pending.

# 5. R2 engineering continuation (owner: next five always)

M01: 47 exact legacy workbook catalogue rows from PipeComponentData d396b5d5cc124c5913fd5639fd8584ea7d5da853, blob b56d5b9b43b93097496a5c19ee03c93e82f2a7db. Source repository parity, not independently verified ASME values; 48 target not yet achieved. New compact toolbar, checkbox controls, X-ray explicit opacity, editable catalogue with provenance invalidation. Native browser verification pending.
M02: common material definition and linked assignment; uniquely assigned material E and nu applied to existing physical-shell preparation. Ambiguous assignments retain explicit legacy fields and warning. No general structural weld verification.
M03: Gmsh physical facet pressure and translation restraint discretization, independent tetrahedron force/moment proof, no end-cap thrust, no FE solve or structural coupling claim.
M04: current revision WRC CSV, pending/unavailable rows, two-point current native display measurement (tessellation approximation). Stress probe and multiple attachment workflows pending.
M05: explicit native geometry cancel and stale worker event rejection; actual performance and recovery verification pending.

| ID | Type | Priority | Status | Finding |
|---|---|---|---|---|
| ISS-003 | Defect | P0 | IMPLEMENTED | Three Chromium failures: compact desktop toolbar and one navigation button per feature |
| ISS-004 | Defect | P0 | IMPLEMENTED | Catalogue metadata must clear when actual dimensions diverge |
| IMP-004 | Improvement | P0 | IMPLEMENTED | 47 pinned source rows; no fabricated missing entry |
| IMP-005 | Improvement | P0 | IMPLEMENTED | Linked material reference for uniquely assigned physical-shell parts |
| IMP-006 | Improvement | P0 | IMPLEMENTED | Pressure traction on exterior TET4 facets, translation constraints; solver not applied |
| IMP-007 | Improvement | P1 | IMPLEMENTED | Current-revision CSV and display point distance |
| IMP-008 | Improvement | P1 | IMPLEMENTED | User cancel and obsolete worker identity rejection |

Independent exact source boundary load blob 6310d3ec32b5746433aa9060755918b751e90a3d matched with git hash-object. Analytical triangle area 3 mm2 at 2 MPa: resultant (0,0,6) N, moment (6,-4,0) N mm about origin. Reversed triangle winding invariant, shared interior face/outer region/duplicate face rejected, free support has no constraints, selected translation axes preserved. 3 critical mutations (reversed traction, shared face admission, doubled force) and 2 general (lost moment, false end-cap claim) all killed. No Gmsh/FE integration execution in local environment. New commit integration pending. No merge.

# 6. R3 implementation and actual evidence — 11 December 2026

| ID | Task | Status | Production evidence |
|---|---|---|---|
| IMP-009 | M01 optional semantic region references | IMPLEMENTED | All four templates use the existing region operation; 4 native browser tests authored, not yet completed |
| IMP-010 | M02 referenced material projection | IMPLEMENTED | Material ID and properties only on explicit source-bound groups; no implicit solver override |
| IMP-011 | M03 conformal pressure and restraints | IMPLEMENTED | Existing Gmsh conformal mesh adapter maps intent on actual returned boundary facets; exclude shared interface, invalid DOFs and degenerate adjacent tetrahedra |
| IMP-012 | M04 empirical probe | IMPLEMENTED | Reuse actual WRC probeAt/probeText, current document map, actual governing result and no drag/keyboard move in probe mode |
| IMP-013 | M05 coalesced rendering | IMPLEMENTED | One animation-frame redraw per screen epoch, set-based feature membership, redundant draw avoided; no measured speedup claim |

Production head 0a3fc070e8d445abbef167080ec13fac9d44ba7c. 9 production/test files in first R3 commit; follow-up clarifies actual governing value in probe and prevents keyboard move in probe mode. Prior R2 CI48755567807 was still in progress at last observation; lint, isolation, build and bundle size passed, full suites pending. R3 CI48756490212 in progress. Added existing native-mesh label explicitly to launch existing advisory native suite, run 48756599679 (production head), in progress; native run previously skipped 48756490206. Native label removed after launch to avoid redundant expensive matrices. No new gate.

Exact local Python source blob f82013982546465c8f5b13f07f9661fb6eb79992 verified by git hash-object. Analytical 2 MPa x 3 mm2 = 6 N, moment (6,-4,0) N mm. Eight mutations killed: C1 traction sign, C2 shared same-domain face, C3 nodal integration, C4 shared conformal face, C5 invalid fixed translations, C6 degenerate adjacent tetrahedron; G1 moment arm, G2 false end-cap application. This independently executed analytical check is not Gmsh execution or a full solid FE solution. Existing native diagnostic may not exercise all new intent assignments; verify targeted real template export and native return coverage before claiming solver interoperability. Source test reproducible at tools/lafea-mesh/check_solid_boundary_loads.py.

# 7. R4 production and independent-review packet — 11 December 2026

Production HEAD a8eed3a866f0a4191c0b1d570512e3025ca230b9. Relative to R3, 10 files +65/-16. Latest CI48758411436 in progress. Prior R2 run48755567807 checks success, Chromium 150/152: viewport strip height 70.296875 versus <50; catalogue selectOption timeout. Existing tree count failures no longer reported. R4 fixes actual view strip (not outer header) with one desktop scrollable row, and explicit accessible catalogue label; tests not weakened, fresh browser result pending.
Native run48756599679 at 0a3fc070: setup, actual Chromium source inputs, native per-body generation/return, conformal generation/return, native shell reference/return and paired local-stress production route steps succeeded; sensitivity in progress. These are advisory workflow steps, some continue-on-error; inspect actual emitted files/logs/counts before assigning engineering PASS. R4 did not rerun native matrices. No solid FE solver claimed.

| ID | Scope | Status | Evidence |
|---|---|---|---|
| ISS-005 | M01 centre toolbar and catalogue selector | IMPLEMENTED | accessible name and compact single scrollable row; runtime recheck pending |
| IMP-014 | M02 explicit linked material adoption | IMPLEMENTED | current audited native shell editor consumes grade, source, E and nu on user action; native thickness remains authoritative |
| IMP-015 | M03 physical inner pressure adoption | IMPLEMENTED | current audited source and mapped inner facets, explicit case draft uses existing native shell pressure-zone pathway; no end thrust inferred; solve pending |
| IMP-016 | M04 three-point angle measurement | IMPLEMENTED | actual display coordinates; distinct vertex checks; not exact BRep |
| IMP-017 | M05 worker timing and cancellation | IMPLEMENTED | request round-trip telemetry, reset canceled mechanical shell controls; actual native latency not measured here |

Exact new source blob native-shell-intent-transfer.js 1c918185db913fdedc6661e61d780061296ed13a checked by git hash-object. Node 22 actual isolated source-level test with independently selected explicit analytical data: 195000 MPa E, nu=.28, 3.25 MPa pressure, included thrust basis. Baseline PASS; 8/8 mutations killed: stale revision, ambiguous material, foreign physical region, outer wall, duplicate pressure, negative pressure (six critical), dropped material provenance, reversed sign (two general). Scope transfer function only, not native solver or UI. This is producer self-review, not independent reviewer execution.

Onboard-IR protocol read from Common skills/agent-work/onboard-ir. Three separate verified Drive docs, status PREPARED (no reviewer assigned/received/returned):
Stage 1 https://docs.google.com/document/d/1JMLsUHEdqWPNKgPJM19WRwOqwtEFywxYfPbVzfxW6Ks/edit
Concept https://docs.google.com/document/d/1s5MGSakCV_Tg6P1Yfduukqy8h6AdNHLhgGs4fgbAc2E/edit
Stage 2 OWNER-HELD https://docs.google.com/document/d/1xWFEmXSNrGtmkILD9XuqTjbjY10XmEjQjDFVxGOxEvE/edit
Original plan archived https://drive.google.com/file/d/1pXaSmV9tEpGM2hadqteaTU57u8AGdEMC/view local SHA256 9f280c62a3982bb425082f1d1f69abe20dff1ecbd54fed3d2bf5951a2c21a7af; recipient byte verification pending. Stage 1 only original intent and baseline fa258783; Stage 2 release only after owner records actual Stage-1 return. No merge or product gate.

# 8. R5 — source custody and native evidence reconciliation

Production candidate 98aabc9bd82f5e6d2ee3328c66115bb6dc9a9672. R4 production a8eed3a8 completed checks and 156/156 application Chromium tests (run 48758411436). Previous two application failures resolved. Advisory cross-app test failed 3 attempts: strict selector #mesh-preparation summary matched two summaries, preventing downstream checks; corrected to direct child selector, unchanged geometry/load assertions. Do not call cross-app integration passed until new CI returns.
R3 native run 48756599679 at 0a3fc070 completed. Actual logs report 72/72 signed FE checks, 18/18 solved density variants; refinement study 324/324 checks, 27/27 solved density variants. Artifact 16509705343 zip SHA256 87b0da39fd57737ad2951ccea3d1b8e26f3af26a86c6e3171a1a7ab97a3de11e; artifact not downloaded/replayed here. Existing supported shell configurations only, not R5 linked-pressure execution or general solid FEA certification. No new native matrix claimed.

| ID | Workstream | Status | Implementation and limits |
|---|---|---|---|
| ISS-006 | M01 cross-app selector | IMPLEMENTED | exact direct-child selector; cross-app rerun pending |
| IMP-018 | M02 assembly linked material adoption | IMPLEMENTED | existing body editor copies E, nu and source label on explicit action; manual values editable, native wall thickness retained |
| IMP-019 | M03 pressure provenance and thrust | IMPLEMENTED | persisted intent, region, magnitude, thrust basis and sourceBinding+revision; source mismatch/changed pressure and possible duplicate thrust advisory in existing assembly evidence; no inferred/removed loads |
| IMP-020 | M04 CSV | IMPLEMENTED | user-defined text that resembles spreadsheet formulas escaped; numeric values preserved; integrated browser/download verification pending |
| IMP-021 | M05 parameter and worker interaction | IMPLEMENTED | preserve parameter list scroll; do not send queued work after worker replacement during result callback; performance not measured |

Exact source-level Node v22.16.0 producer self-review: native-shell-intent-transfer.js blob 40f15afda7d87ca0dc503071016f48494bffe96a matched by git hash-object. Baseline JSON round trip retained copied pressure 3.25 MPa, included thrust basis, source identity binding-A at revision 19; explicit end thrust retained and advisory issued. Eight actual mutants killed (six critical: foreign equal-revision source, changed revision, changed pressure, changed region, reversed sense, omitted duplicate thrust warning; two general: loss of outer wall, lost source intent). Evidence https://drive.google.com/file/d/1bb3wcgvTkjitKnstwnzaaA2jM-qzkAzw/view ; checker https://drive.google.com/file/d/1hAfrm1Jkm_MnHAc7Nh7xza8KyYejExrH/view ; exact source https://drive.google.com/file/d/1J3yA6B7p7SBl8qqlPqlzu01gTO1dnAFG/view. This is isolated producer evidence, not independent reviewer or native FE evidence. Latest production CI 48761167331 in progress; diagnostic skipped at new SHA.

IR source-first original baseline and archived plan unchanged. Maintain same three documents, do not disclose Stage 2 to cold reviewer before recorded Stage 1 return. Owner minimum 5 critical +2 general. No review recipient/return evidenced. No merge.

# 9. R6 — exact translational support and existing coupled solver

Production first commit 91c042ef29a3710078dae4343feee8c5ddb3692c. R5 CI48761167331 actual app 156/156; actual cross-app exchange 1/1 (all three producer axes). All axes exported four attachments and 96-node FE packet; axis force/moment vectors in runner logs, volume relative error below 6e-8. R5 Node checks still running at initial observation; no exact R6 full suite result yet. No external importer replacement. Existing R3 native 45/45 solved variants and R5 exchange are historical evidence, not R6 new support validation.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| ISS-006 | M01 external exchange | VALIDATED | R5 all three axes actual edit/undo/redo/reopen/export and signed FE packet |
| IMP-022 | M02 translation restraint | IMPLEMENTED | separate translations condition, configurable global axes, explicit free; native loop match requires unique mapped start/end region |
| IMP-023 | M03 coupled offset solver | IMPLEMENTED | zero prescribed individual DOFs eliminated exactly, support reactions restricted to actual constrained DOFs; full fixed remains five DOFs; two actual analytical coupled-shell solve cases authored in existing stage51 check |
| IMP-024 | M04 copy placement | IMPLEMENTED | pick developed coordinates to existing copy form, confirm name/copy; does not automatically add geometry or copy loads |
| IMP-025 | M05 parameter/recovery | IMPLEMENTED | single parameter lookup, actual worker cancel/retry timing browser journey authored |

Local source-level actual Node v22.16.0: exact offset-coupling.js blob 1c2ca43b1bf1ede37c7f79cf208eb8b6c710133c and constants.js 7133e7516efaa3e2bc8044acd58765d6aa22a91d verified by git hash-object. 12 analytical DOF cases passed, independently derived coupled kinematics, displacement, virtual work and diagonal stiffness congruence. 6 critical and 2 general mutations killed: ignore support, full fixity instead of selected axes, wrong axis, admit restraint on coupled interface, nonzero prescribed displacement, unsupported DOF; wrong offset sign and lost legacy fixity. This is exact-source producer self-review, not full FE solve or IR. Actual native shell solve and new browser verification pending. Zero prescribed translations only; constrained joint node is outside current disjoint rigid-offset formulation (existing restriction), not an artificial editing/export gate. No arbitrary local frame/elastic restraint claim. Mapped support UI copies axes explicitly; provenance in UI message, durable source-linked support custody still needs extension. Existing full fixed remains unchanged. 
IR same cold Stage1 and concept: verify original source and minimum five critical/two general, no candidate exposure. Stage2 owner-held updated with R6 and exact evidence. Independent review return not observed.

# 10. R7 — support provenance and engineering workflow closure

Production head 56ff4f19a5ea4a01a91bfdaa6e57e11a81daedfa. R5 run48761167331 completed both checks and Chromium, actual application 156/156, cross-app all three axes passed. R6 run48763594956 lint/isolation/build/bundle pass; both Node and Chromium still running at last observation. R7 run48764434388 in progress; native diagnostics skipped, no R7 native execution claimed.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| M01-R7 | Modeller integration | INVESTIGATING | R5 completed exchange; actual R7 saved-model download/reopen comparison test added, no separate importer |
| IMP-026 | M02 source-linked restraint custody | IMPLEMENTED | Persist body, source binding, revision, region, original loop, axes and intent; re-check current corroborated region on preparation, retain explicit user edits with warning |
| IMP-027 | M03 material sensitivity | IMPLEMENTED | Existing coupled FE benchmark now additionally solves two doubled-E cases, compares half strain energy and unchanged stress/load, execution pending |
| IMP-028 | M04 copy and CSV | IMPLEMENTED | Copy station uses actual host path length not drawing span; escape/model-change cancels pick; real CSV download test added |
| IMP-029 | M05 concurrent comparison | IMPLEMENTED | Newer file selection supersedes earlier async read, avoids stale output or clearing latest input; actual browser verification pending |

Producer executed exact committed support-source.js blob 38abd5e3758abe90812f264b0976db1b75c5ef4a with Node v22.16.0, local git hash-object match. Baseline persisted support x/z and remapped loop-old to loop-new with unique same region, no warning; stale/foreign/ambiguous cases retained explicit data and emitted advisory. Six critical mutants killed (foreign source, stale revision, changed axes, full-fixity substitution, foreign region, ambiguous loop); two general mutants killed (lost intent, lost remap history). Evidence https://drive.google.com/file/d/1honCss9CEpcBmD3cBGeywkMSn1MtrHOj/view ; checker https://drive.google.com/file/d/1hxaLqsYTN7iZDydT6cEhSrS0Nr1xAXkG/view ; exact source https://drive.google.com/file/d/1QFgFfDYY90SHkYEzTWpVYTj_p8_wsE82/view . Analytical source-level cases, not actual native remesh or full FE solve. Source binding retains original native source; remap current status requires current reviewed body and unique end-region corroboration. UI and solver integration not independently verified. No merge.

# 11. R8 — linked material custody and remesh identity

Production first commit 6fe7368f98e1566b3006865399a7ebc18c27e3ea; follow-up ensures only documents canonicalized by this module use evaluator signature fast path. R5 full CI passed, 156/156 Chromium and all three producer axes. R6 and R7 checks still in progress at observation; lint/isolation/build/bundle succeeded. No new native solve claimed.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| IMP-030 | M01 saved-model interoperability | IMPLEMENTED | report shared feature reordering separately from changed feature content |
| IMP-031 | M02 material and restraint custody | IMPLEMENTED | persist exact copied material identity, body, revision, binding, E and nu; advisory on changed input; reject ambiguous same-region support match as current |
| IMP-032 | M03 physical FE preparation | IMPLEMENTED | propagate material provenance into native shell analysis evidence and existing doubled-E coupled benchmark; actual solver execution pending |
| IMP-033 | M04 attachment placement | IMPLEMENTED | outside actual host length warns and leaves copy location unchanged, no clamping |
| IMP-034 | M05 evaluator reuse | IMPLEMENTED | reuse canonical params only on internally created immutable documents; external inputs retain canonicalization; no measured speedup yet |
| ISS-007 | Remesh ownership | IMPLEMENTED | distinct referenced old loops cannot collapse onto same new loop; existing remap proposal remains reviewable |

Actual local Node22.16.0 baseline and 8/8 mutation checks against exact committed material-source.js blob be932a9e4e29eefaa26a5351842143eeead0ef71 matched via git hash-object. Six critical (same revision foreign binding, changed revision, changed E, changed nu, wrong body, unbound review), two general (lost material ID, changed label). Evidence scope: explicit material-copy custody, JSON round trip, unchanged manual fields; not actual solver or native remesh. Material source evidence is copy consistency, not independent verification of grade or temperature-dependent constants. Actual R6/R7/R8 FE/browser suites outstanding. No merge.

# 12. R9 — actual verification and physical transfer closure

Production HEAD 8f0f0e1e51c6b58b7ccffaa03569b0ff199026b6. R6 run48763594956 completed both jobs: 430 PASS/12 KNOWN, Chromium 157/157, external three-axis exchange passed, stage51 PASS includes two coupled translation-only cases. R7 browser run48764434388 failed 1/158 (157 passed) because the new CSV filename regex was double escaped; actual filename local-stress-results-r0.csv was correct. R9 corrected test regex, kept CSV content and saved-model assertions. R7 Node and R8 full CI still pending at last observation. R9 CI48766809169 running, native diagnostic skipped.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| ISS-008 | M01 CSV/saved model journey | IMPLEMENTED | correct filename regex, stale comparison notice on document edit; new CI pending |
| IMP-035 | M02 physical region uniqueness | IMPLEMENTED | reject duplicate ownership/map/facet identities for linked pressure; unique support end-region mapping |
| IMP-036 | M03 linked inputs coupled solve | IMPLEMENTED | two new coupled-shell cases exercise actual inspection, material/support adoption and physical pressure mapping on analytical annulus/tube wall surfaces; authored not yet executed; previous R6 translation-only cases passed |
| IMP-037 | M04 pressure editing and copy mode | IMPLEMENTED | manual same-region same-side edit retains original copied pressure provenance; opposite wall and other regions retained; changing active attachment cancels copy location |
| IMP-038 | M05 measured graph scalability | VALIDATED (analytic graph only) | exact evaluator source; 25/100/500 nodes, 20 edits each, 2 recomputed per edit; native viewport/worker profiling outstanding |

Exact R9 region-intent-selection.js Git blob 787f5e9dcaf5e4f252da3ef3a445e25e12fb90f0 matched by git hash-object; actual Node22.16.0 baseline PASS and six critical plus two general mutants killed: duplicate owner, duplicate map, foreign body, outer role, unresolved region, duplicate facet, lost opposing wall pressure, lost source record. Evidence https://drive.google.com/file/d/1nd6BzHuzss7WY2Hb2gUBWT-hP7JgnQA7/view ; checker https://drive.google.com/file/d/1zyumovDQpoFhT2F0Pw1r6k85SweE9ZRU/view ; source https://drive.google.com/file/d/1Qd3OGrLL3rloQBdDsf_DvgSUZa_DemrD/view .
Actual local analytic profile: document.js blob 940c7f1d42da11a260389df7b0dabbaeb8c6e91c exact verified; actual production annulus/line/sweep function subset manually extracted, not entire analytic module. One process, forced GC before/after each size, 20 edits and history per size, no native OCCT or Chromium. All 60 analytic volume calculations match independent formula, two recomputed per edit. End-to-end median/p95 ms: 25 nodes .146/1.065; 100 nodes .665/4.420; 500 nodes 2.426/4.079. Heap deltas 150072/378576/1776976 bytes (includes retained history, not peak memory). Single run, no speedup claim. Evidence https://drive.google.com/file/d/1wMZBFn17P7WLK8ul_6DVwVgk0JX_Ly7i/view ; profile script https://drive.google.com/file/d/1dEDfBOcrpCWZzr13c1lPzqSZs9lzrdXk/view ; exact evaluator https://drive.google.com/file/d/17BCiRBIoAXT90bginu2_KpY1QCAB2rtG/view ; extracted functions https://drive.google.com/file/d/13Ji-SqXQXqtsaXwM1duwsRCRPBRKpA9u/view .
No independent reviewer return. Source-level producer evidence is not native FE or actual native remesh. No merge.

# 13. R10 — native source custody and actual integrated evidence

Production edf891b53f23bc12dcd01d08573e2dbcb2229a57. R9 run48766809169 COMPLETE: 430 PASS/12 KNOWN, 158/158 Chromium, 3/3 producer axes (including 96-node signed FE packet); stage51 PASS includes R6 translation-only, R7 doubled-E and R9 linked pressure/material/support cases (six new analytical coupled-shell solves across those batches). R7 and R8 Node checks completed PASS; R7/R8 browser failure was over-escaped CSV test, closed by R9 actual download and comparison. These stage51 cases use analytical shell tessellations, not fresh Gmsh meshes. No claim general solid FEA.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| ISS-008 | M01 CSV and saved-model journey | VALIDATED | R9 actual Chromium pass; external 3-axis exchange and four templates also passed |
| ISS-009 | M02 native solid source identity | IMPLEMENTED | producer manifest stores exact generating packet SHA256, binding, revision and units. Packager only binds exact packet; foreign/legacy packets remain inspectable with warning and null binding, retains original manifest units/revision |
| IMP-039 | M03 actual native intent return | IMPLEMENTED | extend existing browser source fixture, four host families, eight intents; 12 actual mesh targets, 24 density-specific boundary records. Independent facet force/moment checker and existing native workflow step. Native run48769834255 IN_PROGRESS, no pass claim |
| IMP-040 | M04 analytical measurement | VALIDATED | exact production distance/angle functions, 6 distances +6 angles and 2 invalid inputs; actual picking workflow still outstanding |
| IMP-041 | M05 native worker measurements | VALIDATED | R9 actual OCCT Chromium 10/50/200 box workloads, 5 warm edits each; 1 constructed per edit, 9/49/199 reused. Complex models/full viewport and 5 recoveries remain |

Source identity actual local Python: exact blob 6b1342b28b9c19cdd622ad481bc9603e2937dbbd verified git hash-object; baseline and 8/8 mutants killed (six critical: omitted digest/revision/model identity/unit checks, false binding on mismatch, substitute supplied units; two general: missing binding warning, lose original digest). Legacy manifests without digest do not get relabelled, geometry remains inspectable. Exact packet byte identity intentionally stricter than semantic equality; reserialized packet is unbound; no cryptographic authentication/tamper-proof claim. Evidence https://drive.google.com/file/d/1HF3oHcSnSC7JgSpzTh-YkjfNSR0Ijc5M/view ; checker https://drive.google.com/file/d/1FhBpWOh7-SB91Rsuk_Su41xOlvRFtyYI/view ; exact source https://drive.google.com/file/d/1XLIAQraw8Uibz4leBiUUhCGJpExunpyK/view .
Measurement actual Node22 exact blob ef5e98b9cdd9524b6225c5e78c2f1143afad6122; 12/12 analytic arithmetic cases, 2 invalid cases rejected, source hash verified; not browser picking, not BRep clearance. Evidence https://drive.google.com/file/d/107KZRsAjOZL8rR8MHOYzApeebOakxiF1/view ; checker https://drive.google.com/file/d/1rLGKJgQJqlhnj396d8xkC2Rs-VGFkJdX/view ; tested source https://drive.google.com/file/d/1y2hUuUydQkcVmHKtRxguBPkTNnvUMoIa/view .
Native timing actual R9 job149920500042 log: 10/50/200 independent solid boxes cold 300.9/389.3/718 ms, warm medians 4.6/7.2/7.9 ms, maxima over five samples 5.8/10.4/19.4 ms; observed WASM heap capacity 16777216/16777216/24248320 bytes, tessellation arrays 10080/50400/201600 bytes. Heap capacity not process memory; runner's five-sample p95 is sample max, no statistical percentile or speedup claim. Evidence https://drive.google.com/file/d/1Id8LRXwccBpYcRCi90qWvkP2KNql082w/view .
R10 CI48769553191 IN_PROGRESS. Existing native diagnostics explicitly launched via native-mesh label and observed run48769834255 IN_PROGRESS; label removed after launch to avoid repeated expensive runs. Native input/intent audit uses existing real CAD and Gmsh adapters, four analytical host definitions with native STEP exports, not mocked elements. Existing matrix retained 26-region denominator by excluding added eight intent regions in historical fixture packet. New audit target 12 meshes and 24 boundary records (12 pressures, 9 translation restraints, 3 free); no solverApplied claim and no additional end thrust. Tests authored, not yet completed. No new release gate. No independent reviewer return.

# 14. R11 — native region matching correction

Production 0594f414a6b5afce4f78d0ffbdef4ab705aded51. R10 CI48769553191 both jobs passed: 430 PASS/12 KNOWN, Chromium 158/158 and external 3 axes. Native diagnostic48769834255 overall success is advisory: logs explicitly show all 12 intent meshes meshed but check_native_intent_returns.py line41 assert region.state == mapped failed. Four inner wall native witnesses each three densities, sphere outer support also corroborated; missing pipe/elbow/cone end support witness suggests sparse UV samples on thin planar rings. Exact failed region reason not recorded in R10; root-cause hypothesis not yet confirmed by runtime. Native paired FE logs still 72/72 +324/324 signed checks, 18+27 variants solved. Native artifact16517216987 digest03f21e6d7633264b2fde744975fc7995cc26624081f41aeaa3f060a2bdc152da, not independently downloaded. R10 legacy returned mesh receipts also report missing expected regions on first 16/24 assemblies due to extra regions in shared source document omitted from historical packet. Do not infer actual mesh-return validation from advisory workflow success.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| ISS-010 | M01 historical source/packet mismatch | IMPLEMENTED | original pre-R10 browser fixture restored byte-for-byte before appended separate native intent case, no omitted regions in historical source |
| ISS-011 | M02 native end ring association | IMPLEMENTED | use native common-area proof for unsampled/ambiguous signature matches, never nearest-face assumption; log unresolved reason |
| IMP-042 | M03 complete native audit output | IMPLEMENTED | verify unique body/density denominator, retain all 12 results and reasons rather than terminate at first failed case; native Gmsh rerun pending |
| IMP-043 | M04 finite and current measurements | IMPLEMENTED | invalid picked coordinates rejected before formatting; cancel native geometry clears stale measurement |
| IMP-044 | M05 native recovery and efficiency | IN_PROGRESS | preserve unique bidirectional sampled fast path; invoke Boolean witness only where needed; no measured speedup; existing warm timing retained |

Actual local Python3.13.5 exact region_match_choice.py blob caf51c8299d6365bc9cf90693726f1d33afeffee verified git hash-object. 14/14 pure decision cases, six critical mutants killed (missing proof, ambiguous sampled match, double corroboration, unknown alternative, reversed proof, witness outside candidate set), two general (lost sampled fast path, lost valid unsampled proof). One initial redundant duplicate-candidate mutant survived because later uniqueness logic still rejects it; replaced with distinct witness-outside-candidate mutation, not counted as killed. Independent planar ring calculation on 100 mm outer radius with 90/92/98 mm inner radii: 0/9 interior points on existing UV lattice for each in square planar parametrization. This is analytical evidence of the plausible cause, not actual Gmsh parameterization or Boolean execution. Evidence https://drive.google.com/file/d/1WetE2089aXn_20s_7Vh8su6JDu-6NiQM/view ; checker https://drive.google.com/file/d/1VMrmcp84vOrCJy1b22BEGZWUmy96P43k/view ; exact source https://drive.google.com/file/d/1f8XCADrR7QJXzj1RaFHsP-7l8pZG6C5N/view .
R11 CI48773752588 and native48773888051 launched and observed IN_PROGRESS; removed label after launch. No native fallback success claim until logs and results return. No independent reviewer return; PR66 draft unmerged.

# 15. R12 — verified native mapping closure and independent shell route

Production 8c84ec26619a99b5be61496724294c88c0da0df9. R11 CI48773752588 completed 430 PASS/12 KNOWN, Chromium159/159 and external 3 axes. Actual native run48773888051 logs (job149944662506) show all 12 intent meshes passed, 24 boundary records (12 pressure, 9 translation support, 3 free); nine common-area fallbacks with zero missing/extra native area; 48/48 independent/conformal return receipts valid. Prior R10 regressions closed on R11. Native coupled FE logs 72/72 +324/324 signed checks, 18+27 density variants solved. Artifact16518626159 reported SHA256 7140cd07902eb70393d75ee75b89218417aa116578084730e5a87a84129d74fb; artifact not independently downloaded. Native receipts are advisory geometry audit, not solid structural solution.
Actual independent closed-form comparison of 12 logged native pressure results (2 MPa, thrust excluded). Elbow ideal Fx=Fy=2*pi*90^2=50893.800988 N, native 12mm 50748.583535 N, vector error .285334%; cone ideal Fz=-2*pi*(r1^2-r0^2)=-91918.351965 N with r0=100-8*sqrt(1+.15^2), r1=160-8*sqrt(1+.15^2); native -91914.664820 N, error .0040113%. Pipe and sphere resultant essentially zero, norm relative to pressure-area <1e-12. All twelve area comparisons max relative error .3172%; no code tolerance or stress convergence claim. Evidence https://drive.google.com/file/d/17Ps744mBRRggkn5v14HXRu_UIp9plYWN/view ; reproducible calculator https://drive.google.com/file/d/1oGrZZD2RbOW0bGvxUUlqlEgB_kwTaa0J/view . Values transcribed from actual logs, not rerun mesh.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| ISS-010 | M01 historical source/packet mismatch | VALIDATED | R11 48/48 actual independent/conformal receipts; 159 browser checks |
| ISS-011 | M02 annular end mapping | VALIDATED | 9/9 actual common-area fallbacks, 24/24 boundary records |
| ISS-012 | M03 independent native shell solve | IMPLEMENTED | no-joint assembly legitimately supplies null coupling tolerance; offset reduction now requires tolerance only with actual pairs, solver result describes independent-shell; existing coupled formulation unchanged |
| IMP-045 | M03 pressure region coverage | IMPLEMENTED | finite loaded physical area vs exact native reference area, body/region/side/unique facet custody, existing area tolerance, advisory only; explicit loads unchanged |
| IMP-046 | M03 actual native linked shell benchmark | IN_PROGRESS | one true OCCT pipe 52mm outer radius, 4mm thickness, 120mm length, linked 200000 MPa/nu .3, 2MPa inner pressure, three translations restrained at start/free opposite end, 3 actual mesh densities 8/6/4mm, no automatic thrust; solve/coverage/energy/equilibrium checks authored and launched |
| IMP-043 | M04 native measurement | IMPLEMENTED | R11 current/finite pick and cancellation fix compiled and suite passed; dedicated 12 graphical measurements remain |
| IMP-044 | M05 scalability | IN_PROGRESS | R11 actual 10/50/200 independent-box native warm medians 4.5/6.4/8.7 ms; no complex viewport timing or speedup claim |

Actual local Node v22.16.0 exact blob pressure-region-coverage.js edca5ae41f312fd3b143649f90b6509e04bbefe8, offset-coupling.js d39718b0f5bfcc68d4480a6b001b76518120d300; git hash-object matched. 13 coverage cases and unchanged inputs; six critical mutants killed (foreign body, wrong wall side, unresolved source, duplicate facet, foreign region, false area match) and two general (missing advisory, whole-body misrepresented as named region). Independent no-joint transformation: 10 full DOFs, 2 explicit restraints, 8 reduced, exact displacement expansion; actual joints still require positive tolerance, duplicate nodes rejected. Isolated executed evidence, not full native shell solve. Evidence https://drive.google.com/file/d/1ZW5rEFjWIfQDfIcE5UPMp4DGEjsnJfko/view ; checker https://drive.google.com/file/d/1oUxZWRJET1LBTs1mZtZoPCIsduFLsaqV/view ; exact coverage source https://drive.google.com/file/d/1XNn5H1QLXAx-Jv1m-lUTTlQbkKNO7r0q/view ; exact transform https://drive.google.com/file/d/1qoRynfSetO6_sMcZJdzYt7hTS8m_1kBL/view . Pressure area evidence is advisory, finite reconstructed triangulated coverage, not proof of exact trim or stress acceptance.
R12 CI48777374295 and native48777685200 launched and observed IN_PROGRESS; native label removed to avoid duplicate repeated runs. Native linked shell cases not yet executed/confirmed at observation. PR66 draft unmerged. No independent review return.

# 16. R13 — current-native graphical measurement and workflow inventory

Production 21d915ccf69219399fa89cec13d5c9d3efba78d1. R12 CI48777374295 lint, isolation, build and bundle passed; full Node and Chromium jobs still running at observation. R12 native48777685200 completed new source-linked shell step with reported success, but it is continue-on-error; actual detailed logs unavailable while job running (GitHub returned BlobNotFound). No claim that three linked shell cases solved yet. Native browser input export and solid diagnostic steps reported success. R13 CI48778807260 running, native skipped deliberately; no redundant native matrix launched.

R11 verified log inventory: four actual template builds (nozzle pipe, trunnion pipe, trunnion elbow, nozzle sphere); actual 25 native topology witnesses (15 split/merged resolved and 10 unrelated/removed unresolved), persistent split-to-merged region rebind browser test passed; three actual native paired browser journeys for cylinder/elbow/sphere with remesh and cancellation passed. R11 Node production, frozen sample and WRC bridge checks passed. 47 pinned legacy catalogue rows remain not independently ASME-certified. The existing 48 mesh receipts and 12 solid mesh intent audits remain historical evidence, not R13 test results.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| M01-R13 | Existing workflow inventory | VALIDATED (scoped) | 4/4 template native UI journeys, production/sample/WRC bridge checks and actual CSV/compare pass at R11; added native-schema check to model comparison |
| M02-R13 | Native region identity | VALIDATED (scoped) | 25 actual topology witnesses, 3 actual native paired remesh browser paths at R11; not 10 independent remesh receipts |
| M03-R13 | Linked native shell analysis | IN_PROGRESS | R12 advisory step finished, actual detailed solve logs unavailable; no further solver changes while prior run unverified |
| ISS-013 | M04 measurement source identity | IMPLEMENTED | view-only session requires current model object, native geometry key and generation; finite coordinates, defensive copies, cleared on close/edit/cancel; visible point and segment overlays; browser orthographic distance/angle/cancel journey authored |
| ISS-014 | M05 stale native GPU display | IMPLEMENTED | identical key alone no longer reuses current/stale or different-generation GPU geometry, preserving unchanged current geometry reuse; pointer release clears state, cancel and nonprimary release ignored; overlays respect visibility/section and release GPU resources |

Actual Node v22.16.0 exact measurement-session.js blob af2ec416f0e78d9900c4e84224d27b334c8e68c8 matched git hash-object. 14/14 local explicit data cases and 8/8 mutants killed. Six critical: ignore equal-revision document replacement, generation change, stale currentness, foreign key, stale GPU reuse, changed-generation GPU reuse. Two general: caller coordinate aliasing and failure to restart completed measurement. Source-level producer test, not a native/browser/render test. Evidence https://drive.google.com/file/d/1VNbwLdL2S3RFYDj7-9g_1v9UffUE0XUs/view ; checker https://drive.google.com/file/d/1Hs053Tr8BoTjnxXfQywdg_ds7dmWzN6k/view ; exact source https://drive.google.com/file/d/1_7qNU9phC3Qzu8YSpQ8RxdWkFf6rcYce/view .
New measurement overlay is a display annotation only, approximate picks on native tessellation, not exact BRep metrology or persistent engineering dimensions. No measured viewport performance improvement yet. One real browser test authored (orthographic cube two-point distance, three-point angle, cancel clears); not executed locally. R13 changes six production/test files. M01 and M02 reconciled existing actual proof; M03 result pending; M04/M05 implemented and locally tested pure logic. No claim all five closed. No independent review return. No merge.

# 17. R14 — actual native linked-shell closure and designer regression repair

Production d085038ca87c1c73aa71a36a4e7674fe1bee0830. R12 native48777685200 job149957698090 actual detailed logs verify 3/3 independent shell FE solves on native OCCT/Gmsh returns, explicit linked 2MPa inner pressure, E200000MPa, nu.3, three translations at start/free opposite end, no added thrust. 8/6/4mm meshes 758/1314/2865 nodes, 1436/2522/5572 facets, 120/159/237 restrained DOFs, peak von Mises 28.6995857/29.7517393/30.0557732MPa. Closed-form inner area 36191.147369 mm²; finite area errors .077194/.043994/.019813%; max force residual norm1.649e-9N, moment2.462e-7Nmm, energy absolute1.697e-11Nmm. Peak change6→4mm1.0219%, strain energy .3295%. All three solved as logged; one benchmark geometry only, not general stress convergence or code acceptance. Archived logged values and independent area/residual calculations https://drive.google.com/file/d/1yCv_xnCIGuV22vTc56g9b5RNdHiO1hrW/view . Runner artifact16519484629 SHA256 69773f269f3f0dd6e735e7dac0308833d566f70f0d3ed4514a682ecdba42cc97 not independently downloaded. R12 native logs also 12/12 intent cases,48/48 receipts,45/45 coupled variants,396 signed FE checks. Separate native stage26 browser run reports execution context destroyed during custom trim test and initial libGLU absent; subsequent native mesh/receipts succeeded. Retain those failures, not claim clean entire native suite.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| ISS-015 | M01 general Node runner discovery | IMPLEMENTED | R12/R13 both 430 PASS/12 KNOWN/1 FAIL solely external-input shell diagnostic invoked without arguments; now explicitly reports EXTERNAL, real native workflow unchanged, no pass claim or known-gap concealment |
| M02-R14 | Engineering transfer | VALIDATED (scoped) | R12 3 native meshes each linked material, pressure and support consumed (9 density-specific transfers, one geometry); R11 25 native topology witnesses and 3 remesh journeys; 10 distinct remaps target remains |
| M03-R14 | Native linked shell execution | VALIDATED (scoped) | actual 3/3 solutions, finite area/energy/equilibrium evidence above; no new solver |
| ISS-016 | M04 measurement browser assertion | IMPLEMENTED | R13 160/161 passed, failure over-escaped regex in new measurement test; numeric view-only attributes replace text extraction. Added six distances/six angles, Escape and cancel; actual browser pending. Stress probe outside actual host length now warns |
| IMP-047 | M05 native display reuse | IMPLEMENTED | require identical mesh representation for same-generation GPU reuse; avoid unchanged measurement overlay redisposal; actual viewport timings pending |

Exact local Node v22.16.0 measurement-session.js blob 7c4e2891dc2f09e3e69ebd59ec1b9d7a676d2347 matched git hash-object. 15/15 explicit data cases and 9/9 mutation kills: seven critical (document, generation, stale, foreign key, stale GPU, changed-generation GPU, same-generation changed mesh); two general (caller alias, restart). Evidence https://drive.google.com/file/d/1D8AeJkoL5sX4IC1pKru8iIZXvrwzNKmM/view ; checker https://drive.google.com/file/d/1qfcA-08GzT33iFopOMYELmnv6rra6zHq/view ; source https://drive.google.com/file/d/1JBmpFkGnWbKM6bxupYmdR9Lifr-T7ZK7/view . Source-level producer proof only; not actual GPU/pick performance. R14 six files changed, longest 280 lines in this batch. R14 CI48782533751 running, native skipped deliberately (unchanged solver/native scripts, verified historical result). No independent reviewer return, no merge.

# 18. R15 — actual graphical measurement closure and source-linked coupled pair

Production 44af97ef8df6c6d65579cf90658350ec9bdec2b4. R14 CI48782533751 actual browser job149974408642 completed 161/161, all 3 external producer axes. Actual orthographic measurement test passed (2.2s): six distances, six angles, Escape and geometry cancel. R14 Node checks still running at observation, no complete CI claim. Actual independent-box OCCT worker timing: 10/50/200 bodies warm medians 3.7/5.2/7.4ms, cold269.9/342/587.9ms, 1 rebuilt per warm edit,9/49/199 reused, WASM capacity16/16/23.125MiB; not complex viewport latency or total memory, no comparative speedup claim.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| ISS-015 | M01 external diagnostic discovery | IMPLEMENTED | R14 Node result pending; R15 explicit native-only linked-pair diagnostic filename avoids general discovery |
| ISS-017 | M02 linked snapshot identity | IMPLEMENTED | previous linked material/pressure/support helpers compared revision alone; now compare exact current reviewed source binding with canonical snapshot document, reject contradictory explicit binding; actual Node14 cases/8 mutants |
| IMP-048 | M03 linked coupled native pair | IN_PROGRESS | existing actual cylinder penetration fixture adds two linked materials, two physical inner pressures, mapped free attachment end, host remote-cut explicitly fixed. Four actual FE cases per density (host-only, nozzle-only, combined, doubled explicit pressure) over three native meshes; signed equilibrium, energy, resultant superposition and linear pressure scaling, stale source warning and coverage. Authored and native workflow launched; no executed solve claim yet |
| ISS-016 | M04 actual graphical measurement | VALIDATED (scoped) | R14 actual browser six distances/six angles and cancel pass; remaining probes, copy/attachment layouts, comparisons and CSV scope not closed |
| M05-R15 | Performance and recovery | IN_PROGRESS | existing warm native measurements reconciled; actual graphical cancellation path passed; complex workload and total viewport timings remain |

Actual local Node v22.16.0 exact linked-source-binding.js blob c9abdbd0666afa6e3715bd06f2cbb81d20875824 matched git hash-object. 14/14 baseline cases, six critical mutations killed (ignore current-source state, ignore revision, foreign same-revision source, embedded revision inconsistency, contradictory binding, empty binding), two general (lose explicit legacy binding and corrupt serialization). Evidence https://drive.google.com/file/d/1KsDJ1w4Y_RR3FILUOMms3rDZSE5iw0yw/view ; executable checker https://drive.google.com/file/d/1iqIZlygZ3x_BGUyFYlLKcL2HkiWFv41A/view ; exact source https://drive.google.com/file/d/1d6KqF74LkLC9BvGXhxXcpAveat7Oh4Xo/view . Isolated producer tests, not complete native transfer or independent review. Exact serialized source comparison intentional, older explicit source binding supported; no claim of cryptographic authentication. Copy rejection does not prevent manual engineering assignment or geometry editing. Existing R12 actual three independent pipe solves remain historical evidence. R15 eight production/test files changed, CI48784317264 and native48784425706 underway, label removed after launch. Four-case linked pair diagnostic uses existing native mesh matrix not new solver, possible finite trimmed-region coverage discrepancies and attachment remote-end association remain to inspect. No merge.

# 19. R16 — physical designer coordinates and linked pair failure reconciliation

Production 684d0558eb4fef24ad764536e7fca5399d675bf8, first batch 63bf542407c07ba364f8782552fa0ebbd44226a8. R14 full application CI48782533751 and R15 CI48784317264 completed: 430 PASS/12 KNOWN/1 EXTERNAL, actual Chromium161/161 and 3/3 producer axes. R15 native48784425706 job149980969512 actual logs: 12/12 solid intent meshes; three independent linked pipe solves repeated successfully; 18+27 native coupled variants and72+324 signed checks passed. New linked paired diagnostic **0/3 density cases** at scripts/lafea-native-linked-pair-diagnostic.mjs:24: candidate length0 expected1, before any of its 12 intended coupled solves. Native workflow success is advisory. Root cause remains unconfirmed: source binding, wall witness and native station-cycle candidate qualification must be distinguished. Artifact16523171491 SHA256 9047cfbf2d1727925d98f881aea72a4c4caad0ae27416397feb9d08fefcb090d reported; ZIP not independently downloaded. Do not relax .5mm physical tolerance or .03mm joint-cycle tolerance to manufacture a pass.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| M01-R16 | Integrated designer model | IMPLEMENTED | R14/R15 CI verified; canonical feature-order comparison extracted, existing comparison output contract retained; new real 2/5/10 attachment copy, save/open and undo/redo journey authored |
| ISS-018 | M02 remesh observation custody | IMPLEMENTED | before batch remesh, require exact original/replacement body ID, current source revision/binding, audited bound observation; return unresolved advisory and preserve workspace if wrong source; actual browser/worker revalidation pending |
| ISS-019 | M03 linked native pair candidate failure | INVESTIGATING | R15 all 3 densities rejected before solve. R16 preserves worst reconstructed inner/outer wall point and node ID, source-bound audit, loop/region counts and native trace states for diagnosis. No root-cause correction or new coupled solve claim |
| IMP-049 | M04 developed-shell coordinate consistency | IMPLEMENTED | common physical position transform for move/copy/probe, finite coordinates, actual host extent, seam normalization, no diagram padding substitution; probe exposes current numerical value and clears on Escape; actual 12 graphical probe and 2/5/10 layout journeys authored |
| IMP-050 | M05 complex UI measurement | IN_PROGRESS | new browser journey logs actual 5/10 attachment feature count and geometry-ready plus save wait; not full viewport latency, peak memory or 25/100/500 node matrix; results pending |

Actual local Node v22.16.0 exact physical-shell-location.js blob a42282ed01d6dc5aab999e125e84e893924dd9b7 verified git hash-object. 16/16 explicit analytical input cases passed; six critical mutations killed (negative station, beyond end, unknown physical length, nonfinite coordinate, angular padding, drawn extent substituted), two general (angle wrapping, normalized station). Evidence https://drive.google.com/file/d/1h8X6p0aZmMlbfcN-6CW_AcGgCbbCgt5e/view ; checker https://drive.google.com/file/d/1BsPzkzGqjbZV-Df2c169LIJcTtIwhvhQ/view ; exact source https://drive.google.com/file/d/1fGV3E7Ilb3Vhr4M4hpSRdGc2BRNeCCHp/view . Pure source-level producer evidence, not actual copy/probe/remesh or FE verification. New browser assertions account for screen-pixel resolution using SVG transform, not an engineering tolerance. R16 CI48786821325 and native48786875403 observed running; label removed after launch to avoid duplicate native runs. Existing solver and acceptance tolerances unchanged. Ten distinct files changed across R16 two commits (7+5 with 2 overlapping); new test source, not actual completed journeys. No independent reviewer return. No merge.

# 20. R17 — export custody, metadata-only remesh proposals and comparison

Production 1ba74bba9bbe3c3988c8431e12032f0114597635. R16 CI48786821325 and native48786875403 remain running at observation; new native linked-pair diagnostic not yet returned, so R15 failure remains unresolved (0/3 density cases, no new coupled solves). R16 native browser input and boundary intent steps succeeded as reported, detailed logs not yet reconciled. No redundant native matrix launched for R17. R14/R15 completed application 430 PASS/12 KNOWN/1 EXTERNAL and Chromium161/161, 3 producer axes, historical 45 existing coupled variants and three linked independent solves.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| IMP-051 | M01 saved-model comparison | IMPLEMENTED | canonicalize each document once per combined content/order comparison, retain existing diff contract; actual browser edit/undo/reopen comparison authored |
| ISS-020 | M02 remesh proposal data ownership | IMPLEMENTED | copy mutable metadata only; unchanged mesh bundles retained by identity, replacement updates new entry, original boundary/joint/load records isolated. Assumes bundles immutable by existing workspace convention, not enforced deep freeze |
| ISS-019 | M03 linked coupled pair | INVESTIGATING | R16 native detailed audit still running; no speculative tolerance/solver changes or new native run |
| ISS-021 | M04 current WRC CSV | IMPLEMENTED | explicit pending/unavailable/calculated state, reason column, verify current model and screen/load/plan identity, finite governing result, calculation exceptions retained in screen store. Existing CSV formula neutralization preserved. New real download/edit/undo/reopen test authored |
| IMP-052 | M05 remesh metadata-copy efficiency | VALIDATED (isolated) | actual Node measurement on explicit triangulated plate arrays, 5/25/100 bodies, 16k/80k/320k facets, five repetitions each. Full JSON-copy medians9.063/39.514/115.718ms vs metadata copy0.03049/0.05063/0.08085ms. Not native remesh, worker transfer, viewport performance or total memory benchmark |

Actual Node v22.16.0 exact results-csv.js blob da439791d4d61fa43d3b10a1dc4c91c90aa7c556 and workspace-metadata-copy.js blob a9ed569d66b7a5f02a723ed213c3c3b316cda1fe verified with git hash-object. 22/22 local contract cases (16 CSV,6 copy), seven critical mutations killed: foreign document, foreign plan, unavailable plan, hidden failure, foreign entry, invalid result, aliased metadata; three general: lost pending status, unnecessary full mesh clone, lost spreadsheet neutralization. Explicit analytical test vectors, no mock calculator/solver/browser. Evidence https://drive.google.com/file/d/1-73qZpczg-V7F8TXrJLpvpLBfZFdBsZf/view ; checker https://drive.google.com/file/d/1zrhTvHUo_sfYCK0ebnFGhNL3dgUKV9DD/view ; exact CSV https://drive.google.com/file/d/1gBHhfdk-HVqhsMEf426hi59t372a-aDr/view ; exact copy https://drive.google.com/file/d/1IuScHKuYZw50F53ikDBph8tL56uvXyV0/view . R17 six production/test files changed, panel528 lines. Added eighth CSV column reason (previous seven headers/order retained); downstream consumers expecting fixed seven columns may need adjustment. Actual new browser journey and remesh integration pending, no separate per-workstream full falsifier closure. R17 CI48787958132 running, native skipped deliberately, R16 native remains active. No merge, no independent review return.

# 21. R18 — finite cut witness and regression reconciliation

Production 5fff861b78b510eab6e039fe83e7d8e87430b566, preceding d3c893152285b5b6c1d6137495a21aeea4638667. Actual R16/R17 CI jobs149989224871/149993119435 both 428 PASS/12 KNOWN/2 FAIL/1 EXTERNAL: stage55 remesh observation fixture lacked source fields required by R16, and unrolled-layout falsifier still targeted removed wrapAngle expression. R17 Chromium job149993119914 163/164 (12-point stress probe failed three attempts, angle discrepancy ~90 degrees); R16/R17 graphical copy 2/5/10 attachments with save/reopen/undo/redo passed, R17 CSV/compare edit/undo/reopen passed in 1.4s. R17 actual 5/10 attachment waits+save 1319.142/1816.279ms, 43/83 features; R16 corresponding 2331.362/2822.469ms, single observations, no controlled speedup claim. Existing 12 actual graphical measurements remain verified.

R16 native48786875403 job149989415233 completed success overall, but linked pair all 3 densities still unresolved before solve. Actual sourceAudit shows host sourceBound true, bound false, inner max .5107817140029649mm at [46.40821635675742,12.258770516831996,36] node1 in all densities; outer maxima .02316471946/.02304631638/.02316319927mm; attachment inner .20168916435mm, outer <=.005372mm. Both 24-node native boundary station traces meshed. Geometric explanation: host outer radius52, inner48, box half24, center on 45deg outer shell, cut y=52/sqrt(2)-24=12.7695526217mm; reconstructed inner point y=12.2587705168, difference .5107821049mm, matching observed distance to within ~.000000391mm. This independently explains local cut overrun, not proof of exact physical pressure coverage.

| ID | Workstream | Status | Evidence |
|---|---|---|---|
| M01-R18 | Integrated workflows | VALIDATED (scoped) | actual 2/5/10 native attachment layouts, save/open/undo/redo; 3 CSV exports and comparison journey passed R17 |
| ISS-022 | M02 remesh fixture source contract | IMPLEMENTED | preserve stricter source guard, update analytical fixture to actual review field contract and add wrong-source negative control plus unchanged bundle identity assertion. Revalidation pending |
| ISS-019 | M03 cut-boundary wall reconstruction | IMPLEMENTED | exact same failed point in three native densities, independent cut-plane arithmetic. New finite cut witness only for topology boundary node, exactly one offset-side mismatch, intersection within thickness segment and existing tolerance of midsurface and inside actual CAD triangle. Retains raw distances and warnings; interior and unresolved mismatches still fail. No tolerance increase, no exact trim or pressure coverage claim. Rerun needed |
| ISS-023 | M04 stress probe / falsifier | IMPLEMENTED | old mutation locator updated to new location.angle; focus shell slot on probe, reserve readout height, wait for exact selected angle in browser. UI root cause not independently reproduced; no pass claim |
| M05-R18 | Complex native timing | VALIDATED (scoped) | actual 43/83-feature native geometries, geometry-ready and save time logged. Not viewport latency or total memory |

Actual Node22.16.0 exact trimmed-wall-witness.js blob 4d28e84ea4a35ecce9e7d2b6452d8afae43976c3 hash verified, 18/18 analytical cases and 6 critical+2 general mutations killed. Critical: interior allowance, both misses, infinite-plane vs finite triangle, remote cut, negative distance, segment endpoint. General: wrong missing side and discard valid second face. First endpoint mutant survived because initial test had redundant distance rejection; corrected distinct test vector, reran and killed. This is finite triangle decision evidence, not actual native or pressure solution. Evidence https://drive.google.com/file/d/12lcnh7OZQWOxh91dPTSYvG_ysR7uNoRY/view ; checker https://drive.google.com/file/d/1_Ypb8CdX_Nn4pD7CYZL33pXFjihOXoT7/view ; source https://drive.google.com/file/d/1KLP5pf1ahL7Rf1ne4FR-kxGoGQEsGG1f/view . Cut witness changes interpretation, does not validate exact wall coverage; pressure facet membership remains unchanged; inspect coverage and solver case evidence, and challenge false acceptance of unrelated intersecting surfaces. R18 CI48789866375 and native48790034087 in progress at observation; native-mesh label removed after launch. No new FE pass claim; no independent reviewer return. No merge.

# 22. Next five tasks — rolling roadmap
1. M01-R19: reconcile R18 CI, remaining semantic region inventory target14 and 20 integrated actions; 2/5/10 native copy and CSV/compare verified, not repeat.
2. M02-R19: verify strict source remesh regression corrected, remaining7 actual remap receipts/7 families/12 restraints/12 transforms. Challenge cut proof on unrelated face and preserve exact identity.
3. M03-R19: inspect 3 native cut witness records and 12 linked coupled-case targets, actual pressure coverage/force/moment/energy and 2 frozen WRC values. No relaxation of .5/.03mm tolerances; do not treat cut witness as exact coverage.
4. M04-R19: close 12-point probe browser regression, remaining comparisons toward10, verify current-state export on unavailable and pending. 12 graphical measurements, 2/5/10 layouts and 3 calculated CSV downloads already proven.
5. M05-R19: extend actual 43/83 feature results to 25/100/500 complex feature workloads, full viewport timing/memory, 24 integrated journeys and 5 recovery cases. Prioritize real browser and solver use over repeated isolated timings.
Status IN_PROGRESS. Draft PR66 unmerged; PR65 unchanged. Stage1 and concept cold original; Stage2 owner-held. No independent return.
