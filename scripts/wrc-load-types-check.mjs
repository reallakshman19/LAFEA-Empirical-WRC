/**
 * Step E4: checks the load type of each load case and the limits it sets (decision 19).
 *
 *  1. Hand values: for the γ = 5 case with p = 5 MPa and S = 40 MPa, each type's items, values and limits are
 *     worked out here from the case's own Pm, PL and total stress intensity, and compared:
 *       not set     Pm ≤ S, PL ≤ 1.5S, PL+Pb+Q ≤ SPS (3S);
 *       sustained   Pm ≤ S, PL ≤ 1.5S, PL+Pb ≤ 1.5S;
 *       occasional  the sustained limits × k (typed here, 1.2 and 1.33; the app's own, 1, is in wrc-occasional-factor-check.mjs);
 *       operating   PL+Pb+Q ≤ SPS only.
 *  2. The default: a case with no type gives exactly the result from before (the items, the envelope, the
 *     reports, byte for byte); a type changes the code check only, never the stresses.
 *  3. The envelope takes the worst ratio over typed cases; a sphere and a pad's two locations follow the type.
 *  4. k: blank is 1; below 1 or not a number is refused, but only for an occasional case with S given.
 *  5. Files and reports: the type is kept per load case through the vessel file and a units switch; an unknown
 *     type opens as not set; k is a shell key; the report shows the type column, the line per case and k.
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_CASE, EXAMPLE_CASES, WRC_LOAD_TYPES, calculateWrc537Cases,
} from '../src/app/wrc/wrc-calc.js';
import { codeCheckItems, loadTypeOf, occasionalFactor } from '../src/app/wrc/wrc-load-types.js';
import { SHELL_KEYS, caseFor, normalizeCase, vesselFile, vesselFromCase, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };
const close = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${label}: ${a} vs ${b}`);
const at = new Date('2026-12-06T00:00:00Z');
const S = 40;
const gamma5 = { ...DEFAULT_CASE, ...EXAMPLE_CASES.GAMMA5_ORACLE, designPressure: 5, allowableS: S, occasionalFactor: 1.2 };
const loads = { ...EXAMPLE_CASES.GAMMA5_ORACLE.loads };
const withTypes = (base, types, extra = {}) => ({
  ...base, ...extra,
  loadCases: types.map((t, i) => ({ name: `Case ${i + 1}`, loads: base.loads ?? loads, ...(t ? { loadType: t } : {}) })),
});
const run = (c) => calculateWrc537Cases(c);
const items = (r) => r.locations[0].result.codeCheck.items;
const rowsOf = (r) => JSON.stringify(r.locations.map((l) => l.result.rows));

// 1. Hand values ---------------------------------------------------------------------------------------------------
check('each type: the items, values and limits by hand', () => {
  const r = run(withTypes(gamma5, ['', 'SUSTAINED', 'OCCASIONAL', 'OPERATING']));
  const one = r.cases[0].result.locations[0].result;
  const pm = 5 * one.geometry.Rm / one.geometry.T; // p·Rm/T = 5·100/20 = 25
  close(pm, 25, 1e-12, 'Pm');
  const pl = Math.max(...one.rows.map((x) => x.membraneIntensity));
  const total = one.governing.stressIntensity;
  const expect = {
    '': [['PM', pm, S, 'S'], ['PL', pl, 1.5 * S, '1.5 S'], ['PLPBQ', total, 3 * S, 'SPS = 3 S']],
    SUSTAINED: [['PM', pm, S, 'S'], ['PL', pl, 1.5 * S, '1.5 S'], ['PLPB', total, 1.5 * S, '1.5 S']],
    OCCASIONAL: [['PM', pm, 1.2 * S, '1.2 × S'], ['PL', pl, 1.8 * S, '1.2 × 1.5 S'], ['PLPB', total, 1.8 * S, '1.2 × 1.5 S']],
    OPERATING: [['PLPBQ', total, 3 * S, 'SPS = 3 S']],
  };
  r.cases.forEach((c, i) => {
    const type = ['', 'SUSTAINED', 'OCCASIONAL', 'OPERATING'][i];
    assert.equal(c.loadType ?? '', type);
    const got = items(c.result);
    assert.equal(got.length, expect[type].length, type);
    expect[type].forEach(([id, value, limit, text], j) => {
      assert.equal(got[j].id, id, `${type} ${id}`);
      close(got[j].value, value, 1e-12, `${type} ${id} value`);
      close(got[j].limit, limit, 1e-12, `${type} ${id} limit`);
      assert.equal(got[j].limitText, text);
      assert.equal(got[j].pass, value <= limit);
      close(got[j].ratio, value / limit, 1e-12, 'ratio');
    });
    assert.equal(c.result.codeCheck.pass, expect[type].every(([, v, l]) => v <= l));
  });
  // The sustained case fails on PL + Pb (89.70 > 60) where the untyped one passes on PL + Pb + Q (89.70 < 120).
  assert.equal(r.cases[0].result.codeCheck.pass, true);
  assert.equal(r.cases[1].result.codeCheck.pass, false);
  assert.equal(r.codeCheck.worstCase, 'Case 2');
});

check('occasional with a typed k; SPS typed', () => {
  const r = run(withTypes(gamma5, ['OCCASIONAL', 'OPERATING'], { occasionalFactor: 1.33, allowableSps: 100 }));
  const [pmItem, plItem] = items(r.cases[0].result);
  close(pmItem.limit, 1.33 * S, 1e-12, 'k·S');
  close(plItem.limit, 1.33 * 1.5 * S, 1e-12, 'k·1.5S');
  assert.equal(pmItem.limitText, '1.33 × S');
  assert.equal(r.cases[0].result.locations[0].result.codeCheck.k, 1.33);
  const [op] = items(r.cases[1].result);
  assert.equal(op.limit, 100);
  assert.equal(op.limitText, 'SPS');
});

// 2. The default ---------------------------------------------------------------------------------------------------
check('no type: exactly as before, and a type never moves a stress', () => {
  const untyped = run(withTypes(gamma5, ['', '']));
  const plain = run({ ...gamma5, loadCases: [{ name: 'Case 1', loads }, { name: 'Case 2', loads }] });
  assert.equal(JSON.stringify(untyped), JSON.stringify(plain));
  for (const c of untyped.cases) assert.ok(!('loadType' in c) && !('loadType' in c.result.locations[0].result.codeCheck));
  // The old items, built the way they were before step E4.
  const one = untyped.cases[0].result.locations[0].result;
  const old = codeCheckItems({ S, Sps: 3 * S, SpsIn: NaN, bendingClass: 'Q', pm: 25, pmLabel: 'Pm, general primary membrane (pressure only)', membrane: one.rows.reduce((a, b) => (b.membraneIntensity > a.membraneIntensity ? b : a)), governing: one.governing });
  assert.deepEqual(one.codeCheck.items, old);
  const pb = run(withTypes({ ...gamma5, bendingClass: 'PB' }, ['']));
  assert.equal(items(pb.cases[0].result)[2].id, 'PLPB');
  // The rows of every type are the untyped rows.
  const typed = run(withTypes(gamma5, ['SUSTAINED', 'OCCASIONAL', 'OPERATING']));
  for (const c of typed.cases) assert.equal(rowsOf(c.result), rowsOf(untyped.cases[0].result));
  // Without S there is no check whatever the type.
  assert.equal(run(withTypes({ ...gamma5, allowableS: '' }, ['SUSTAINED'])).cases[0].result.codeCheck, null);
});

// 3. Envelope, sphere, pad ------------------------------------------------------------------------------------------
check('the envelope takes the worst ratio; a sphere and a pad follow the type', () => {
  const r = run(withTypes(gamma5, ['OPERATING', 'OCCASIONAL', 'SUSTAINED']));
  const ratios = r.cases.map((c) => c.result.codeCheck.worst.ratio);
  assert.equal(r.codeCheck.worstCase, r.cases[ratios.indexOf(Math.max(...ratios))].name);
  assert.equal(r.codeCheck.worstCase, 'Case 3');
  const sphere = { ...DEFAULT_CASE, ...EXAMPLE_CASES.SPHERE_NOZZLE, designPressure: 2, allowableS: 120 };
  const s = run(withTypes(sphere, ['SUSTAINED', 'OPERATING']));
  const [spm] = items(s.cases[0].result);
  assert.match(spm.label, /sphere p·Rm\/2T/);
  assert.deepEqual(items(s.cases[0].result).map((x) => x.id), ['PM', 'PL', 'PLPB']);
  assert.deepEqual(items(s.cases[1].result).map((x) => x.id), ['PLPBQ']);
  const pad = { ...DEFAULT_CASE, ...EXAMPLE_CASES.PAD_36IN, allowableS: 138 };
  const p = run(withTypes(pad, ['OCCASIONAL'], { occasionalFactor: 1.2 }));
  const locations = p.cases[0].result.locations;
  assert.equal(locations.length, 2);
  for (const l of locations) {
    assert.equal(l.result.codeCheck.loadType, 'OCCASIONAL');
    close(l.result.codeCheck.items[0].limit, 1.2 * 138, 1e-12, `${l.id} k·S`);
  }
});

// 4. k -------------------------------------------------------------------------------------------------------------
check('k: blank is 1; below 1 or not a number is refused only where it is used', () => {
  assert.equal(DEFAULT_CASE.occasionalFactor, 1);
  assert.equal(occasionalFactor({}), 1);
  assert.equal(occasionalFactor({ occasionalFactor: '' }), 1);
  assert.equal(items(run(withTypes(gamma5, ['OCCASIONAL'], { occasionalFactor: '' })).cases[0].result)[0].limit, S);
  for (const k of [0.9, 0, -1, 'x']) {
    const r = run(withTypes(gamma5, ['OCCASIONAL', 'SUSTAINED'], { occasionalFactor: k }));
    assert.equal(r.cases[0].result.ok, false, `k = ${k}`);
    assert.match(r.cases[0].result.reasons[0].text, /occasional factor k must be a number of 1 or more/);
    assert.equal(r.cases[1].result.ok, true, 'a sustained case does not use k');
  }
  assert.equal(run(withTypes({ ...gamma5, allowableS: '' }, ['OCCASIONAL'], { occasionalFactor: 0 })).cases[0].result.ok, true, 'no S: no check, no k needed');
});

// 5. Files and reports ---------------------------------------------------------------------------------------------
check('the type is kept per load case; k is a shell key; an unknown type opens as not set', () => {
  assert.ok(SHELL_KEYS.includes('occasionalFactor'));
  assert.deepEqual(Object.keys(WRC_LOAD_TYPES), ['', 'SUSTAINED', 'OCCASIONAL', 'OPERATING']);
  const c = withTypes(gamma5, ['SUSTAINED', '', 'OCCASIONAL'], { occasionalFactor: 1.25 });
  const vessel = vesselFromCase(c);
  assert.equal(vessel.shell.occasionalFactor, 1.25);
  const reopened = caseFor(vesselFromFile(JSON.parse(JSON.stringify(vesselFile(vessel)))), 0);
  assert.deepEqual(reopened.loadCases.map((x) => x.loadType ?? ''), ['SUSTAINED', '', 'OCCASIONAL']);
  assert.ok(!('loadType' in reopened.loadCases[1]), 'not set is stored as no key');
  assert.equal(reopened.occasionalFactor, 1.25);
  const us = convertCaseUnits(reopened, 'US');
  assert.deepEqual(us.loadCases.map((x) => x.loadType ?? ''), ['SUSTAINED', '', 'OCCASIONAL']);
  const odd = normalizeCase({ ...gamma5, loadCases: [{ name: 'A', loads, loadType: 'WIND' }] });
  assert.equal(loadTypeOf(odd.loadCases[0]), '');
  assert.ok(!('loadType' in odd.loadCases[0]));
});

check('reports: byte-identical with no type; the type column, the line per case and k otherwise', () => {
  const html = (c) => buildWrcReportHtml(calculateWrc537Cases(c), { generatedAt: at });
  const plain = { ...gamma5, loadCases: [{ name: 'Case 1', loads }, { name: 'Case 2', loads }] };
  assert.equal(html(withTypes(gamma5, ['', ''])), html(plain));
  assert.equal(buildVesselReportHtml(vesselFromCase(withTypes(gamma5, ['', ''])), { generatedAt: at }), buildVesselReportHtml(vesselFromCase(plain), { generatedAt: at }));
  const typed = html(withTypes(gamma5, ['SUSTAINED', 'OCCASIONAL', '']));
  assert.match(typed, /<th>Load type<\/th>/);
  assert.match(typed, /Load type: Sustained, Pm ≤ S, PL ≤ 1\.5S, PL\+Pb ≤ 1\.5S/);
  assert.match(typed, /Load type: Occasional, Pm ≤ k·S, PL ≤ k·1\.5S, PL\+Pb ≤ k·1\.5S with k = 1\.20/);
  assert.match(typed, /Occasional factor on the sustained limits<\/td><td>k<\/td><td class="n">1\.20/);
  assert.match(typed, /\(for load cases with no load type\)/);
  assert.match(typed, /1\.2 × 1\.5 S/);
  assert.ok(!/Occasional factor on the sustained limits/.test(html(withTypes(gamma5, ['SUSTAINED']))), 'k only when an occasional case is there');
  assert.match(buildVesselReportHtml(vesselFromCase(withTypes(gamma5, ['OPERATING'])), { generatedAt: at }), /Load type: Operating \/ expansion/);
});

console.log(`wrc load types: ${passed} checks passed`);
