/**
 * The shear stress on its own in the code check (shearCheck: 'ON'; src/app/wrc/wrc-shear-check.js), any shell.
 *
 *  1. The value: the highest shear anywhere around the attachment. WRC 537's own distribution (V·sin θ and V·cos θ over
 *     π·r0·T, eqs. 19, 48 and 49, plus MT/(2π·r0²·T)) walked round in 7200 steps on a sphere, a head, two round
 *     attachments on a cylinder and both locations of a pad, for random loads, gives the same; on a square and a
 *     rectangular lug the higher face (eqs. 20, 50 and 51). Never below the eight points, and above them by up to √2.
 *  2. A published example: the guide of scripts/wrc-sphere-directions-check.mjs reads the eight points, 243.70 psi against
 *     0.6·S = 12000 psi. That number is met; the peak between the points is 254.93 psi, 4.6 % higher, and is what is used.
 *  3. The limit: 0.6·S, k·0.6·S occasional, no item for an operating case; the factor typed; unusable factors refused.
 *  4. Kn, Kb, the pressure, the maximum curves and the directions of the loads do not change it, and it does not decide
 *     which directions are the worst.
 *  5. The allowable loads end exactly where it does. 6. Off by default and then nothing changes; kept with the shell;
 *     the note and both reports say what was done.
 */
import assert from 'node:assert/strict';
import { evaluateEmp1Wrc537Spherical, readEmp1Wrc537SphOrdinates, selectEmp1Wrc537SphCharts } from '../src/core/emp1/emp1-wrc537-spherical.js';
import { DEFAULT_CASE, EXAMPLE_CASES, calculateWrc537Cases, calculateWrcAttachment } from '../src/app/wrc/wrc-calc.js';
import { highestShear, shearCheckOn, shearFactor } from '../src/app/wrc/wrc-shear-check.js';
import { loadLimits, loadDirections, scaleLimit } from '../src/app/wrc/allowable-loads.js';
import { SHELL_KEYS, normalizeCase, caseFor, vesselFromCase } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';

const KEYS = ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'];
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b) + 1e-12, `${what}: ${a} against ${b}`);
const example = (name, more = {}) => ({ ...DEFAULT_CASE, ...EXAMPLE_CASES[name], allowableS: 100, shearCheck: 'ON', ...more });
const run = (input) => {
  const r = calculateWrcAttachment(input);
  assert.ok(r.ok, `calculated: ${JSON.stringify(r.reasons)}`);
  return r;
};
const shearOf = (result) => result.codeCheck.items.find((i) => i.id === 'SHEAR');
let seed = 31;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// 1. The value, walked round the attachment.
let walked = 0;
let gain = 1;
const square = example('SPHERE_NOZZLE', { attachmentType: 'RECTANGULAR', attachmentLength: 150, attachmentWidth: 150 });
const SHAPES = ['SPHERE_NOZZLE', 'HEAD_TRUNNION', 'TRUNNION_10IN', 'GAMMA5_ORACLE', 'PAD_36IN', 'LUG_200X100'].map((n) => [n, example(n)]).concat([['a square lug on a sphere', square]]);
for (const [name, input] of SHAPES) {
  for (let n = 0; n < 8; n += 1) {
    const loads = Object.fromEntries(KEYS.map((k) => [k, (random() * 2 - 1) * ({ P: 5000, Vc: 40000, Vl: 40000, Mc: 500, Ml: 500, Mt: 3000 })[k]]));
    if (input.attachmentType === 'RECTANGULAR') loads.Mt = 0;
    if (n === 6) loads.Vc = 0;
    if (n === 7) { loads.Vl = 0; loads.Vc = 0; }
    for (const l of run({ ...input, loads }).locations) {
      const g = l.result.geometry;
      const item = shearOf(l.result);
      assert.ok(item, `${name}, ${l.id}: the shear item is there`);
      const V = l.result.loadsBase;
      let peak = 0;
      if (g.rectangular) peak = Math.max(Math.abs(V.Vc) / (4 * g.c1 * g.T), Math.abs(V.Vl) / (4 * g.c2 * g.T));
      else {
        for (let i = 0; i < 7200; i += 1) {
          const a = Math.PI * i / 3600;
          peak = Math.max(peak, Math.abs((V.Vc * Math.cos(a) + V.Vl * Math.sin(a)) / (Math.PI * g.r0 * g.T) + V.Mt / (2 * Math.PI * g.r0 ** 2 * g.T)));
        }
      }
      near(item.value, peak, 1e-6, `${name}, set ${n + 1}, ${l.id}: the highest shear around the attachment`);
      const points = Math.max(...l.result.rows.map((r) => Math.abs(r.shear)));
      near(item.atPoints, points, 1e-9, `${name}, set ${n + 1}, ${l.id}: the highest at the eight points`);
      assert.ok(item.value >= points * (1 - 1e-12) && item.value <= points * Math.SQRT2 * (1 + 1e-9), `${name}: between the points and √2 of them`);
      if (g.rectangular || loads.Vc === 0) near(item.value, points, 1e-9, `${name}: one force on each face, or one force alone, peaks at the points`);
      near(item.limit, 60, 1e-12, 'the limit');
      near(item.ratio, peak / 60, 1e-6, 'the ratio');
      assert.equal(item.pass, item.value <= item.limit);
      assert.equal(l.result.codeCheck.pass, l.result.codeCheck.items.every((i) => i.pass), 'it counts in the verdict');
      assert.equal(l.result.codeCheck.worst.ratio, Math.max(...l.result.codeCheck.items.map((i) => i.ratio)), 'and as the worst');
      if (points > 0) gain = Math.max(gain, item.value / points);
      walked += 1;
    }
  }
}
assert.ok(gain > 1.2, `the eight points miss the peak here, by up to ${gain}`);

// 2. The guide's example, in psi.
const geometry = { Rm: 51, T: 2, shape: 'ROUND', r0: 5.75 };
const used = { P: true, M: true };
const { ordinates } = readEmp1Wrc537SphOrdinates(selectEmp1Wrc537SphCharts({ attachment: 'HOLLOW', gamma: 5.375 / 0.75, tau: 2 / 0.75 }), 5.75 / Math.sqrt(102), used);
const guide = highestShear(evaluateEmp1Wrc537Spherical({ geometry, loads: { P: 5000, M1: 10000, M2: 12500, V1: 2500, V2: 7500, MT: 15000 }, ordinates }).components.shear, false);
near(guide.atPoints, 243.6966, 1e-6, 'the guide\'s shear, at the eight points');
near(guide.value, Math.hypot(69.1978, 207.5934) + 36.1032, 1e-6, 'the resultant of the guide\'s two shears plus its torsion');
assert.equal(guide.value.toFixed(2), '254.93');

// 3. The limits.
const item = (more) => shearOf(run(example('TRUNNION_10IN', more)).locations[0].result);
const plain = item({});
assert.deepEqual([plain.limit, plain.limitText], [60, '0.6 S']);
assert.deepEqual([item({ shearFactor: '' }).limit, item({ shearFactor: undefined }).limit], [60, 60], 'blank is 0.6');
assert.deepEqual([item({ shearFactor: '0.8' }).limit, item({ shearFactor: 0.8 }).limitText], [80, '0.8 S']);
const occasional = item({ loadType: 'OCCASIONAL', occasionalFactor: 1.25 });
near(occasional.limit, 75, 1e-12, 'k × 0.6 S');
assert.equal(occasional.limitText, '1.25 × 0.6 S');
assert.equal(item({ loadType: 'SUSTAINED', occasionalFactor: 1.25 }).limit, 60);
assert.equal(item({ loadType: 'OPERATING' }), undefined, 'an operating case checks the secondary range only');
for (const bad of [0, -0.6, 1.01, 'x']) {
  for (const name of ['TRUNNION_10IN', 'HEAD_TRUNNION']) {
    const r = calculateWrcAttachment(example(name, { shearFactor: bad }));
    assert.equal(r.ok, false, `${name}: a factor of ${bad} is refused`);
    assert.match(r.reasons[0].text, /shear limit factor must be a number above 0 and at most 1/u);
    assert.equal(calculateWrcAttachment(example(name, { shearFactor: bad, shearCheck: 'OFF' })).ok, true, 'but not while the check is off');
    assert.equal(calculateWrcAttachment(example(name, { shearFactor: bad, allowableS: '' })).ok, true, 'nor with no allowable');
  }
}
assert.equal(run(example('TRUNNION_10IN', { allowableS: '' })).codeCheck, null, 'no allowable, no check');

// 4. What does not change it.
for (const name of ['TRUNNION_10IN', 'HEAD_TRUNNION', 'PAD_36IN']) {
  const base = run(example(name));
  for (const more of [{ Kn: 2, Kb: 3 }, { designPressure: 1 }, { maximumCurves: 'MAXIMUM' }, { loadDirections: 'WORST' }, { bendingClass: 'PB' }]) {
    run(example(name, more)).locations.forEach((l, i) => near(shearOf(l.result).value, shearOf(base.locations[i].result).value, 1e-12, `${name}: ${JSON.stringify(more)} leaves the shear as it was`));
  }
  const loads = example(name).loads;
  for (let n = 0; n < 64; n += 1) {
    const turned = run(example(name, { loads: Object.fromEntries(KEYS.map((k, b) => [k, loads[k] * ((n >> b) & 1 ? -1 : 1)])) }));
    near(shearOf(turned.locations[0].result).value, shearOf(base.locations[0].result).value, 1e-12, `${name}: the same in every direction`);
  }
  // Large shears, so the shear item is the worst: the directions are still ranked by what depends on them.
  const size = name === 'PAD_36IN' ? 10 : 1;
  const large = { ...loads, Vc: 400000 * size, Vl: 450000 * size };
  const on = run(example(name, { loads: large, loadDirections: 'WORST', designPressure: 0.5 }));
  const off = run(example(name, { loads: large, loadDirections: 'WORST', designPressure: 0.5, shearCheck: 'OFF' }));
  assert.equal(on.codeCheck.worst.id, 'SHEAR', `${name}: the shear governs here`);
  on.locations.forEach((l, i) => assert.deepEqual(l.result.directions, off.locations[i].result.directions, `${name}, ${l.id}: the same governing directions`));
  on.locations.forEach((l, i) => assert.deepEqual(l.result.rows, off.locations[i].result.rows, `${name}, ${l.id}: the same stresses`));
}

// 5. The allowable loads.
const shearOnly = example('TRUNNION_10IN', { loads: { P: 0, Vc: 30000, Vl: -40000, Mc: 0, Ml: 0, Mt: 0 } });
const limited = scaleLimit(shearOnly, shearOnly.loads);
const one = shearOf(run(shearOnly).locations[0].result);
assert.equal(limited.worst.id, 'SHEAR');
near(limited.factor, one.limit / one.value, 2e-4, 'the loads can be scaled to the shear limit');
assert.ok(scaleLimit({ ...shearOnly, shearCheck: 'OFF' }, shearOnly.loads).factor > limited.factor * 1.2, 'further without the check');
const torsion = loadLimits(shearOnly, loadDirections(shearOnly)).find((x) => x.key === 'Mt');
near(torsion.plus.value, torsion.minus.value, 1e-3, 'torsion, either way');
const mt = run({ ...shearOnly, loads: { ...shearOnly.loads, Vc: 0, Vl: 0, Mt: torsion.plus.value } });
near(shearOf(mt.locations[0].result).ratio, 1, 2e-4, 'torsion alone ends at the shear limit');

// 6. The default, the file, the note and the reports.
assert.deepEqual([DEFAULT_CASE.shearCheck, DEFAULT_CASE.shearFactor], ['OFF', 0.6]);
assert.equal(shearCheckOn({}), false);
assert.equal(shearFactor({}), 0.6);
const bare = (r) => JSON.parse(JSON.stringify(r, (key, value) => (key === 'input' ? undefined : value)));
for (const name of ['TRUNNION_10IN', 'HEAD_TRUNNION', 'PAD_36IN']) {
  const off = bare(run(example(name, { shearCheck: 'OFF' })));
  assert.deepEqual(bare(run(example(name, { shearCheck: undefined, shearFactor: undefined }))), off, `${name}: a file without the choice has no shear check`);
  assert.equal(JSON.stringify(off).includes('SHEAR'), false);
  const on = run(example(name));
  on.locations.forEach((l, i) => assert.deepEqual(bare(l.result.codeCheck.items.filter((x) => x.id !== 'SHEAR')), off.locations[i].result.codeCheck.items, `${name}: the other items are untouched`));
}
assert.ok(SHELL_KEYS.includes('shearCheck') && SHELL_KEYS.includes('shearFactor'), 'shared by every attachment of the shell');
const saved = (input) => { const { loads, ...shared } = input; return normalizeCase(JSON.parse(JSON.stringify({ ...shared, loadCases: [{ name: 'A', loads }], activeCase: 0 }))); };
const reopened = caseFor(vesselFromCase(saved(example('TRUNNION_10IN', { shearFactor: 0.7 }))));
assert.deepEqual([reopened.shearCheck, reopened.shearFactor], ['ON', 0.7], 'kept in a saved file');
assert.equal(normalizeCase({}).shearCheck, 'OFF');

for (const name of ['TRUNNION_10IN', 'HEAD_TRUNNION']) {
  const r = run(example(name)).locations[0].result;
  const note = r.warnings.find((w) => w.startsWith('Shear check:'));
  assert.ok(note, `${name}: a note when the peak is between the points`);
  assert.ok(note.includes(`at ${shearOf(r).value.toFixed(2)} MPa`) && note.includes(`is ${shearOf(r).atPoints.toFixed(2)} MPa`), `${name}: with both values: ${note}`);
  const loads = { ...example(name).loads, Vl: 0 };
  assert.equal(run(example(name, { loads })).locations[0].result.warnings.some((w) => w.startsWith('Shear check:')), false, `${name}: none when the points hold it`);
}
const html = (input) => buildWrcReportHtml(calculateWrc537Cases(saved(input)));
for (const name of ['TRUNNION_10IN', 'HEAD_TRUNNION']) {
  const report = html(example(name, { shearFactor: 0.7 }));
  assert.match(report, /data-role="report-shear-check">.*against 0\.7 S/u, `${name}: the report says it was checked`);
  assert.match(report, /τ, shear alone \(highest around the attachment\).*<td>0\.7 S<\/td>/u, `${name}: with its row`);
  assert.doesNotMatch(html(example(name, { shearCheck: 'OFF' })), /shear-check|shear alone/u, `${name}: and nothing when it is off`);
  assert.doesNotMatch(html(example(name, { allowableS: '' })), /report-shear-check/u, `${name}: nor with no allowable`);
  const vessel = (more) => buildVesselReportHtml(vesselFromCase(saved(example(name, more))));
  assert.equal(vessel({}).split('data-role="report-shear-check"').length - 1, 2, `${name}: the vessel report too, for the shell and for its attachment`);
  assert.doesNotMatch(vessel({ shearCheck: 'OFF' }), /report-shear-check/u);
}

console.log(`PASS wrc-shear: the highest shear around the attachment equals WRC 537's distribution walked round at ${walked} locations (7 shapes; up to ${((gain - 1) * 100).toFixed(0)} % above the eight points); the guide's 243.70 psi at the points and 254.93 psi between them; limits by load type; the same for every direction, pressure, Kn and Kb; the allowable loads end at it; off by default, notes and reports`);
