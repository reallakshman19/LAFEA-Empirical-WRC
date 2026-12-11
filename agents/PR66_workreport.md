# 0. PR Mission Control

| Field | Value |
|---|---|
| Mission | M01–M05: parametric local stress modelling, engineering intent, solver interoperability and scale |
| Source task | Owner approved all five tasks, 2026-12-11 |
| PR | #66, draft, unmerged |
| Branch | work/m01-m05-local-stress |
| Base | PR65 feat/modeller-layout @ fa2587839b1c6a64027c679581de6a2a0a575633 |
| Latest production HEAD | 0a3fc070e8d445abbef167080ec13fac9d44ba7c plus current probe/report follow-up |
| Current stage | 2 — PR metadata reconciled; production implementation in progress |
| Last completed stage | 1 — initialized pending work report and branch |
| Engineering status | IN_PROGRESS; partial implementation, isolated validation |
| Exact next action | Reconcile new CI, execute actual Gmsh and Chromium, finish solver integration |

## Handover in 60 seconds
Production changes cover four templates, parameter editing, visibility/status/zoom, region pressure/restraint intent, independent WRC handoff IDs, mesh sizing, native Gmsh boundary groups, saved-model comparison and analytic evaluation benchmarks. Complete material ownership, catalogue, native coupling and load application, measurement/probe/CSV, worker cancellation and browser coverage. Highest risk: a Gmsh physical group is not structural load application. PR65 remains untouched; PR66 is stacked, not merged. Review latest CI and correct any regression; continue coding rather than add qualification gates.

# 1. Mission and engineering intent
Single authoritative feature graph, linked geometry edits, explicit physical region and load intent, separate WRC and FE consumers, no global piping solver. Preserve existing kernel and empirical values. No mocks, hidden engineering defaults, or artificial application gates. Native meshing groups provide mappings, not solver acceptance.

# 2. Mission status

| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| M01 templates/parameters/view controls | P0 | IMPLEMENTED (partial) | 2 | Production commits; browser verification pending |
| M01 catalogue and remaining viewport tools | P0 | NOT_STARTED | 2 | 48 catalogue records and X-ray outstanding |
| M02 region pressure/restraint intent | P0 | IMPLEMENTED (partial) | 2 | Blob-verified isolated tests |
| M02 common material and weld coupling | P0 | NOT_STARTED | 2 | Physical verification outstanding |
| M03 WRC handoff/mesh suggestions/groups | P0 | IMPLEMENTED (partial) | 2 | Blob-verified isolated tests; actual Gmsh run outstanding |
| M04 saved-model comparison | P1 | IMPLEMENTED (partial) | 2 | Browser validation pending; probe, CSV, measurement outstanding |
| M05 analytic scale checks | P1 | IMPLEMENTED (partial) | 2 | 25/100/500 node benchmark code; timing not independently measured |
| Isolated mutation tests | P0 | VALIDATED | 2 | 3 critical + 2 general killed, 3 exact blob hashes matched |
| Full CI | P0 | IN_PROGRESS | 2 | run 48752413878 at production HEAD; native mesh run 48752413856 skipped |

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

# 7. Next five tasks — rolling roadmap
1. M01-R3: 4 actual template builds, 14 semantic region references (4+4+4+2), 47 existing catalogue rows, 20 UI journeys and 3 prior regressions; prefer actual workflow closure over adding speculative catalogue rows.
2. M02-R3: 7 geometry families, 12 restraint cases, 12 signed load transformations, 10 remaps; validate explicit material assignments and source-bound projections, no manual duplicate material fields.
3. M03-R3: inspect native run 48756599679; 12 real meshes across 4 families and 3 densities, 8 physical load/constraint transfers, 4 equilibrium checks and 2 frozen WRC benchmarks. Reuse existing coupled shell FE route where applicable; no invented solid solver or end-cap assumptions. Establish actual physical coupling/solver application rather than merely export.
4. M04-R3: 2/5/10 attachment layouts, 12 measurements, 12 actual probe points, 10 comparisons and revision-bound CSV; prefer existing drawing/map engine.
5. M05-R3: 25/100/500 feature nodes, 60 edits, 24 browser journeys, 5 cancellation/recovery cases; measure native latency and memory, optimize measured bottlenecks.

Status IN_PROGRESS; PR66 draft unmerged; PR65 unchanged. All five workstreams advanced, not complete.
