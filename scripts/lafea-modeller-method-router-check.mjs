/**
 * Roadmap 2.2: the modeller sends each attachment to the method the vessel tab would, with the reason.
 *
 *  1. Every sample model: its attachment typed into a WRC case by hand (not taken from the modeller) and checked by the
 *     vessel tab's own vesselChecks gives the same method, label, tone and reason as the modeller's row.
 *  2. The same agreement on models past WRC 537 in each way: a lug refused only for limits its FE does not have, a large
 *     trunnion, a large nozzle, a blank-wall corrosion input; and where each is sent then.
 *  3. Attachments the vessel tab has no row for (a shoe, an inclined one, elbow and sphere hosts, no screen yet) are sent
 *     somewhere, or say what is missing. No row is without a reason, and no engine is started.
 */
import assert from 'node:assert/strict';
import { createDocument, createEvaluator } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';
import { buildAssembly } from '../src/app/modeller/assembly-recipes.js';
import { ENGINES, routeMethods } from '../src/app/modeller/method-router.js';
import { MODELLER_SAMPLES } from '../src/app/modeller/samples.js';
import { shoeModel } from '../src/app/modeller/pipe-shoe-link.js';
import { trunnionModel } from '../src/app/modeller/trunnion-link.js';
import { DEFAULT_SHOE_CASE } from '../src/app/shoe/shoe-case.js';
import { vesselChecks } from '../src/app/wrc/vessel-checks.js';

const evaluate = (features) => { const document = createDocument(features, 0); const e = createEvaluator(operations).evaluate(document); assert.deepEqual([...e.diagnostics], [], 'the model evaluates cleanly'); return { document, values: e.values }; };
const route = (features) => { const { document, values } = evaluate(features); return routeMethods(document, values); };
const feature = (id, op, params = {}, inputs = []) => ({ id, op, params, inputs });
const vesselTab = (c) => vesselChecks([{ shellType: 'CYLINDER', axes: { up: 'Z', axis: '+Z', zero: '+X' }, units: 'SI', forceUnit: 'N', momentUnit: 'N·mm', coordinate: 'LINEAR_GAMMA', curveEnd: 'REFUSE', pressureStressMethod: 'THIN', scfMethod: 'TYPED', Kn: 1, Kb: 1, corrosionAllowance: 0, designPressure: 0, attachmentAngle: 0, allowableS: '', allowableSps: '', ...c }]).methods[0];
const agrees = (row, method, name) => assert.deepEqual([row.vessel.kind, row.vessel.label, row.vessel.tone, row.vessel.reason], [method.kind, method.label, method.tone, method.reason], `${name}: as the vessel tab`);

// 1. Every sample, typed by hand from its description in samples.js. A new sample must be added here.
const TYPED = {
  'trunnion-on-pipe': [{ shellOutsideDiameter: 220, shellThickness: 20, cylinderLength: 300, attachmentStation: 150, attachmentType: 'TRUNNION', trunnionConstruction: 'SOLID', attachmentOutsideDiameter: 50, attachmentThickness: 25 }, 'WRC_ROUND'],
  'nozzle-on-pipe': [{ shellOutsideDiameter: 220, shellThickness: 20, cylinderLength: 300, attachmentStation: 150, attachmentType: 'ROUND', attachmentOutsideDiameter: 60, attachmentThickness: 5, designPressure: 1 }, 'WRC_ROUND'],
};
for (const sample of MODELLER_SAMPLES) {
  assert.ok(TYPED[sample.id], `${sample.id}: typed by hand here`);
  const [c, kind] = TYPED[sample.id];
  const rows = route(sample.features());
  assert.equal(rows.length, 1, `${sample.id}: one attachment`);
  const load = sample.features().find((f) => f.op === 'local-load').params;
  // Any non-zero loads do: a round attachment's method does not depend on them.
  const method = vesselTab({ ...c, loads: { P: load.Fz, Vc: load.Fy, Vl: load.Fx, Mc: load.Mx, Ml: load.My, Mt: load.Mz } });
  assert.equal(method.kind, kind, sample.id);
  agrees(rows[0], method, sample.id);
  assert.equal(rows[0].engine, 'WRC537', sample.id);
  assert.equal(rows[0].label, method.label, sample.id);
}

// 2. Past WRC 537.
const pipe = (R, t, L) => [feature('pipe-section', 'annulus', { outerRadius: R, thickness: t }), feature('pipe-path', 'line-path', { length: L }), feature('pipe', 'sweep-annulus', {}, ['pipe-section', 'pipe-path'])];
function model({ R = 110, t = 20, L = 300, spec, intent = 'external', load = {}, screen = {}, host = pipe(R, t, L), hostId = 'pipe', withScreen = true }) {
  const recipe = buildAssembly({ host: hostId, prefix: 'a', station: 0.5, azimuth: 0, offset: -Math.ceil(R / 2), inclination: 0, roll: 0, pad: 'no', ...spec }, host, evaluate(host).values);
  return [...host, ...recipe.features, ...(recipe.updates ?? []).filter((u) => !host.some((h) => h.id === u.id)),
    ...(withScreen ? [
      feature('weld', 'weld-interface', { intent, weldType: 'fillet', size: 5, tolerance: 0.001 }, [recipe.attachment, intent === 'penetrating' ? recipe.host : hostId]),
      feature('load', 'local-load', { frame: 'attachment', forceUnit: 'N', momentUnit: 'N·mm', Fx: 0, Fy: 0, Fz: 1000, Mx: 0, My: 0, Mz: 0, rx: 0, ry: 0, rz: 0, ...load }, ['weld']),
      feature('screen', 'wrc-screen', { designPressure: 0, corrosionAllowance: 0, pressureStressMethod: 'THIN', coordinate: 'LINEAR_GAMMA', thrustBasis: 'not-applicable', Kn: 1, Kb: 1, ...screen }, ['load']),
    ] : [])];
}
const big = { shellOutsideDiameter: 1000, shellThickness: 10, cylinderLength: 3000, attachmentStation: 1500, loads: { P: 1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } };
const at = { R: 500, t: 10, L: 3000 };
const cases = [
  ['a lug within WRC 537', { ...at, spec: { kind: 'rectangular-attachment', along: 100, around: 80, height: 700 } }, { ...big, attachmentType: 'RECTANGULAR', attachmentLength: 100, attachmentWidth: 80 }, 'WRC_RECT', 'WRC537'],
  ['a lug with torsion', { ...at, spec: { kind: 'rectangular-attachment', along: 100, around: 80, height: 700 }, load: { Mz: 50000 } }, { ...big, attachmentType: 'RECTANGULAR', attachmentLength: 100, attachmentWidth: 80, loads: { ...big.loads, Mt: 50000 } }, 'FE_ONLY', 'WRC_TAB_FE'],
  ['a large tube trunnion', { ...at, spec: { kind: 'pipe-trunnion', section: 'hollow', radius: 350, thickness: 12, length: 900 } }, { ...big, attachmentType: 'TRUNNION', trunnionConstruction: 'HOLLOW', attachmentOutsideDiameter: 700, attachmentThickness: 12 }, 'NOT_CALCULATED', 'TRUNNION_TAB'],
  ['a large nozzle', { ...at, intent: 'penetrating', spec: { kind: 'cylinder-nozzle', radius: 350, thickness: 12, length: 900 } }, { ...big, attachmentType: 'ROUND', attachmentOutsideDiameter: 700, attachmentThickness: 12 }, 'NOT_CALCULATED', 'NATIVE_FE'],
];
for (const [name, m, typed, kind, engine] of cases) {
  const [row, ...rest] = route(model(m));
  assert.equal(rest.length, 0, name);
  const method = vesselTab(typed);
  assert.equal(method.kind, kind, `${name}: ${method.reason}`);
  agrees(row, method, name);
  assert.equal(row.engine, engine, name);
}
assert.match(route(model(cases[2][1]))[0].reason, /too large for this shell/u, 'the reason is the calculator\'s');
assert.match(route(model(cases[3][1]))[0].next, /to its load/u, 'a square tube on a pipe can go to the local shell FE');

// The sample trunnion made too large for WRC 537: the Pipe trunnion tab's, whatever the features are called.
const grown = MODELLER_SAMPLES[0].features().map((f) => (f.id === 'trunnion-body' ? { ...f, params: { radius: 80, length: 120 } } : f.id === 'trunnion-placed' ? { ...f, params: { ...f.params, offset: -40 } } : f));
assert.equal(route(grown)[0].engine, 'TRUNNION_TAB');

// An input WRC 537 refuses is not a reason to change method.
const typo = evaluate(model({ ...at, spec: { kind: 'pipe-trunnion', section: 'solid', radius: 50, length: 900 }, screen: { designPressure: 1 } }));
typo.values = new Map(typo.values).set('screen', { ...typo.values.get('screen'), Kn: Number.NaN });
const [bad] = routeMethods(typo.document, typo.values);
assert.equal(bad.engine, 'NONE', `an input error stays an input error: ${bad.reason}`);

// 3. Attachments the vessel tab has no row for.
const only = (features) => { const rows = route(features); assert.equal(rows.length, 1); return rows[0]; };
const none = only(trunnionModel({ pipe: { outsideDiameter: 323.9, wall: 9.53 }, trunnion: { outsideDiameter: 219.1, wall: 8, arm: 300 }, pad: { on: false } }).features);
assert.deepEqual([none.engine, none.vessel, none.screen], ['NONE', null, null]);
assert.match(none.next, /WRC 537 screen.*Pipe trunnion tab/u);
assert.equal(only(shoeModel(DEFAULT_SHOE_CASE).features).engine, 'SHOE_TAB');
const inclined = only(model({ ...at, spec: { kind: 'pipe-trunnion', section: 'hollow', radius: 50, thickness: 5, length: 900, inclination: 20 } }));
assert.equal(inclined.engine, 'NATIVE_FE');
assert.match(inclined.next, /native shell assembly/u, 'the local shell FE takes no inclined attachment');
const elbow = [feature('e-section', 'annulus', { outerRadius: 110, thickness: 20 }), feature('e-path', 'arc-path', { radius: 330, angle: 90 }), feature('elbow', 'sweep-annulus', {}, ['e-section', 'e-path'])];
assert.equal(only(model({ host: elbow, hostId: 'elbow', withScreen: false, spec: { kind: 'elbow-trunnion', section: 'hollow', radius: 30, thickness: 5, length: 150 } })).engine, 'NATIVE_FE');
const sphere = [feature('ball', 'sphere-shell', { outerRadius: 500, thickness: 10 })];
assert.equal(only(model({ R: 500, host: sphere, hostId: 'ball', withScreen: false, spec: { kind: 'sphere-nozzle', radius: 50, thickness: 5, length: 700 } })).engine, 'NATIVE_FE');
assert.deepEqual(route(pipe(110, 20, 300)), [], 'no attachment, no row');

// Two screens of one attachment are two rows, each its own.
const twice = model({ ...at, spec: { kind: 'rectangular-attachment', along: 100, around: 80, height: 700 } });
twice.push(feature('load-2', 'local-load', { ...twice.find((f) => f.id === 'load').params, Mz: 50000 }, ['weld']), feature('screen-2', 'wrc-screen', { ...twice.find((f) => f.id === 'screen').params }, ['load-2']));
assert.deepEqual(route(twice).map((r) => [r.id, r.engine]), [['screen', 'WRC537'], ['screen-2', 'WRC_TAB_FE']]);

for (const row of [none, inclined, bad, ...route(twice)]) {
  assert.ok(row.reason.length > 20 && row.next.length > 10 && ENGINES[row.engine], `${row.id}: says why, and what to do`);
}
console.log(`Method router: PASS (${MODELLER_SAMPLES.length} samples and ${cases.length} more models as the vessel tab; shoe, inclined, elbow, sphere, no screen)`);
