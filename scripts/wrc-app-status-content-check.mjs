/**
 * Checks the "Status & roadmap" tab content (src/app/status/status-content.js):
 *  - every entry has its required fields, a unique id and a known severity, size or state;
 *  - facts the page states match their sources: the tabulated γ rows, the KNOWN-check count in
 *    scripts/known-upstream-failures.json, and the PV Elite WRC 297 ratios recorded in docs;
 *  - the universal canvas is "partial" (steps A1–A6: the sketch, several attachments, moving them on an
 *    unrolled view, warnings on the layout, loads in global axes, a 3-D preview) and the page does not claim
 *    more: sizes and loads are typed, the spacing rule is the app's and only a warning, and the global-axes
 *    conversion is checked against one CAESAR II case only.
 * The file name contains "wrc" so check:all picks it up.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  DECISIONS_MADE, KNOWN_ISSUES, OPEN_DECISIONS, PLANNED_IMPROVEMENTS, ROADMAP, SEVERITIES, STATUS_STATES, STATUS_TODAY,
  STATUS_UPDATED, STATUS_VISION,
} from '../src/app/status/status-content.js';
import { BENCHMARKS } from '../src/app/status/benchmarks.js';
import { DEFAULT_CASE, WRC_COORDINATES, WRC_GAMMA_GRID } from '../src/app/wrc/wrc-calc.js';
import { NOZZLE_FE_DEFAULTS } from '../src/app/lafea/nozzle-shell.js';

const text = (value) => typeof value === 'string' && value.trim().length > 0;
const unique = (ids, label) => assert.equal(new Set(ids).size, ids.length, `${label}: duplicate id`);

assert.match(STATUS_UPDATED, /^\d{4}-\d{2}-\d{2}$/u);
assert.ok(text(STATUS_VISION.summary));
assert.deepEqual(STATUS_VISION.pillars.map((p) => p.id), ['CANVAS', 'SOLVER', 'FE']);

for (const row of STATUS_TODAY) {
  assert.ok(text(row.area) && text(row.text), JSON.stringify(row));
  assert.ok(row.state in STATUS_STATES, `${row.area}: unknown state ${row.state}`);
}
const canvas = STATUS_TODAY.find((r) => r.area === 'Universal canvas');
assert.equal(canvas?.state, 'PARTIAL');
assert.match(canvas.text, /A1/u);
assert.match(canvas.text, /A3: attachments are moved on an unrolled view/u, 'the canvas row says attachments can be moved on the drawing');
assert.match(canvas.text, /S1 and S2: sizes can also be changed on the sketch\. Double-click a dimension/u, 'steps S1 and S2: sizes on the sketch');
assert.match(canvas.text, /it goes into the same form box, with the same units and checks/u, 'the sketch edits the form, nothing else');
assert.match(canvas.text, /Loads are still typed in the form/u, 'and does not claim more than sizes');
assert.match(canvas.text, /Step K2: Undo and Redo \(Ctrl\+Z, Ctrl\+Y\) for every change to the inputs.*selecting is not a change\. The steps are kept for this visit only\./u, 'step K2: undo and redo, inputs only, not saved');
assert.match(canvas.text, /A6: a 3-D preview of the vessel, view only/u, 'the 3-D preview is done and only a view');
assert.match(canvas.text, /A4: warnings on the layout/u, 'A4 is done');
assert.match(canvas.text, /2\.5·√\(Rm·T\)[^.]*amber\. The spacing rule is the app's \(WRC 537 has none\); it is a warning only/u,
  'the spacing rule is named, is not claimed for WRC 537, and is only a warning');
assert.match(canvas.text, /A5: a load case can be entered in global axes/u, 'A5 is done');
assert.match(canvas.text, /CAESAR II with Y up by default; the vertical axis, the shell axis and the 0° direction are settings/u, 'decision 10: CAESAR II, Y up, configurable');
assert.match(canvas.text, /other orientations have not been checked against a piping program/u, 'the page does not claim more checking than the one CAESAR II case');
assert.doesNotMatch(canvas.text, /Still to come/u, 'nothing of stage A is listed as to come');
assert.match(canvas.text, /B1: one report for the whole vessel/u, 'stage B1 is done');
assert.match(canvas.text, /B2: each attachment's method and why/u, 'stage B2 is done');
assert.match(canvas.text, /FE only for a lug WRC 537 refuses only for limits the shell FE model has not got/u, 'FE only is named for what it is');
assert.match(canvas.text, /B3: a stress map on the unrolled shell, labelled as the app's estimate, not WRC 537/u, 'B3 is done and not claimed as WRC 537');
assert.match(canvas.text, /where zones meet it shows the larger, never the sum/u, 'and nothing is combined');
assert.ok(!OPEN_DECISIONS.some((d) => /B3/u.test(d)), 'the stress-map question is no longer open');
assert.match(canvas.text, /B4: point at the shell \(or tap it\) to read the estimate there/u, 'B4 is done');
assert.match(canvas.text, /where two attachments' zones overlap the map is hatched and the pair is listed, as WRC 537 does not cover it/u, 'overlaps named as outside WRC 537');
assert.ok(DECISIONS_MADE.some((d) => /stage B3 shows a stress map/u.test(d)), 'and is recorded as made');
assert.ok(DECISIONS_MADE.some((d) => /starts with B1/u.test(d)), 'and B1 recorded as started');
assert.ok(!OPEN_DECISIONS.some((d) => /spacing|vessel axes/iu.test(d)), 'the spacing and axes decisions are no longer open');
assert.ok(DECISIONS_MADE.some((d) => /2\.5·√\(Rm·T\)/u.test(d)), 'the spacing decision is recorded as made');
assert.ok(DECISIONS_MADE.some((d) => /CAESAR II's axes, Y up, by default, and the axes are configurable/u.test(d)), 'and the axes decision');

unique(KNOWN_ISSUES.map((i) => i.id), 'known issues');
for (const item of KNOWN_ISSUES) {
  assert.match(item.id, /^KI-\d{2}$/u);
  assert.ok(item.severity in SEVERITIES, `${item.id}: severity ${item.severity}`);
  for (const key of ['area', 'title', 'what', 'workaround', 'status']) assert.ok(text(item[key]), `${item.id}: ${key} missing`);
}
assert.ok(KNOWN_ISSUES.some((i) => i.severity === 'HIGH'));

unique(PLANNED_IMPROVEMENTS.map((p) => p.id), 'planned');
for (const item of PLANNED_IMPROVEMENTS) {
  assert.match(item.id, /^PL-\d{2}$/u);
  assert.ok(['S', 'M', 'L'].includes(item.size), `${item.id}: size ${item.size}`);
  assert.ok(text(item.title) && text(item.why) && text(item.needs), item.id);
  assert.ok(item.items.length > 0 && item.items.every(text), `${item.id}: items`);
}

unique(ROADMAP.map((s) => s.id), 'roadmap');
assert.deepEqual(ROADMAP.map((s) => s.id), ['A', 'B', 'C', 'D']);
for (const item of ROADMAP) {
  assert.ok(['S', 'M', 'L'].includes(item.size));
  assert.ok(text(item.title) && text(item.goal) && text(item.note), item.id);
  assert.ok(item.items.length >= 3 && item.items.every(text), `stage ${item.id}: items`);
}
assert.match(ROADMAP[0].title, /canvas/iu);
assert.ok(OPEN_DECISIONS.length > 0 && OPEN_DECISIONS.every(text));
// PL-07: the page states the γ sweep's findings as scripts/wrc-gamma-sweep-check.mjs freezes them. Decision 12
// (2026-11-29): linear γ stays the default, and the calculator's default says so.
const pl07 = PLANNED_IMPROVEMENTS.find((p) => p.id === 'PL-07');
assert.match(pl07.why, /linear in γ, the default, was never below the FE trend \(conservative\) but up to 15% above it \(β 0\.3, ML, γ 30–40\); log γ stayed within 8\.1%\. All 45 points tested/u);
// PL-08 step 1: the nozzle FE model uses IC(0) by default; KI-13 stays open for the continuum stall.
const pl08 = PLANNED_IMPROVEMENTS.find((p) => p.id === 'PL-08');
assert.match(pl08.why, /Step 1 is done \(2026-11-30\)/u);
assert.equal(NOZZLE_FE_DEFAULTS.preconditioner, 'IC0', 'PL-08: the WRC FE cross-check solves with IC(0)');
// PL-08 step 2: KI-13 fixed for the cantilever, and the page does not claim the thick-cylinder check passes.
const ki13 = KNOWN_ISSUES.find((i) => i.id === 'KI-13');
assert.match(ki13.status, /^Fixed 2026-11-30 \(PL-08 step 2\)/u);
assert.match(ki13.status, /thick cylinder now solves too, but its check stops/u);
const knownNames = JSON.parse(readFileSync(new URL('./known-upstream-failures.json', import.meta.url))).scripts.map((k) => k.name);
assert.ok(!knownNames.includes('lafea-bucket-01-cantilever-check.mjs'), 'the cantilever check runs in check:all again');
assert.ok(knownNames.includes('lafea-plane-strain-bbar-lame-check.mjs'), 'the thick-cylinder check is still known');
assert.match(pl08.why, /Step 2 is done \(2026-11-30\)/u);
// Phase 6 (PL-10): the project file, report and CSV are done; decision 13 recorded; KI-18 eased, not closed.
const pl10 = PLANNED_IMPROVEMENTS.find((p) => p.id === 'PL-10');
assert.match(pl10.why, /Done 2026-11-30 \(Phase 6\)/u);
assert.equal(pl10.items.every((item) => item.startsWith('Done: ')), true);
assert.ok(DECISIONS_MADE.some((d) => /^2026-11-30: Phase 6 \(PL-10\) started on your go-ahead, with decision 13/u.test(d)), 'decision 13 recorded');
assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-18').status, /^Eased 2026-11-30 \(PL-10\)/u);
// Phase 7.1: decision 14 recorded; the FE cross-check runs for every attachment, with no empirical change.
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-03: Phase 7 \(stage C, first half\) uses one FE model per attachment \(decision 14\)/u.test(d)), 'decision 14 recorded');
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-04: step 7.4, the Benchmarks section/u.test(d)), 'step 7.4 go-ahead recorded');
// Phase 8.1 (PL-09): "Certify Kt" is done; KI-14 is eased, not closed (Kt is certified only where its study passes).
assert.match(PLANNED_IMPROVEMENTS.find((p) => p.id === 'PL-09').why, /Done 2026-12-04 \(step 8\.1\)/u);
assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-14').status, /^Eased 2026-12-04 \(PL-09, step 8\.1\)/u);
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-04: step 8\.1 \(PL-09\), "Certify Kt"/u.test(d)), 'step 8.1 choice recorded');
assert.match(STATUS_TODAY.find((t) => t.area === 'LAFEA plate form').text, /Certify Kt/u);
// Phase 8.3 (decision 15): plane strain in the plate form; KI-12 eased, not closed.
assert.match(STATUS_TODAY.find((t) => t.area === 'LAFEA plate form').text, /plane stress or plane strain \(with σz\)/u);
assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-12').status, /^Eased 2026-12-05 \(step 8\.3, decision 15\)/u);
assert.equal(/Plane stress only/u.test(KNOWN_ISSUES.find((i) => i.id === 'KI-12').what), false, 'KI-12 no longer says plane stress only');
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-05: decision 15, the plate form's shapes: plane strain first/u.test(d)), 'decision 15 recorded');
// Step E1 (decision 16): spheres and heads from WRC 537 section 3; KI-03 eased, not closed.
assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-03').status, /Eased 2026-12-05 \(step E1, decision 16\)/u);
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-05: decision 16, the empirical module leans on the bulletin, not on FE/u.test(d)), 'decision 16 recorded');
assert.ok(OPEN_DECISIONS.some((d) => /Sphere benchmark \(step E1\)/u.test(d)), 'the sphere benchmark is asked for');
// The sphere request exists and the open question, KI-03 and the request list the same cases.
{
  const doc = readFileSync(new URL('../docs/SPHERE-BENCHMARK-REQUEST.md', import.meta.url), 'utf8');
  const cases = JSON.parse(readFileSync(new URL('../validation/emp1/sphere-benchmark-request/sphere-benchmark-cases-v1.json', import.meta.url), 'utf8')).cases;
  const ask = OPEN_DECISIONS.find((d) => /Sphere benchmark \(step E1\)/u.test(d));
  assert.ok(ask.includes(`the ${cases.length} cases in docs/SPHERE-BENCHMARK-REQUEST.md`), 'the open question points at the request');
  for (const c of cases) assert.ok(doc.includes(`| ${c.caseId} |`), `the request lists ${c.caseId}`);
  assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-03').status, /3 cases requested 2026-12-07 in docs\/SPHERE-BENCHMARK-REQUEST\.md/u);
  assert.ok(DECISIONS_MADE.some((d) => d.startsWith('2026-12-07: the sphere benchmark request')), 'the request is recorded');
}
assert.match(STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator').text, /Step E1: spheres and heads/u);
// Step E2: the pressure stress choice; KI-05 eased, not closed (the opening-edge stress is still open).
{
  const { DEFAULT_CASE: dc, WRC_PRESSURE_METHODS: methods } = await import('../src/app/wrc/wrc-calc.js');
  assert.equal(dc.pressureStressMethod, 'THIN', 'the status page says thin shell is the default');
  assert.ok(methods.LAME, 'the Lamé choice exists');
  const ki05 = KNOWN_ISSUES.find((i) => i.id === 'KI-05');
  assert.match(ki05.status, /^Eased 2026-12-06 \(step E2\)/u);
  assert.match(ki05.what, /opening edge \(WRC 368 or FE\) is not included/u);
  assert.match(STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator').text, /thick-wall Lamé stress at each surface, step E2/u);
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-06: step E2, the pressure stress/u.test(d)), 'step E2 choice recorded');
}
// Step E5 (decision 20): an optional hold at a curve's last plotted point, off by default.
{
  const { DEFAULT_CASE: dc, WRC_CURVE_END: modes } = await import('../src/app/wrc/wrc-calc.js');
  assert.equal(dc.curveEnd, 'REFUSE', 'the status page says the hold is off by default');
  assert.deepEqual(Object.keys(modes), ['REFUSE', 'HOLD']);
  assert.match(STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator').text, /an optional hold at the last plotted point of a curve \(off by default; step E5\)/u);
  assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-03').status, /Step E5 \(2026-12-07, decision 20\)/u);
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-07: step E5, an optional hold at the last plotted point of a curve \(decision 20\)/u.test(d)), 'step E5 recorded');
}
// Step E4 (decision 19): allowables by load type; no type keeps the old rule.
{
  const { DEFAULT_CASE: dc, WRC_LOAD_TYPES: types } = await import('../src/app/wrc/wrc-calc.js');
  assert.equal(dc.occasionalFactor, 1, 'the status page says k = 1 unless typed');
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-29: the WRC 537 calculator takes an occasional factor k of 1 unless another is typed/u.test(d)), 'and is recorded as made');
  assert.deepEqual(Object.keys(types), ['', 'SUSTAINED', 'OCCASIONAL', 'OPERATING']);
  assert.match(STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator').text, /a load type per case \(sustained, occasional, operating; step E4\)/u);
  assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-08').what, /limits set by a load type per case \(step E4\)/u);
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-06: step E4, allowables by load type \(decision 19\)/u.test(d)), 'step E4 recorded');
}
// Step E3 (decision 18): Kn and Kb from WRC 537 Appendix B; typed values stay the default.
{
  const { DEFAULT_CASE: dc, WRC_SCF_METHODS: methods } = await import('../src/app/wrc/wrc-calc.js');
  assert.equal(dc.scfMethod, 'TYPED', 'the status page says typed values are the default');
  assert.ok(methods.APPENDIX_B, 'the Appendix B choice exists');
  assert.match(STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator').text, /from the fillet radius by WRC 537 Appendix B \(step E3\)/u);
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-06: step E3, Kn and Kb from WRC 537 Appendix B \(decision 18\)/u.test(d)), 'step E3 recorded');
}
{
  const { PLANE_STRAIN_MAX_POISSON } = await import('../src/app/lafea/lafea-plate.js');
  assert.match(KNOWN_ISSUES.find((i) => i.id === 'KI-12').status, new RegExp(`ν below ${PLANE_STRAIN_MAX_POISSON}`, 'u'), 'the ν limit the page states is the one the form uses');
}
// Phase 8.2: the distorted-Q8 finding is diagnosed and reclassified with evidence; the check stays KNOWN.
assert.match(ki13.status, /Step 8\.2 \(2026-12-05\) diagnosed that finding/u);
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-05: step 8\.2, the distorted-Q8 finding is reclassified with evidence/u.test(d)), 'step 8.2 choice recorded');
const lameKnown = JSON.parse(readFileSync(new URL('./known-upstream-failures.json', import.meta.url))).scripts
  .find((k) => k.name === 'lafea-plane-strain-bbar-lame-check.mjs');
assert.match(lameKnown.reason, /Step 8\.2 \(2026-12-05\) diagnosed it as pre-asymptotic/u);
assert.ok(existsSync(new URL('./lafea-q8-distortion-diagnosis.mjs', import.meta.url)), 'the 8.2 diagnosis script the reason names exists');
// Phase 7.4: the Benchmarks section exists, and the page points to it.
assert.equal(BENCHMARKS.length, 6, 'six benchmark cards (the sphere card added with its benchmark request)');
assert.ok(KNOWN_ISSUES.find((i) => i.id === 'KI-01').status.includes('Benchmarks section'), 'KI-01 points to the Benchmarks section');
assert.ok(ROADMAP.find((s) => s.id === 'C').items.some((t) => t.includes('done: the Benchmarks section, step 7.4')), 'stage C: benchmark library done');
assert.match(STATUS_TODAY.find((t) => t.area === 'Shell-FE cross-check').text, /for every attachment and load case on the vessel.*no WRC 537 number changes/u);
assert.match(STATUS_TODAY.find((t) => t.area === 'Shell-FE cross-check').text, /Step 7\.2: the FE stress field can be drawn on the unrolled shell next to the estimate, on the same colours.*the probe reads both/u);
assert.match(STATUS_TODAY.find((t) => t.area === 'Shell-FE cross-check').text, /Step 7\.3: the vessel report and the project report carry the FE comparison for every attachment as a chapter of its own, with the FE model's limits stated on the page/u);
const { PROJECT_SCHEMA } = await import('../src/app/project/project-file.js');
assert.equal(PROJECT_SCHEMA, 'lafea-emp-app/project/v1', 'the project file the page describes exists');
assert.ok(!OPEN_DECISIONS.some((d) => /PL-07/u.test(d)), 'decision 12 is made, not open');
assert.ok(DECISIONS_MADE.some((d) => /^2026-11-29: interpolated γ \(PL-07, decision 12\): linear in γ stays the default, with log γ selectable\./u.test(d)), 'decision 12 recorded');
assert.equal(DEFAULT_CASE.coordinate, 'LINEAR_GAMMA', 'decision 12: the calculator defaults to linear γ');
assert.ok('LOG_GAMMA' in WRC_COORDINATES, 'decision 12: log γ stays selectable');
assert.ok(DECISIONS_MADE.length > 0 && DECISIONS_MADE.every((d) => /^\d{4}-\d{2}-\d{2}: /u.test(d)), 'decisions need a date');
// The owner's first production scope: cylindrical shells with nozzles, trunnions and lugs.
const stageA = ROADMAP.find((s) => s.id === 'A').items.join(' ');
for (const word of ['Cylindrical shell', 'nozzles', 'trunnions', 'lugs']) assert.ok(stageA.includes(word), `stage A must cover ${word}`);
// Shared drawing step K1 (decision 21): one drawing tool, two models; the forms stay.
assert.match(stageA, /One drawing tool for both the empirical solver and LAFEA .*each keeps its own model and its own file \(decisions 8 and 13\)/u, 'stage A: one tool, own models');
assert.doesNotMatch(stageA, /One saved model format read by both/u, 'stage A no longer promises a shared saved model');
assert.match(ROADMAP.find((s) => s.id === 'A').note, /The WRC form and the plate form stay/u, 'stage A: the forms stay');
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-08: the modelling tool spec \(decision 22\), approved as recommended.*Falsifiers by in-memory mutation; the core \(C0 to C3\) before the plate sketch/u.test(d)), 'decision 22 recorded');
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-08: the shared drawing tool \(decision 21\).*never saved; each engine keeps its own model and file \(decisions 8 and 13\)\. The FE model is drawn read-only from the WRC case\./u.test(d)), 'decision 21 recorded');

// Facts the page states, against their sources.
const ki01 = KNOWN_ISSUES.find((i) => i.id === 'KI-01');
assert.ok(ki01.what.includes(`γ = ${WRC_GAMMA_GRID.slice(0, -1).join(', ')} and ${WRC_GAMMA_GRID.at(-1)}`),
  `KI-01 must list the tabulated rows ${WRC_GAMMA_GRID.join(', ')}`);
const known = JSON.parse(readFileSync(new URL('./known-upstream-failures.json', import.meta.url))).scripts;
const ki19 = KNOWN_ISSUES.find((i) => i.id === 'KI-19');
assert.ok(ki19.what.includes(`${known.length} checks`), `KI-19 must state ${known.length} known checks`);
assert.equal(known.filter((k) => k.kind === 'SLOW').length, 2, 'KI-19 says two slow checks');
const audit = readFileSync(new URL('../docs/AUDIT-AND-ROADMAP.md', import.meta.url), 'utf8');
const ki03 = KNOWN_ISSUES.find((i) => i.id === 'KI-03');
for (const ratio of ['1.39', '1.78']) {
  assert.ok(ki03.what.includes(ratio) && audit.includes(ratio), `KI-03 ratio ${ratio} must match the audit`);
}

// The lug roadmap points at a benchmark request that exists and lists the same cases.
const pl02 = PLANNED_IMPROVEMENTS.find((p) => p.id === 'PL-02');
const requestDoc = readFileSync(new URL('../docs/LUG-BENCHMARK-REQUEST.md', import.meta.url), 'utf8');
assert.ok(pl02.needs.includes('docs/LUG-BENCHMARK-REQUEST.md'), 'PL-02 must point at the request');
const requestCases = JSON.parse(readFileSync(new URL('../validation/emp1/lug-benchmark-request/lug-benchmark-cases-v1.json', import.meta.url))).cases;
for (const c of requestCases) assert.ok(requestDoc.includes(`| ${c.caseId}`) && pl02.items[0].includes(c.caseId), `PL-02 and the request must both list ${c.caseId}`);
// Decision 23 (2026-12-11): the local stress modeller, on its own page.
assert.equal(STATUS_TODAY.find((t) => t.area === 'Local stress modeller')?.state, 'PARTIAL', 'the modeller is listed as partial');
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-11: the local stress modeller \(decision 23\)/u.test(d)), 'decision 23 recorded');
// Decision 24 (2026-12-15): the app is for the owner's own jobs; step L1 pastes a loads table.
{
  const { parseLoadsTable } = await import('../src/app/wrc/loads-paste.js');
  assert.equal(typeof parseLoadsTable, 'function', 'the paste the status page names exists');
  assert.match(STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator').text, /a table of loads for every attachment and load case pasted at once .* \(step L1\)/u);
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-15: decision 24, the app is for your own jobs/u.test(d)), 'decision 24 recorded');
}
// Decision 25 (2026-12-16): pipe shoes, in batches; the workbook stays private.
assert.ok(DECISIONS_MADE.some((d) => /^2026-12-16: decision 25, pipe shoes/u.test(d)), 'decision 25 recorded');
assert.ok(existsSync('docs/PIPE-SHOE-PLAN.md'), 'the plan decision 25 names exists');
// Step L2 (decision 24): allowable loads and what to change.
{
  const { scaleLimit, thicknessToPass } = await import('../src/app/wrc/allowable-loads.js');
  assert.equal(typeof scaleLimit, 'function', 'the allowable-loads search the status page names exists');
  assert.equal(typeof thicknessToPass, 'function', 'the thickness search the status page names exists');
  assert.match(STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator').text, /allowable loads: .* \(step L2\)/u);
}
// The tab 1 review (2026-12-26): multiplying loads, a new attachment's loads, the own wall's corrosion.
{
  const { scaleLoads } = await import('../src/app/wrc/loads-scale.js');
  const { addAttachment, vesselFromCase } = await import('../src/app/wrc/vessel-model.js');
  const { nozzleWall } = await import('../src/app/wrc/wrc-nozzle-wall.js');
  const { text } = STATUS_TODAY.find((t) => t.area === 'WRC 537 calculator');
  assert.match(text, /multiplied by one number, for one case or all, and a new attachment asks for its own loads \(2026-12-26\)/u);
  const v = vesselFromCase({});
  assert.equal(typeof scaleLoads(v, 2, 'VESSEL').vessel, 'object');
  assert.ok(Object.values(addAttachment(v).attachments[1].loadCases[0].loads).every((x) => x === ''), 'its loads are blank');
  assert.match(text, /own corrosion allowance: blank takes nothing off, and the check of that wall then says so/u);
  const wall = nozzleWall({ attachmentType: 'ROUND', attachmentOutsideDiameter: 219.1, attachmentThickness: 8.18, corrosionAllowance: 3, allowableS: 138, nozzleAllowable: 137.88 }, { P: 0, Vc: 0, Vl: 0, Mc: 1e6, Ml: 0, Mt: 0 });
  assert.ok(wall.t === 8.18 && wall.uncorroded.item.ratio > wall.item.ratio);
}
// Pipe trunnion (2026-12-19): the tab's facts match their sources.
{
  const row = STATUS_TODAY.find((t) => t.area === 'Pipe trunnion');
  assert.equal(row?.state, 'USABLE');
  const { TRUNNION_FE_MAX_RATIO, TRUNNION_FE_LIMITS } = await import('../src/app/trunnion/trunnion-fe.js');
  const { TRUNNION_HAND_LIMITS } = await import('../src/app/trunnion/trunnion-kellogg.js');
  assert.match(row.text, new RegExp(`up to ${TRUNNION_FE_MAX_RATIO} of the pipe`, 'u'));
  assert.match(row.text, /16 of 18 values within the 15 %/u, 'the EPRI result as scripts/wrc-pipe-trunnion-fe-check.mjs asserts it');
  assert.ok(readFileSync('scripts/wrc-pipe-trunnion-fe-check.mjs', 'utf8').includes("assert.equal(pass, 16, '16 of 18 within the pre-set 15 %')"));
  assert.ok(TRUNNION_FE_LIMITS.length > 0 && TRUNNION_HAND_LIMITS.length > 0, 'limits listed on the tab');
  assert.ok(existsSync('docs/PIPE-TRUNNION.md'), 'the record the status page names exists');
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-19: pipe trunnions/u.test(d)), 'the go-ahead recorded');
}
// Bare pipe on a bearing (2026-12-19): the tab's facts match their sources.
{
  const row = STATUS_TODAY.find((t) => t.area === 'Bare pipe on a bearing');
  assert.equal(row?.state, 'USABLE');
  const { BARE_PIPE_FE_LIMITS } = await import('../src/app/barepipe/barepipe-fe.js');
  const { BARE_PIPE_HAND_LIMITS, ringConstant } = await import('../src/app/barepipe/barepipe-hand.js');
  const { DEFAULT_BARE_PIPE_CASE, runBarePipeCase } = await import('../src/app/barepipe/barepipe-case.js');
  const run = runBarePipeCase(DEFAULT_BARE_PIPE_CASE);
  assert.match(row.text, new RegExp(`${ringConstant(0.3).toFixed(4)} at ν 0.3`, 'u'));
  assert.ok(row.text.includes(`gives ${run.shell.governing.intensity.toFixed(1)} MPa against the workbook's ${run.hand.S.toFixed(1)}`), 'the example as the tab computes it');
  const fe = readFileSync('scripts/wrc-bare-pipe-fe-check.mjs', 'utf8');
  for (const [said, frozen] of [['−1.3 %', "frozen(out[2].b, -0.0125"], ['−0.8 %', "frozen(e, -0.0079"], ['−0.2 %', "frozen(bx, -0.0024"]]) {
    assert.ok(row.text.includes(said) && fe.includes(frozen), `the FE result ${said} as scripts/wrc-bare-pipe-fe-check.mjs freezes it`);
  }
  assert.ok(BARE_PIPE_FE_LIMITS.length > 0 && BARE_PIPE_HAND_LIMITS.length > 0, 'limits listed on the tab');
  assert.ok(existsSync('docs/BARE-PIPE.md'), 'the record the status page names exists');
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-19: bare pipe on a bearing/u.test(d)), 'the go-ahead recorded');
}
// Vessel skirt (2026-12-20): the tab's facts match their sources.
{
  const row = STATUS_TODAY.find((t) => t.area === 'Vessel skirt');
  assert.equal(row?.state, 'USABLE');
  const { SKIRT_HAND_LIMITS, FIN_CHART_CONSTANT, workbookSkirt, toC } = await import('../src/app/skirt/skirt-hand.js');
  const { SKIRT_FE_LIMITS } = await import('../src/app/skirt/skirt-fe.js');
  const wb = workbookSkirt({ ambientC: 25, topC: 80, K: 1, heightMm: 3250, thicknessMm: 18, expansion: { table: [[toC(70), 0], [toC(100), 0.23 / 1200]] } });
  assert.ok(row.text.includes(`T' ${wb.meanC.toFixed(1)} °C, growth ${wb.growthMm.toFixed(4)} mm`), 'the sample as the hand check computes it');
  assert.ok(row.text.includes(`mh = ${FIN_CHART_CONSTANT}·K·h/√t`), 'the fin constant');
  const fe = readFileSync('scripts/wrc-skirt-fe-check.mjs', 'utf8');
  for (const [said, frozen] of [['3.5 % against 3 %', "frozen(r.radialPeak, 0.0348"], ['20.8 MPa', "frozen(l1.sections[0].axial.bending, 20.8132"]]) {
    assert.ok(row.text.includes(said) && fe.includes(frozen), `the FE result ${said} as scripts/wrc-skirt-fe-check.mjs freezes it`);
  }
  assert.ok(SKIRT_FE_LIMITS.length > 0 && SKIRT_HAND_LIMITS.length > 0, 'limits listed on the tab');
  assert.ok(existsSync('docs/SKIRT.md'), 'the record the status page names exists');
  assert.ok(DECISIONS_MADE.some((d) => /^2026-12-20: vessel skirt/u.test(d)), 'the go-ahead recorded');
}
console.log(`app status content: ${KNOWN_ISSUES.length} known issues, ${PLANNED_IMPROVEMENTS.length} planned improvements, `
  + `${ROADMAP.length} roadmap stages, ${OPEN_DECISIONS.length} open decisions; facts match their sources. PASS`);
