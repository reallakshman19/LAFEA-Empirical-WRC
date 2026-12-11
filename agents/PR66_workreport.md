# 0. PR Mission Control

| Field | Value |
|---|---|
| Mission | M01–M05: parametric local stress modelling, engineering intent, solver interoperability and scale |
| Source task | Owner approved all five tasks, 2026-12-11 |
| PR | #66, draft, unmerged |
| Branch | work/m01-m05-local-stress |
| Base | PR65 feat/modeller-layout @ fa2587839b1c6a64027c679581de6a2a0a575633 |
| Latest production HEAD | aee3a5fa95865905fac32bb2f90cb11984913035 (subsequent report-only commit) |
| Current stage | 2 — PR metadata reconciled; production implementation in progress |
| Last completed stage | 1 — initialized pending work report and branch |
| Engineering status | IN_PROGRESS; partial implementation, isolated validation |
| Exact next action | Verify CI, finish M01/M02 and execute native integration cases |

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
Exact production blobs copied and checked with git hash-object: modeller-handoff.js da3a465214ac68dbd086f00a0257ead7ee6eb9d1; solver-intent.js 2abf2c3de302165c55aded4bfdf040f12d2f541c; mesh-size-advisory.js 8284f1e13e683f691c7c9105f5e3d9fa35cd1ceb. Node Web Storage used, no mocked storage. Baseline passed. CF1 consumed case replay, CF2 free support counted restrained, CF3 outer region pressure accepted, GF1 wrong local sizing formula, GF2 stale region accepted: 5/5 mutations killed in isolated tests. This does not certify browser/native workflows. CI still in progress when checked; native diagnostic skipped.

# 5. Next three consolidated tasks
1. Finish M01/M02: 4 templates, 48 source-verified catalogue entries, 7 geometry families, 12 restraint cases and 10 edit/remap cases. Reuse linked graph instead of rebuilding it.
2. Finish M03: 12 native meshes, 8 transfer cases, 4 independent equilibrium checks; preserve 2 empirical values. Actual coupling/load application is preferable to metadata-only groups.
3. Finish M04/M05: 3 multi-attachment configurations, 12 measurements, 12 probes, 10 comparisons, 60 edits at 25/100/500 nodes, 24 browser journeys and 5 cancellation cases. Profile before optimization.

No merge without explicit owner approval. No completion claim for the five tasks.
