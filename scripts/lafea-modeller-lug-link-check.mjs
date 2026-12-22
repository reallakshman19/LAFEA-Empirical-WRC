/**
 * Roadmap 2.1, "Open in modeller" for a lug on the WRC 537 tab (WRC 537 refuses many of them): exact both ways, and
 * solved by that tab's own FE. The page itself runs in e2e/lafea-modeller-lug-link.spec.js.
 *
 *  1. Tab → modeller → tab changes nothing: five shells, thin and square footprints, four angles, odd decimals; the
 *     model evaluates cleanly, stands above the shell with its foot below the curve, and nothing is listed as changed.
 *  2. A blank shell length or position is drawn as the FE takes it (8·Rm, half way) and comes back blank until edited.
 *  3. An edit in the modeller is the same lug on the tab, listed in plain words, the shared shell named as shared; loads,
 *     corrosion, pad, allowables and the other attachments never change. It goes back to the attachment it came from.
 *  4. Refusals in plain words, both ways.
 *  5. The modeller's FE input is the tab's, and so is every number solved from it (1e-9 relative; they are equal): a lug
 *     WRC 537 refuses, one it covers, one on a pad, one at γ = 5.
 *  6. A load case with no loads is named, never run; a case WRC 537 cannot read is refused with its reason.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDocument, createEvaluator } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';
import { lugChanges, lugIds, lugModel, mergeLug, readLug } from '../src/app/modeller/lug-link.js';
import { lugFePlan, lugFeView } from '../src/app/modeller/lug-link-fe.js';
import { MODELLER_SAMPLES } from '../src/app/modeller/samples.js';
import { shoeModel } from '../src/app/modeller/pipe-shoe-link.js';
import { trunnionModel } from '../src/app/modeller/trunnion-link.js';
import { crossCheckWrc537Rectangular } from '../src/app/lafea/lug-shell.js';
import { VESSEL_FE_OPTIONS, feReferenceFor } from '../src/app/wrc/vessel-fe.js';
import { EXAMPLE_VESSELS, normalizeVessel, vesselFromCase } from '../src/app/wrc/vessel-model.js';

const engine = createEvaluator(operations);
const loads = { P: -5000, Vc: 1000, Vl: -3000, Mc: 1000, Ml: -4000, Mt: 0 };
const make = (shell, lug, rest = {}) => vesselFromCase({
  shellType: 'CYLINDER', shellOutsideDiameter: shell[0], shellThickness: shell[1], cylinderLength: shell[2], attachmentType: 'RECTANGULAR', attachmentName: 'L1',
  attachmentLength: lug[0], attachmentWidth: lug[1], attachmentStation: lug[2], attachmentAngle: lug[3] ?? 0, corrosionAllowance: 0, padLength: '', padWidth: '', padThickness: '',
  loadCases: [{ name: 'Operating', loads }], ...rest,
});
const edit = (features, id, params) => features.map((f) => (f.id === id ? { ...f, params: { ...f.params, ...params } } : f));
const back = (v, features = lugModel(v).features) => mergeLug(v, readLug(features));

// 1. Tab → modeller → tab.
let trips = 0;
for (const [od, wall, length] of [[114.3, 6.02, 1000], [220, 20, 1234.567], [609.6, 9.53, 3000 + 1 / 3], [1500, 12, 4000], [3000, 10.1, 12000]]) {
  for (const [a, b] of [[0.9, 0.05], [0.2, 0.2], [0.123456789, 0.61]]) {
    for (const angle of [0, 90, 123.456, 359.9]) {
      for (const share of [0.5, 0.37]) {
        const v = make([od, wall, length], [a * od, b * od, share * length + 0.1, angle], { corrosionAllowance: 1 });
        const m = lugModel(v);
        const name = `${od} × ${wall}, lug ${a} × ${b}, ${angle}°, ${share}`;
        const e = engine.evaluate(createDocument(m.features, 0));
        assert.deepEqual([...e.diagnostics], [], `${name}: evaluates cleanly`);
        const f = new Map(m.features.map((x) => [x.id, x]));
        assert.deepEqual(f.get('pipe-section').params, { outerRadius: od / 2, thickness: wall }, `${name}: the tab's shell as built`);
        const p = f.get('lug-placed').params;
        assert.ok(-p.offset > od / 2 - Math.sqrt((od / 2) ** 2 - (b * od / 2) ** 2), `${name}: its foot is below the shell's curve all round`);
        assert.ok(f.get('lug-rectangle').params.depth + p.offset > 0, `${name}: it stands out of the shell`);
        assert.deepEqual([p.azimuth, p.inclination, p.roll], [v.attachments[0].attachmentAngle, 0, 0], name);
        assert.deepEqual(back(v), v, `${name}: the round trip is exact`);
        assert.deepEqual(lugChanges(v, back(v)), [], `${name}: nothing listed`);
        trips += 1;
      }
    }
  }
}

// 2. Blanks.
const blank = make([1500, 12, ''], [200, 100, ''], { corrosionAllowance: 2 });
const drawn = lugModel(blank);
assert.equal(drawn.lengthBlank, true);
assert.equal(drawn.features.find((f) => f.id === 'pipe-path').params.length, 8 * ((1500 - 10) / 2), '8·Rm of the corroded wall, as the FE takes it');
assert.deepEqual(back(blank), blank, 'both come back blank');
assert.deepEqual(lugChanges(blank, back(blank)), []);
const moved = back(blank, edit(drawn.features, 'lug-placed', { station: 0.25 }));
assert.deepEqual([moved.shell.cylinderLength, moved.attachments[0].attachmentStation], [5960, 1490], 'a moved lug needs both: the drawn length is then the length');
assert.deepEqual(lugChanges(blank, moved).map((r) => `${r.what}: ${r.was} → ${r.now}`), ['Shell length, mm: blank → 5960', 'L1 distance from the end, mm: blank → 1490']);
const noStation = make([1500, 12, 4000], [200, 100, '']);
assert.deepEqual(back(noStation), noStation, 'a blank position on a shell with a length stays blank');
assert.equal(lugFePlan(drawn.features, 'lug-attachment', blank).reference.geometry.L, feReferenceFor(blank, 0, 0).geometry.L);

// 3. Edits, on a vessel with two nozzles and the lug.
const vessel = { ...normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG), active: 2 };
Object.assign(vessel.attachments[2], { padLength: 300, padWidth: 180, padThickness: 10 });
const model = lugModel(vessel);
assert.deepEqual([model.name, model.padOnTab], ['L1', true]);
let e = edit(model.features, 'pipe-section', { outerRadius: 760, thickness: 14 });
e = edit(e, 'lug-rectangle', { points: JSON.stringify([[-110, -60], [110, -60], [110, 60], [-110, 60]]), depth: 999 });
e = edit(e, 'lug-placed', { azimuth: 200, station: 0.5 });
const expected = structuredClone(vessel);
Object.assign(expected.shell, { shellOutsideDiameter: 1520, shellThickness: 14 });
Object.assign(expected.attachments[2], { attachmentLength: 220, attachmentWidth: 120, attachmentStation: 2000, attachmentAngle: 200 });
const twoLugs = { ...vessel, active: 3, attachments: [...vessel.attachments, { ...vessel.attachments[2], attachmentName: 'L2', attachmentAngle: 270 }] };
assert.equal(back(twoLugs, e).active, 2, 'with another lug selected meanwhile, still the one it came from');
const elsewhere = { ...vessel, active: 0 }; // another attachment selected on the tab meanwhile
assert.deepEqual(back(elsewhere, e), expected, 'the edit, and only the edit, in the lug it came from, which is selected');
assert.deepEqual(lugChanges(vessel, expected).map((r) => `${r.what}: ${r.was} → ${r.now}`), [
  'Shell outside diameter, mm (shared by all 3 attachments): 1500 → 1520', 'Shell wall, mm (shared by all 3 attachments): 12 → 14',
  'L1 length along the shell, mm: 200 → 220', 'L1 width around the shell, mm: 100 → 120', 'L1 distance from the end, mm: 3000 → 2000', 'L1 angle, degrees: 180 → 200']);
// Turned a quarter: length and width change places.
const turned = readLug(edit(model.features, 'lug-placed', { roll: 90 }));
assert.deepEqual([turned.along, turned.around], [100, 200]);
// A lug not made by this link goes into the lug selected on the tab.
const own = model.features.map((f) => (f.id === 'lug-attachment' ? { ...f, params: {} } : f));
assert.equal(readLug(own).name, null);
assert.equal(mergeLug(vessel, readLug(own)).active, 2);
assert.throws(() => mergeLug(elsewhere, readLug(own)), /Select a rectangular attachment on the WRC 537 tab first/u);
// Only lugs are lugs.
for (const s of MODELLER_SAMPLES) assert.deepEqual(lugIds(s.features()), [], `${s.id ?? 'sample'}: no lug`);
assert.deepEqual(lugIds(shoeModel().features), [], 'a pipe shoe is not a lug');
assert.deepEqual(lugIds(trunnionModel({ pad: { on: false } }).features), [], 'nor is a trunnion');

// 4. Refusals.
const refuses = (features, pattern) => assert.throws(() => readLug(features), pattern);
refuses([], /no rectangular attachment "lug-attachment"/u);
refuses(edit(model.features, 'lug-placed', { inclination: 10 }), /inclined 10°/u);
refuses(edit(model.features, 'lug-placed', { roll: 30 }), /turned 30°/u);
refuses(edit(model.features, 'lug-placed', { offset: -5000 }), /does not reach out of the pipe/u);
refuses(model.features.map((f) => (f.id === 'pipe-path' ? { ...f, op: 'arc-path' } : f)), /not on a straight pipe/u);
refuses(edit(model.features, 'lug-rectangle', { points: '[[0,0],[10,0],[0,10]]' }), /no rectangular attachment/u);
for (const [v, pattern] of [
  [normalizeVessel(EXAMPLE_VESSELS.TWO_NOZZLES_LUG), /^Error: N1, the attachment selected on the WRC 537 tab, is not a rectangular one/u],
  [make([1500, 12, 4000], [200, 100, 2000], { shellType: 'SPHERE' }), /sphere or a head/u],
  [make([1500, 750, 4000], [200, 100, 2000]), /wall less than half the diameter/u], [make(['', 12, 4000], [200, 100, 2000]), /shell needs an outside diameter/u],
  [make([1500, 12, 4000], ['', 100, 2000]), /lug needs a length/u], [make([1500, 12, 4000], [200, 1500, 2000]), /narrower than the shell/u],
  [make([1500, 12, 4000], [200, 100, 4001]), /past the end/u],
]) assert.throws(() => lugModel(v), pattern);
assert.throws(() => mergeLug(make([1500, 12, 4000], [200, 100, 2000], { shellType: 'SPHERE' }), readLug(model.features)), /sits on a cylinder/u);

// 5. The tab's own FE on the model's lug: the same message to the same solver. (The solves themselves are at the end.)
const torsion = { loadCases: [{ name: 'Empty', loads: {} }, { name: 'Lift', loads: { ...loads, Mt: 900 } }], activeCase: 1 };
const cases = [
  ['torsion', make([1500, 12, 4000], [200, 100, 1800, 45], { ...torsion, corrosionAllowance: 1.5 }), false, 'ATTACHMENT', true],
  ['covered by WRC 537', make([1500, 12, 4000], [200, 100, 2000]), true, 'ATTACHMENT'],
  ['Ml alone: nothing at C and D', make([1500, 12, 4000], [200, 100, 2000], { loadCases: [{ name: 'Ml', loads: { Ml: -4000 } }] }), true, 'ATTACHMENT'],
  ['on a pad, no shell length', make([1500, 12, ''], [200, 100, ''], { padLength: 300, padWidth: 180, padThickness: 10 }), true, 'PAD_EDGE'],
  ['γ = 5, torsion', make([220, 20, 900], [60, 40, 450], torsion), false, 'ATTACHMENT', true],
];
const solves = [];
for (const [name, v, covered, location, solve] of cases) {
  const plan = lugFePlan(lugModel(v).features, 'lug-attachment', v);
  assert.equal(plan.state, 'READY', `${name}: ${plan.reasons}`);
  const tab = { wrcResult: JSON.parse(JSON.stringify(feReferenceFor(v, 0, v.attachments[0].activeCase))), options: { ...VESSEL_FE_OPTIONS } };
  assert.deepEqual(plan.message, tab, `${name}: the message the tab posts`);
  assert.equal(plan.reference.feLocation.id, location, name);
  // What is shown of a result, here a made-up one: WRC 537 beside it where it has a value.
  const rows = plan.reference.geometry.rectangular && ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'].map((at, i) => ({ location: at, fe: 10 + i }));
  const view = lugFeView(plan, { rows, feGoverning: rows[7], edgePeak: null });
  assert.equal(view.compared, covered, `${name}: WRC 537 ${covered ? 'covers' : 'refuses'} it`);
  assert.deepEqual(view.rows.map((r) => r.fe), rows.map((r) => r.fe), name);
  assert.deepEqual(view.rows.map((r) => r.wrc), covered ? plan.reference.rows.map((r) => r.stressIntensity) : Array(8).fill(null), `${name}: WRC 537 beside it, or nothing`);
  const top = plan.reference.governing?.stressIntensity;
  assert.deepEqual(view.rows.map((r) => r.ratio), view.rows.map((r) => (covered && r.wrc > 0.05 * top ? r.fe / r.wrc : null)), `${name}: the ratio, where the tab gives one`);
  if (covered) assert.deepEqual(plan.reference.rows.map((r) => r.location), rows.map((r) => r.location), 'WRC 537 and the FE list the points in the same order');
  if (solve) solves.push([name, plan.message, tab]);
}
const typed = make([1500, 12, 4000], [200, 100, 2000], { loadCases: [{ name: 'Wind', loads, loadType: 'OCCASIONAL' }] });
assert.equal(lugFePlan(lugModel(typed).features, 'lug-attachment', typed).case.loadType, 'OCCASIONAL', 'the stress categories get the load case\'s type');
const [, refused] = cases[0];
assert.equal(lugFePlan(edit(lugModel(refused).features, 'pipe-section', { thickness: 16 }), 'lug-attachment', refused).reference.geometry.T, 14.5, 'an edited wall reaches the FE, less the tab\'s corrosion');

// 6. Nothing to run.
const none = make([1500, 12, 4000], [200, 100, 2000], { ...torsion, activeCase: 0 });
const nonePlan = lugFePlan(lugModel(none).features, 'lug-attachment', none);
assert.deepEqual([nonePlan.state, nonePlan.reasons, nonePlan.message], ['INPUT_REQUIRED', ['the loads of L1, case "Empty"'], null]);
const thin = make([12000, 4, 40000], [200, 100, 20000]);
const thinPlan = lugFePlan(lugModel(thin).features, 'lug-attachment', thin);
assert.equal(thinPlan.state, 'NOT_AVAILABLE');
assert.match(thinPlan.reasons.join(' '), /γ/u);

// The tab keeps its vessel under the key the modeller reads (its modules import style sheets, which node cannot load).
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const key = "VESSEL_KEY = 'lafea-emp-app/wrc-vessel';";
assert.ok(source('src/app/wrc/wrc-panel.js').includes(key) && source('src/app/modeller/lug-link-ui.js').includes(key), 'one key for the vessel');

// 5, solved: every number, model against tab.
const near = (a, b, where) => {
  if (typeof a === 'number') { assert.ok(Object.is(a, b) || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)), `${where}: ${a} against ${b}`); return 1; }
  if (a === null || typeof a !== 'object') { assert.equal(a, b, where); return 0; }
  assert.deepEqual(Object.keys(a), Object.keys(b), where);
  return Object.keys(a).reduce((n, k) => n + near(a[k], b[k], `${where}.${k}`), 0);
};
const coarse = { patchDivisions: 8, rings: 4 }; // the inputs are compared here, not the accuracy
for (const [name, ...messages] of solves) {
  const [mine, own] = messages.map((m) => crossCheckWrc537Rectangular(m.wrcResult, { ...m.options, ...coarse, field: false }));
  assert.ok(near(mine.rows, own.rows, name) + near(mine.edgePeak, own.edgePeak, name) > 32, `${name}: numbers compared`);
  assert.ok(mine.feGoverning.fe > 1, `${name}: a stress worth comparing`);
}

console.log(`Lug "Open in modeller": PASS (${trips} round trips exact; ${solves.length} lugs solved by the tab's own FE, equal)`);
