/**
 * "Worst of every direction" (loadDirections: 'WORST', not a WRC 537 rule), on any shell: an exact search over every
 * sign combination of the loads, with the pressure as entered (src/app/wrc/wrc-directions.js).
 *
 *  1. Brute force: on a sphere, a head, a round nozzle, a trunnion, a lug and a nozzle with a pad, at four pressures
 *     (thin-shell, and Lamé at one), on the example's loads and on random load sets, the option equals the largest of
 *     the 64 sign combinations each run on its own "as entered", at every shell location, to 1e-9: by the highest
 *     stress intensity without an allowable, by the highest code-check ratio with one (for each load type). It is
 *     never below "as entered", and gives the same whichever signs were typed.
 *  2. The regression: the first version of the option (sphere and heads, pull request 89) added the shear magnitudes
 *     to the stresses of all loads positive. That is exact only without pressure; with it the option fell below the
 *     worst, and below "as entered". Its six printed cases are held here.
 *  3. The result shown is a normal run of the loads that govern: the same stresses as typing those loads.
 *  4. "As entered" stays the default and is untouched; the inputs shown stay as typed; the notes and both reports name
 *     the governing directions; the shell FE reference keeps the loads as entered; the allowable loads hold.
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_CASE, EXAMPLE_CASES, WRC_LOAD_DIRECTIONS_TEXT, calculateWrc537, calculateWrc537Cases, calculateWrcAttachment, loadDirectionsMode, wrcFeReference,
} from '../src/app/wrc/wrc-calc.js';
import { scaleLimit } from '../src/app/wrc/allowable-loads.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';

const KEYS = ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'];
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${what}: ${a} against ${b}`);
const magnitude = (loads) => Object.fromEntries(KEYS.map((k) => [k, Math.abs(Number(loads[k]) || 0)]));
const combinations = (loads) => {
  const m = magnitude(loads);
  return [...Array(64).keys()].map((n) => Object.fromEntries(KEYS.map((k, b) => [k, m[k] === 0 ? 0 : ((n >> b) & 1 ? -1 : 1) * m[k]])));
};
const example = (name, more = {}) => ({ ...DEFAULT_CASE, ...EXAMPLE_CASES[name], ...more });
const run = (input) => {
  const r = calculateWrcAttachment(input);
  assert.ok(r.ok, `calculated: ${JSON.stringify(r.reasons)}`);
  return r;
};
// The items of the code check that depend on the loads; Pm is the pressure's alone.
const ratioOf = (result) => Math.max(...result.codeCheck.items.filter((i) => i.id !== 'PM').map((i) => i.ratio));

// 1. Brute force, at every location of every shell.
let seed = 11;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
let compared = 0;
let risen = 0;
for (const name of ['SPHERE_NOZZLE', 'HEAD_TRUNNION', 'GAMMA5_ORACLE', 'TRUNNION_10IN', 'LUG_200X100', 'PAD_36IN']) {
  const own = example(name).loads;
  const sets = [own, ...[1, 2].map(() => Object.fromEntries(KEYS.map((k) => [k, own[k] * (random() * 2 - 1)])))];
  for (const [n, loads] of sets.entries()) {
    const pressures = n === 0 ? [[0, 'THIN'], [0.5, 'THIN'], [2, 'THIN'], [2, 'LAME'], [-0.1, 'THIN']] : [[0.5, 'THIN'], [2, 'LAME']];
    for (const [designPressure, pressureStressMethod] of pressures) {
      for (const loadType of n === 0 && pressureStressMethod === 'LAME' ? ['', 'OCCASIONAL'] : ['']) {
        // The 64 runs have an allowable, so they give both the stress intensities and the ratios.
        const base = example(name, { loads, designPressure, pressureStressMethod, allowableS: 100, ...(loadType ? { loadType } : {}) });
        const all = combinations(loads).map((l) => run({ ...base, loads: l }));
        for (const allowableS of ['', 100]) {
          const input = { ...base, allowableS };
          const what = `${name}, set ${n + 1}, p ${designPressure} ${pressureStressMethod} ${loadType}, S ${allowableS || 'none'}`;
          const value = allowableS ? ratioOf : (x) => x.governing.stressIntensity;
          const entered = run(input);
          const worst = run({ ...input, loadDirections: 'WORST' });
          assert.ok(worst.locations.every((l) => l.result.directions), `${what}: the directions are searched`);
          worst.locations.forEach((l, i) => {
            const every = Math.max(...all.map((r) => value(r.locations[i].result)));
            near(value(l.result), every, 1e-9, `${what}, ${l.id}: the largest of all 64`);
            assert.ok(value(l.result) >= value(entered.locations[i].result) * (1 - 1e-9), `${what}, ${l.id}: never below as entered`);
            if (value(l.result) > value(entered.locations[i].result) * 1.01) risen += 1;
            near(l.result.directions.highest, Math.max(...all.map((r) => r.locations[i].result.governing.stressIntensity)), 1e-9, `${what}, ${l.id}: the highest stress intensity of any direction`);
            near(l.result.directions.stressIntensity, l.result.governing.stressIntensity, 1e-9, `${what}, ${l.id}: the search agrees with the full run`);
            compared += 1;
          });
          if (allowableS) assert.equal(worst.codeCheck.pass, all.every((r) => r.codeCheck.pass), `${what}: passes when every direction passes, and only then`);
          const turned = run({ ...input, loads: Object.fromEntries(KEYS.map((k) => [k, loads[k] === 0 ? 0 : -loads[k]])), loadDirections: 'WORST' });
          turned.locations.forEach((l, i) => near(value(l.result), value(worst.locations[i].result), 1e-9, `${what}, ${l.id}: the same whichever signs were typed`));
        }
      }
    }
  }
}
assert.ok(risen > 15, `the search has work to do here: ${risen} of ${compared} rise by more than 1 %`);

// 2. The regression: as entered and the true worst, as printed when the fault was found.
const gov = (input) => run(input).governing.stressIntensity;
for (const [name, p, entered, worst] of [
  ['SPHERE_NOZZLE', 0, 47.75, 47.75], ['SPHERE_NOZZLE', 0.5, 60.37, 60.37], ['SPHERE_NOZZLE', 2, 98.25, 98.25],
  ['HEAD_TRUNNION', 0, 151.74, 151.75], ['HEAD_TRUNNION', 0.5, 147.65, 180.00], ['HEAD_TRUNNION', 2, 232.40, 264.75],
]) {
  const input = example(name, { designPressure: p });
  assert.equal(gov(input).toFixed(2), entered.toFixed(2), `${name}, p ${p}: as entered`);
  assert.equal(gov({ ...input, loadDirections: 'WORST' }).toFixed(2), worst.toFixed(2), `${name}, p ${p}: the worst of every direction`);
}

// 3. The result is a normal run of the loads that govern.
for (const name of ['HEAD_TRUNNION', 'TRUNNION_10IN']) {
  const input = example(name, { designPressure: 2 });
  const r = calculateWrc537({ ...input, loadDirections: 'WORST' });
  assert.ok(r.directions.reversed.length > 0, `${name}: some load is reversed`);
  const typed = calculateWrc537({ ...input, loads: Object.fromEntries(KEYS.map((k) => [k, input.loads[k] * r.directions.signs[k]])) });
  assert.deepEqual(r.rows, typed.rows, `${name}: the stresses are those of the governing loads typed in`);
  assert.deepEqual(r.loadsBase, typed.loadsBase, `${name}: and so are the loads used`);
  assert.deepEqual(r.input.loads, input.loads, `${name}: the inputs shown stay as typed`);
}
// A tie keeps the loads as entered: without pressure, all loads reversed gives the same stress intensity.
for (const sign of [1, -1]) {
  const r = calculateWrc537({ ...example('GAMMA5_ORACLE', { loads: { P: sign * 1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } }), loadDirections: 'WORST' });
  assert.deepEqual(r.directions.reversed, [], 'a tie keeps the loads as entered');
}
// With Pm governing the code check, the directions are still searched on the items that depend on the loads.
const pressed = example('HEAD_TRUNNION', { designPressure: 2, allowableS: 100, allowableSps: 1000 });
assert.equal(run(pressed).codeCheck.worst.id, 'PM', 'the pressure alone governs this one');
assert.ok(calculateWrc537({ ...pressed, loadDirections: 'WORST' }).directions.reversed.length > 0, 'and the directions are still searched');
// Nothing to turn, and nothing calculated.
const none = calculateWrc537({ ...example('SPHERE_NOZZLE', { loads: { P: 0, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 }, designPressure: 1 }), loadDirections: 'WORST' });
assert.ok(none.ok && none.warnings[0].includes('There are no loads to reverse.'), 'no loads: said so');
const refused = example('LUG_200X100', { loads: { P: 1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 500 } });
const { input: refusedInput, ...refusal } = calculateWrc537({ ...refused, loadDirections: 'WORST' });
const { input: plainInput, ...plain } = calculateWrc537(refused);
assert.ok(!refusal.ok && refusedInput.loads.Mt === plainInput.loads.Mt, 'a refused case stays refused');
assert.deepEqual(refusal, plain, 'with the same reasons');

// 4. The default, the notes, the reports, the FE reference and the allowable loads.
assert.equal(DEFAULT_CASE.loadDirections, 'AS_ENTERED');
assert.equal(loadDirectionsMode({}), 'AS_ENTERED');
for (const name of ['SPHERE_NOZZLE', 'PAD_36IN']) {
  const plainRun = calculateWrc537Cases(example(name, { loadDirections: undefined }));
  assert.deepEqual(plainRun.cases[0].result.locations.map((l) => l.result.rows), calculateWrc537Cases(example(name)).cases[0].result.locations.map((l) => l.result.rows), `${name}: as entered is the default`);
  assert.ok(plainRun.cases[0].result.locations.every((l) => !('directions' in l.result)), `${name}: and adds nothing`);
}
const head = example('HEAD_TRUNNION', { designPressure: 0.5, loadDirections: 'WORST' });
const headNote = run(head).warnings.find((w) => w.includes(WRC_LOAD_DIRECTIONS_TEXT));
assert.match(headNote, /governing directions are P [+−], V2 [+−], V1 [+−], M1 [+−], M2 [+−], MT [+−]: [A-Z0-9, ]+ reversed from the loads entered\./u, 'a head: the signs that govern, with its own load names');
const padded = example('PAD_36IN', { loadDirections: 'WORST' });
const padNotes = run(padded).warnings.filter((w) => w.includes(WRC_LOAD_DIRECTIONS_TEXT));
assert.ok(padNotes.length === 2 && padNotes.every((w) => /governing directions are P [+−], Vc [+−]/u.test(w)), 'a pad: one note for each location');
const html = (input) => buildWrcReportHtml(calculateWrc537Cases(input), { generatedAt: new Date(0) });
for (const input of [head, padded]) {
  const report = html(input);
  assert.match(report, /data-role="report-load-directions"/u, 'the report says it was used');
  const table = report.match(/<table data-role="report-governing-directions">[\s\S]*?<\/table>/u)?.[0] ?? '';
  const reversed = run(input).locations.flatMap((l) => l.result.directions.reversed);
  assert.equal((table.match(/<b>/gu) ?? []).length, reversed.length, 'and gives the governing loads, the reversed ones in bold');
  assert.doesNotMatch(html({ ...input, loadDirections: 'AS_ENTERED' }), /report-load-directions|report-governing-directions/u, 'and says nothing as entered');
}
// The highest stress intensity and the highest ratio can come from different directions: then the note says so.
const other = /Another direction has a higher stress intensity, 119\.12 MPa, but a lower code-check ratio\./u;
const split = example('TRUNNION_10IN', { designPressure: 0.5, allowableS: 100, allowableSps: 5000, loadDirections: 'WORST', loads: { P: -15000, Vc: 60000, Vl: -100000, Mc: 2500, Ml: -6000, Mt: 20000 } });
assert.equal(run(split).codeCheck.worst.id, 'PL', 'a case with large shears, governed by PL');
assert.ok(run(split).warnings.some((w) => other.test(w)), 'a higher stress intensity in another direction is named');
assert.ok(html(split).includes('119.12'), 'and is in the report');
assert.ok(!run({ ...split, allowableS: '' }).warnings.some((w) => w.includes('Another direction')), 'and only then');

const reference = (input) => { const { input: _input, ...rest } = wrcFeReference(input); return rest; };
const trunnion = example('TRUNNION_10IN', { designPressure: 2 });
assert.deepEqual(reference({ ...trunnion, loadDirections: 'WORST' }), reference(trunnion), 'the FE comparison keeps the loads as entered');

const limited = example('TRUNNION_10IN', { designPressure: 1, allowableS: 138 });
const limit = scaleLimit({ ...limited, loadDirections: 'WORST' }, limited.loads);
const each = combinations(limited.loads).map((l) => scaleLimit(limited, l).factor);
assert.equal(limit.status, 'OK');
near(limit.factor, Math.min(...each), 3e-4, 'the allowable scale is the smallest of the 64 directions');

console.log(`PASS wrc-load-directions: the worst of every direction equals the largest of all 64 sign combinations in ${compared} comparisons (6 shells, with and without a pad, 5 pressures, by stress intensity and by code check), never below as entered; the six printed cases of the first version's fault hold; the result is a normal run of the governing loads; notes, report, FE reference and allowable loads agree`);
