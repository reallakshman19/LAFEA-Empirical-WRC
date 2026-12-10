# LS01–LS02-C work report — PR #59
## 0. PR Mission Control
| Item | Value |
|---|---|
| Mission | Native local stress geometry workspace |
| Source task | Owner-approved R05; local stress only |
| PR | #59 — draft |
| Branch | feat/ls01-local-stress-modeller |
| Base | c2d26d30d3639401b33374925a6a042303350f65 |
| Current HEAD | LS02-C2-R1 periodic section correction; parent bfa405f57cfd433d9666048988d1570438c0db90 |
| PR status | Open, unmerged |
| Current stage | 10 — corrective periodic elbow section |
| Last completed stage | 8 — extrados placement browser verified; stage 9 runtime failed |
| Engineering status | Weld footprint and trace runtime contradicted; periodic section correction implemented, exact-head verification pending |
| Validation status | Parent Node pass; Chromium 66 clean, 2 failed, 1 flaky. 1145 isolated assertions, 90 new seam cases, 5 specific mutations detected; new CI pending |
| Verification limitation | Full local checkout/build and Chromium not executed in this agent; existing CI will verify candidate |
| Exact next action | Inspect exact-head real weld results; if seam hypothesis disproved, inspect actual face/edge segmentation before LS04-A load bridge |
### Handover in 60 seconds
Stage 9 CI 48472308618: Node success; Chromium 66 clean, two deterministic failures (area 56.67287233581972 vs >=113.08733552923255; trace 60.56752671930301 vs >62.821853071795864) and one navigation flake. Source finding: pinned Replicad drawCircle generates two semicircular arcs; plausible half-footprint boundary segmentation, not yet proven root cause. Stage 10 replaces elbow profile with a single periodic circle edge and rephases trim-envelope seam opposite stored attachment azimuth. Physical geometry unchanged by seam phase; existing full-footprint bounds retained and labels/raw metrics added. 1145 isolated assertions, 90 independent seam cases, five mutations detected. New browser runtime pending. No structural load or solver claim. No merge.
## 1. Mission and engineering intent
Support arbitrary local stress geometry with native construction commands; no global pipe network. Preserve engineering inputs, exact units and association integrity. New code composes source definitions and derives display meshes, not vice versa. Do not misrepresent the analytic source definitions as a general BRep kernel. No mock solver, no merge, no added release gates. Current standalone JSON document is separate from existing vessel/plate project; explicit integration planned.
## 2. Mission status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Baseline source inspection | P0 | DONE | 1 | package.json, main.js, CI, AGENT-HANDOVER |
| Immutable parametric graph | P0 | VALIDATED | 2 | 23 assertions at 00010603a738ca46039782cc930862867099c683 |
| Independent volume checks | P0 | VALIDATED | 2 | straight pipe, elbow, sphere |
| Incremental evaluation | P0 | VALIDATED | 2 | 10,000 feature graph; one independent edit computes one operation |
| 3 critical + 2 general mutations | P0 | VALIDATED | 2 | five killed on exact fetched core source |
| Native canvas | P0 | VALIDATED | 3 | LS01-B 63 clean and 1 flaky; unexpected reload lost unsaved model; LS02-A requires retest |
| Feature create/edit/delete, undo/redo, JSON | P0 | IMPLEMENTED | 2 | core tested; browser pending |
| Build/lint/full regression | P0 | IN_PROGRESS | 3 | Previous lint/build/isolation/bundle passed; 62 old browser pass / 2 new fail; new head pending |
| OCCT BRep worker (3 hosts) | P0 | VALIDATED | 3 | LS01-B kernel comparisons passed, pipe scenario on retry |
| Worker revision protocol | P0 | VALIDATED | 3 | 16 assertions, five source mutations killed |
| Unexpected navigation recovery | P0 | IMPLEMENTED | 6 | Same-tab committed edit recovery implemented; unexpected navigation cause unconfirmed; actual test pending |
| Generic solid feature operations | P0 | IMPLEMENTED | 4 | 9 new operations, 36 pure assertions, 5 mutations killed |
| Actual OCCT operation matrix | P0 | VALIDATED | 4 | 30 browser mass/centroid cases passed on retry; cut UI passed |
| Native surface placement | P0 | IMPLEMENTED | 5 | 30 frames, 644 assertions, 5 mutations detected |
| Curved attachments and bore composition | P0 | VALIDATED | 5 | Exact LS02-B run 48455494481 e2e: both new cases clean; overall 67 clean, 1 flaky |
| Native semantic region references | P0 | IMPLEMENTED | 6 | Supported native and subtract lineage; actual BRep resolution pending |
| Tab committed-edit recovery | P0 | IMPLEMENTED | 6 | 100 codec round trips; Chromium reload test pending |
| Rigid-transform region identity | P0 | IMPLEMENTED | 7 | 30 analytical cases; real BRep browser pending |
| Named elbow extrados placement | P0 | IMPLEMENTED | 8 | 36 independent radial reference cases; BRep/inspector test pending |
| General topology history | P0 | DEFERRED | 7 | Arbitrary Boolean/attachment weld regions not supported |
| Local FE | P0 | DEFERRED | 2 | LS04/05 |
## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| DEC-001 | Decision | P0 | ACCEPTED | Independent modeller entry; preserve legacy sketch | Yes |
| DEC-002 | Decision | P0 | ACCEPTED | Local stress only | Yes |
| DEC-003 | Decision | P0 | ACCEPTED | Exact analytic sources first; no substitute BRep kernel | Yes |
| DEC-004 | Decision | P1 | ACCEPTED | Separate JSON initially; existing project untouched | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | OCCT integrated; runtime and persistent topology pending | Yes / later |
| RISK-002 | Risk | P1 | INVESTIGATING | Container DNS inaccessible; CI supplies full build/browser | Yes |
| RISK-003 | Risk | P0 | DEFERRED | General local FE not validated | LS04/05 |
| DEBT-001 | Debt | P1 | ACCEPTED | History stores immutable feature snapshots; migrate to deltas for large docs | LS01-B |
| DEBT-002 | Debt | P1 | ACCEPTED | Analytic preview synchronous; BRep off-thread; mesh copies not yet optimized | Later |
| ISS-001 | Defect | P1 | IMPLEMENTED | Arc surface and cap winding corrected before CI | Yes |
| ISS-002 | Defect | P1 | IMPLEMENTED | Invalid viewport settings retain last valid configurable value | Yes |
| IMP-001 | Improvement | P1 | DEFERRED | True topology/picking, coordinate transforms, sections, arbitrary profiles | LS01-B/LS02 |
| ISS-003 | Defect | P0 | IMPLEMENTED | Section/Path accessible names, two e2e timeouts at prior head; explicit label fix, retest pending | Yes |
| DEC-005 | Decision | P0 | ACCEPTED | Replicad 0.23.1 and replicad-opencascadejs 0.23.0 pinned; upstream v0.23.1 API inspected | Yes |
| RISK-004 | Risk | P1 | INVESTIGATING | Lock integrity metadata from BREPcode public lock; npm ci must verify; OCCT redistribution compliance review before publish | Yes |
| DEC-006 | Decision | P0 | ACCEPTED | Shallow ID recipes, cache keyed by operand generations, clone before consuming transforms | Yes |
| DEC-007 | Decision | P0 | ACCEPTED | Trim cuts attachment only, preserves host display; generic subtract is separate | Yes |
| RISK-005 | Risk | P0 | INVESTIGATING | Boolean mass bounds are not manifold validity or weld connectivity; actual kernel tests pending | Yes |
| DEBT-003 | Debt | P1 | ACCEPTED | Intermediate mesh generation and copies retained; optimize terminal tessellation after measurement | Later |
| ISS-004 | Defect | P0 | INVESTIGATING | Unsaved model lost after unexpected page navigation in dev browser run; likely dev reload, cause unconfirmed | Yes |
| DEC-008 | Decision | P0 | ACCEPTED | Exterior trim removes full host envelope from attachment only; bore penetration separate | Yes |
| RISK-006 | Risk | P0 | INVESTIGATING | Surface placement native untransformed hosts only; topology and weld connectivity pending | Yes |
| DEC-009 | Decision | P0 | ACCEPTED | Save region intent (target/root/family/role), never face hashes; limited native support matching | Yes |
| RISK-007 | Risk | P0 | INVESTIGATING | Surface sampling is not OCCT Generated/Modified history; coincident cutter support and arbitrary topology require stronger mapping | Yes / later |
| DEBT-004 | Debt | P1 | ACCEPTED | Session recovery saves committed document only; undo history and tab-close recovery pending | Later |
### Evidence
Core exact-head source verification: 23 assertions; independent pipe volume 2984513.0209103036 mm³, elbow 2812837.2543104673 mm³, sphere analytical check; 10,000 independent features then one edit computed 1. Critical mutations killed: ignore dependency version, incorrect arc length, incorrect bore. General: obsolete redo, lost restored revision. Executed in isolated JavaScript on fetched committed source with assertion adapter; actual repository Node harness and Playwright not yet run locally. Two e2e scenarios scheduled by existing CI. No actual browser screenshot or FE result claimed.
### Stage 2
Opened draft PR #59, rename PR_PENDING_workreport.md to this single report using atomic Git tree commit. Original 22 work package registry untouched; this is owner-directed R05 extension. No original frozen oracle/test changed. Next tasks: LS01-B exact BRep kernel + worker (3 native shape constructions, 3 analytic volume comparisons, 5 falsifiers), then LS02 (6 curved attachments, 30 topology/orientation cases, 5 falsifiers). Prioritize these over additional render features because actual intersections govern local stress.

### Stage 3 — LS01-B
Previous CI run 48450408533: lint/isolation/build/bundle/standalone passed; 62 existing browser cases passed; both modeller cases timed out on Section. Explicit control labels implemented. OCCT worker uses upstream pinned v0.23.1 API (https://github.com/sgenoud/replicad/tree/v0.23.1); no runtime CDN. Package integrity entries sourced from https://github.com/RandoTechNerd/BREPcode/blob/main/package-lock.json and must be verified by npm ci. Worker protocol test: 16 assertions and 3 critical + 2 general mutations killed in isolated JS on authored source. Real BRep volume results for pipe, elbow, sphere must come from Chromium CI; none claimed yet. No local install due DNS failure. No production merge. Next: exact-head CI repair, then LS02 reusable transformed features and attachment Boolean/trim with semantic references. No global piping.

### Stage 4A — LS02-A solid recipe checkpoint
Implemented shallow solid-operation recipes and operand-generation cache keys. 36 focused production-source assertions and 5 mutations detected in isolated JS module environments. Actual OCCT implementation and UI integration follow in same PR. No FE or global piping. Prior run 48452373343 was still running at start. No merge.

### Stage 4B — LS02-A integration
LS01-B Chromium job 148831575043 passed. Implemented three primitives and six composable operations. Production UI uses shared field registry, ordered ID dependencies and explicit construction-body visibility. Worker uses actual OCCT mass properties, separate operand ownership, conservative Boolean volume bounds and independent cache generations. 36 pure source assertions, three critical and two general mutations killed at 361950d; actual kernel tests added: 30 mass/centroid cases, one UI composition/undo/redo. Empty/failed solid produces diagnostic without invented geometry; inputs remain editable and saveable. No automatic placement, weld or FE claim. Next: LS02-A runtime verification, LS02-B surface coordinate and semantic region lineage. No merge.

### Stage 4B log reconciliation
Exact LS01-B job log 148831575043 shows 63 clean passes, one flaky pipe scenario passing on retry. First attempt saw navigation to modeller.html while OCCT was pending, followed by empty model status idle. This is not a clean regression pass; root cause is unconfirmed. Add same-tab durable document recovery and deterministic dev/production navigation tests before claiming robustness. New LS02-A integration head 8fe3485f9f56b35d0c71df2998ef6419f25926dc; CI 48453944834 was in progress at observation. This report-only successor requires checking the material head or identical source. No merge.

### Stage 5 — LS02-B
Native surface placement and exterior trim are generic operations, source + host references. Geometry frame is right-handed and radius-dependent; attachment local +Z outward before tilt and roll. 30 frame scenarios, 644 source assertions, three critical and two general mutations detected. Six real worker benchmark constructions with independent exterior signed-distance vertex oracle and preserved host volume checks are authored; not executed locally. These test external tube/plate geometry, not complete pressure nozzle penetrations or welds. Prior exact-head CI 48454111195 browser 65 clean, one flaky due unexpected navigation; Node pending. ISS-004 recovery unresolved. No global piping or merge.

### Stage 5B — engineering benchmark completion
Added two manually composed nozzle penetrations using the same surface-placement operation for the bore tool and generic subtract/intersect for pressure-wall opening. Check positive removed material and independent volume balance. Added actual trunnion property-editor workflow including elbow radius edit. No automatic nozzle macro or weld/FE claim. Six curved case tests, two opening cases and one UI workflow await CI. Next LS02-C prioritizes stable physical region references and same-tab recovery (100 transactions, 30 topology edits), then LS03 custom profile constraints and editable UI. Previous navigation defect unresolved.

### Stage 6 — LS02-C
Implemented native physical region references and same-tab recovery. 477 source assertions (30 semantic support scenarios, 100 edit/serialization/reopen cycles), three critical and two general mutations detected. Face descriptions in pure checks are analytical sample data, not a claim of runtime CAD validation. Actual native pipe pressure surface area and reload UI test authored. General topology tracking, exact cut-face lineage, actual weld boundaries, solver associations and full history persistence remain pending. Previous LS02-B CI still running at start. No merge. IR approval requested once PR passes 2000 lines. Next: verify native/cut region and recovery, then custom profiles/constraints.

### Stage 6B — runtime evidence reconciliation and stronger tests
LS02-B exact head 1c71e76 browser job 148842373199: six curved-host exterior constructions, two nozzle bore balances and trunnion radius edit passed clean. Overall 67 clean, one flaky (not a clean suite); Node pending at observation. LS02-C recovery preference persists per tab, explicit clear and new-model commands available; undo history not restored. Added actual subtract-descendant inner region area check and preference reload test. Improved invalid recovery schema mutation to use otherwise valid document. Re-executed 477 source assertions and all five mutations on authored source. PR exceeds 2,000 added lines; request owner approval to onboard independent reviewer using Common protocol. No merge. Region resolution uses sampled exact support points, not full topological history or arbitrary weld tracking; no local FE claim.

### Stage 7 — LS02-C1 rigid-transform region identity (R06 follow-on)
Owner directed proceed. Existing work report retained. Initial source finding: nativeLineage discarded translate and rotate, while resolveRegion classified points in the original host coordinate frame. ISS-005 (P0): pressure and restraint references become unresolved for otherwise rigidly transformed native bodies. Extend existing runtime lineage with shallow inverse-transform chain; subtraction preserves first-operand lineage. Point inverse uses axis, signed angle, pivot, and translation; supported scope is unchanged native analytic surfaces under rigid transforms, not general topology history. Existing region schema, old tests and solver paths unchanged. Source paths: engineering-regions.js, existing region recovery check/falsifiers, region e2e. 678 assertions passed in isolated JS execution of fetched actual modules with an assertion adapter, including original 100 recovery and 30 semantic cases and 30 new analytical transformed cases. Five targeted new mutations detected by specific assertion (wrong translation sign, rotation sense, pivot, chain retention, transformed subtract). Not the repository Node runner or OCCT execution. Browser test extends existing real pipe bore/cut workflow with rotation about nonzero pivot + translation, pressure area and end area, then reload. Exact-head CI pending. No full topology, weld, transformed-host placement, FE, or profile claims. Existing RISK-007 remains; do not conflate transformed surface support with weld connectivity. Next: actual runtime review; then LS02-C2 common weld seam/interface representation with independent geometry and connectivity reference. No merge.

### Stage 8 — LS02-C2-A explicit extrados placement (Owner correction)
Owner: trunnion on elbow/pipe bend must be on extrados, not intrados. Source confirms 0° = extrados, 180° = intrados; existing fixture already specified 0°, so no sign reversal of native frame is justified. ISS-006 / IMP-002: opaque numeric azimuth and exterior clearance checks did not independently distinguish sides. Added reusable named clock convention and selector only for native elbow hosts. Selector writes numeric azimuth, no duplicate schema or fixed defaults; other positions remain explicitly selectable for other assemblies. Isolated JS execution of fetched actual modules: 872 assertions, original 30 surface frames and 36 independent radial cases with 4 bend radii, 3 stations, 3 equivalent angles. Five targeted mutations detected by specific assertion; initial full-turn mutant produced a null dereference, corrected checker to assert missing label and retested. OCCT benchmark now asserts trunnion vertex radius > bend major radius; browser property editor selects explicit Extrados, checks numeric azimuth and centroid outside bend OD envelope before/after radius edit. Browser not run locally; full CI pending. Existing transformation changes retained. No new kernel, WRC or FE change, no merge. Next: inspect CI and actual runtime geometry, then LS02-C2-B explicit weld seam/connection readiness.

### Stage 9 — LS02-C2-B weld interface footprint and intent
Owner directed proceed; retain extrados trunnion. IMP-003 / RISK-008: geometry trim alone does not specify weld intent, body ownership, seam or load transfer. Add weld-interface feature with two body references, explicit external/penetrating intent, fillet/groove type, user size and tolerance. Reuse existing region worker and UI. Actual OCCT trimmed support face sampled by existing classifier; exact face area and outer-wire length measured via pinned Replicad v0.23.1 Face.outerWire (consumes cloned wrapper) and Wire.length. Native uncut host/direct trim lineage is required for footprint; subtract descendant with same root gives candidate only, not verified overlap. Split/ambiguous footprints unresolved; input stays editable. 781 isolated assertions including six analytic cases, five targeted mutations detected. Existing real curved benchmark expanded with external extrados weld and nozzle candidate, projected annulus and circumference bounds, existing property-editor workflow extended with weld selector. These are authored browser tests; no runtime pass claimed. No solid bead, weld strength, six-resultant transfer or FE connectivity asserted. Prior extrados exact head CI in progress. No new dependency or second kernel. Next exact-head runtime reconciliation, then LS04-A load/reference transformation and structural association with explicit solver limits. No merge.

### Stage 10 — LS02-C2-R1 runtime correction
ISS-007 (P0): exact parent bfa405f CI 48472308618 checks passed, e2e failed. Actual job 148899322340 logs show two repeatable failures across all three attempts: curved-host footprint area 56.67287233581972 against >=113.08733552923255, resized extrados trace 60.56752671930301 against >62.821853071795864; 66 clean, 1 flaky Boolean navigation. Root cause hypothesis supported by pinned Replicad v0.23.1 draw.ts: drawCircle constructs two sagitta semicircles, introducing two swept support patches and seams. The measured area is consistent with a half-annular patch. Actual first-divergence face topology still unobserved; do not claim confirmed root cause or validated fix. Replaced shared bend envelope with native makeCircle/assembleWire/Sketch.revolve using one periodic edge. For exterior trim of a surface-placed attachment, derive seam opposite the existing azimuth (no second stored geometry, no changed physical dimensions). Generic fallback retains native single circle phase for unplaced attachment. Existing host volumes and region tests retained. Existing benchmark area/trace bounds not loosened, now identify assembly and log actual metrics; resized UI now also checks area. 1145 isolated source assertions, 90 new independent seam-angle cases, three critical and two general mutations detected. Actual CAD execution pending new CI. General multi-patch weld boundary aggregation remains unresolved and cannot be inferred from seam change; if failures persist, instrument actual BRep face/edge evidence and correct rather than relax bounds. LS04-A six-resultant mapping postponed in this batch to address actual geometry correctness; no new artificial editing gate. No merge.
