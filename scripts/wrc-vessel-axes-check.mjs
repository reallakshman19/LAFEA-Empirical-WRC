/**
 * Canvas step A5: loads in the vessel's global axes (src/app/wrc/vessel-axes.js).
 *
 * Checks:
 *  1. CAESAR II's own conversion: the check case in docs/emp1 (vertical vessel along +Y, nozzle along +X) gives
 *     exactly the WRC loads CAESAR II printed, for the sustained, expansion and occasional cases.
 *  2. The same nozzle described another way (0° along +Z, the nozzle at 90°) gives the same loads, and so does
 *     the whole vessel turned to Z up: the rule depends only on the shell axis and the nozzle direction.
 *  3. Hand cases on a horizontal vessel (CAESAR II, Y up, along +X, 0° at the top): pipe weight on a top
 *     nozzle is pure P; a side nozzle at 90° points along −Z; a bottom nozzle reverses P.
 *  4. WRC → global → WRC returns the loads (the inverse), at every 15°.
 *  5. The axes: defaults, a bad 0° direction fixed, Y ↔ Z up keeps a vertical vessel vertical.
 *  6. The model: the example vessel's cases calculate as the γ = 48 example does; moving the nozzle round
 *     changes its WRC loads but not its global loads; SI → US → SI keeps the global loads; a case without
 *     global loads is not touched; a saved file opens with the global loads.
 *  7. The report: the global loads as entered, the axes, the direction cosines and the conversion.
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_AXES, cleanAxes, cosineText, frameAt, isVertical, toGlobalLoads, toWrcLoads, withGlobalLoads, withUp, zeroChoices,
} from '../src/app/wrc/vessel-axes.js';
import { EXAMPLE_VESSELS, caseFor, normalizeCase, normalizeVessel, vesselFile, vesselFromFile } from '../src/app/wrc/vessel-model.js';
import { EXAMPLE_CASES, calculateWrc537Cases } from '../src/app/wrc/wrc-calc.js';
import { convertCaseUnits } from '../src/app/wrc/wrc-units.js';
import { buildWrcReportHtml } from '../src/app/wrc/wrc-report.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const nearLoads = (got, want, tol, msg) => { for (const k of Object.keys(want)) near(got[k], want[k], tol, `${msg} ${k}`); };

// CAESAR II check case, docs/emp1/CAUx_2017_WRC01f_pages_24-31.md pages 25, 26 and 29 (N and N·m).
const CAESAR = [
  { name: 'SUS', global: { Fx: -161, Fy: -2109, Fz: 53, Mx: 775, My: -121, Mz: -33 }, wrc: { P: -161, Vc: -53, Vl: -2109, Mc: 121, Ml: 33, Mt: -775 } },
  { name: 'EXP', global: { Fx: 1085, Fy: -1636, Fz: -4936, Mx: -8657, My: -3933, Mz: -3031 }, wrc: { P: 1085, Vc: 4936, Vl: -1636, Mc: 3933, Ml: 3031, Mt: 8657 } },
  { name: 'OCC', global: { Fx: 1162, Fy: -330, Fz: -107, Mx: 416, My: 1175, Mz: -1486 }, wrc: { P: 1162, Vc: 107, Vl: -330, Mc: -1175, Ml: 1486, Mt: -416 } },
];
const caesarAxes = { up: 'Y', axis: '+Y', zero: '+X' };

// 1. CAESAR II's own numbers.
ok(() => {
  const f = frameAt(caesarAxes, 0);
  assert.deepEqual(f.n, [1, 0, 0], 'nozzle along +X');
  assert.deepEqual(f.L, [0, 1, 0], 'vessel along +Y');
  assert.equal(cosineText(f.n), '(1.000, 0.000, 0.000)');
  for (const c of CAESAR) assert.deepEqual(toWrcLoads(c.global, f), c.wrc, c.name);
}, 'the CAESAR II check case: all three load cases convert to exactly the WRC loads CAESAR II printed');

// 2. The same nozzle described differently.
ok(() => {
  const f = frameAt({ up: 'Y', axis: '+Y', zero: '+Z' }, 90); // 90° clockwise from +Z, looking along +Y: +Y × +Z = +X
  near(f.n[0], 1, 1e-12, 'n is +X');
  for (const c of CAESAR) nearLoads(toWrcLoads(c.global, f), c.wrc, 1e-9, c.name);
  // The whole set-up turned so Z is up: Y → Z, Z → −Y (a rotation about X). The WRC loads do not change.
  const turn = (g) => ({ Fx: g.Fx, Fy: -g.Fz, Fz: g.Fy, Mx: g.Mx, My: -g.Mz, Mz: g.My });
  const fz = frameAt({ up: 'Z', axis: '+Z', zero: '+X' }, 0);
  for (const c of CAESAR) nearLoads(toWrcLoads(turn(c.global), fz), c.wrc, 1e-9, `${c.name}, Z up`);
}, 'the same nozzle at another angle, and the vessel turned to Z up, give the same WRC loads');

// 3. Hand cases on the default horizontal vessel.
ok(() => {
  assert.deepEqual(cleanAxes(undefined), DEFAULT_AXES);
  const top = frameAt(DEFAULT_AXES, 0);
  assert.deepEqual(top.n, [0, 1, 0], '0° is the top, +Y');
  // A restraint load that holds the pipe up (+Y on the pipe) pushes the nozzle into the shell: + P.
  assert.deepEqual(toWrcLoads({ Fy: 1000 }, top), { P: 1000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 });
  // Along the shell axis: longitudinal shear; a moment about the vertical: torsion.
  assert.deepEqual(toWrcLoads({ Fx: 500, My: 200 }, top), { P: 0, Vc: 0, Vl: 500, Mc: 0, Ml: 0, Mt: -200 });
  // A moment about the shell axis bends the nozzle round the circumference: Mc.
  assert.equal(toWrcLoads({ Mx: 300 }, top).Mc, -300);
  const side = frameAt(DEFAULT_AXES, 90); // clockwise looking along +X from the top (+Y): +X × +Y = +Z
  assert.deepEqual(side.n, [0, 0, 1]);
  assert.equal(toWrcLoads({ Fz: 1000 }, side).P, 1000);
  assert.equal(toWrcLoads({ Fy: 1000 }, side).P, 0, 'the vertical load is shear on a side nozzle');
  near(Math.abs(toWrcLoads({ Fy: 1000 }, side).Vc), 1000, 1e-9, 'all of it circumferential');
  const bottom = frameAt(DEFAULT_AXES, 180);
  assert.equal(toWrcLoads({ Fy: 1000 }, bottom).P, -1000, 'a bottom nozzle: the same load pulls it out');
}, 'hand cases on a horizontal vessel: top, side and bottom nozzles');

// 4. The inverse.
ok(() => {
  const w = { P: -2000, Vc: 500, Vl: -800, Mc: 1500, Ml: -2500, Mt: 1000 };
  for (const axes of [DEFAULT_AXES, caesarAxes, { up: 'Z', axis: '-Y', zero: '+Z' }]) {
    for (let a = 0; a < 360; a += 15) {
      const f = frameAt(axes, a);
      nearLoads(toWrcLoads(toGlobalLoads(w, f), f), w, 1e-9, `${JSON.stringify(axes)} at ${a}°`);
    }
  }
}, 'WRC → global → WRC returns the loads at every 15°, for three axis set-ups');

// 5. The axes.
ok(() => {
  assert.deepEqual(zeroChoices('+X'), ['+Y', '-Y', '+Z', '-Z']);
  assert.deepEqual(cleanAxes({ up: 'Y', axis: '+X', zero: '-X' }), { up: 'Y', axis: '+X', zero: '+Y' }, 'a 0° along the axis is replaced by up');
  assert.deepEqual(cleanAxes({ up: 'Y', axis: '+Y', zero: '+Y' }), { up: 'Y', axis: '+Y', zero: '+X' }, 'a vertical vessel: a plan direction');
  assert.deepEqual(cleanAxes({ up: 'Q', axis: 'up', zero: 7 }), DEFAULT_AXES);
  assert.equal(isVertical(caesarAxes), true);
  assert.equal(isVertical(DEFAULT_AXES), false);
  assert.deepEqual(withUp(DEFAULT_AXES, 'Z'), { up: 'Z', axis: '+X', zero: '+Z' }, 'horizontal, 0° still at the top');
  assert.deepEqual(withUp(caesarAxes, 'Z'), { up: 'Z', axis: '+Z', zero: '+X' }, 'still vertical');
}, 'the axes: defaults, a bad 0° direction fixed, Y or Z up keeps the meaning');

// 6. The model.
ok(() => {
  const v = normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL);
  const c = caseFor(v, 0);
  assert.equal(c.loadCases.length, 3);
  c.loadCases.forEach((lc, k) => assert.deepEqual(lc.loads, CAESAR[k].wrc, lc.name));
  // The sustained case is the γ = 48 example (entered in WRC axes, N·mm): the same stresses.
  const viaGlobal = calculateWrc537Cases(c).cases[0].result.governing;
  const direct = calculateWrc537Cases(normalizeCase(EXAMPLE_CASES.CAESAR_GAMMA48)).cases[0].result.governing;
  near(viaGlobal.stressIntensity, direct.stressIntensity, 1e-9, 'sustained SI');
  assert.equal(viaGlobal.location, direct.location);
  // Moved a quarter turn: the global loads stay, the WRC loads follow the new direction.
  const turned = { ...v, attachments: [{ ...v.attachments[0], attachmentAngle: 90 }] };
  const ct = caseFor(turned, 0);
  assert.deepEqual(ct.loadCases[0].global, c.loadCases[0].global);
  nearLoads(ct.loadCases[0].loads, toWrcLoads(CAESAR[0].global, frameAt(caesarAxes, 90)), 1e-9, 'turned');
  assert.notEqual(ct.loadCases[0].loads.P, c.loadCases[0].loads.P);
  // Units: SI → US → SI gives the same global loads (to rounding), in lbf and ft·lbf on the way.
  const us = convertCaseUnits(c, 'US');
  assert.equal(us.forceUnit, 'lbf');
  near(us.loadCases[0].global.Fx, -161 / 4.4482216152605, 1e-9, 'Fx in lbf');
  const back = convertCaseUnits(us, 'SI');
  nearLoads(back.loadCases[1].global, CAESAR[1].global, 1e-9, 'SI → US → SI');
  // A case in WRC axes is not touched.
  const plain = normalizeCase(EXAMPLE_CASES.LUG_200X100);
  assert.equal(withGlobalLoads(plain), plain);
  assert.deepEqual(plain.axes, DEFAULT_AXES);
  // A saved file keeps the axes and the global loads.
  const reopened = vesselFromFile(JSON.parse(JSON.stringify(vesselFile(v))));
  assert.deepEqual(reopened.shell.axes, caesarAxes);
  assert.deepEqual(caseFor(reopened, 0).loadCases[2].global, CAESAR[2].global);
}, 'the model: the check vessel calculates as the γ = 48 example; moving, units and files keep the global loads');

// 7. The report.
ok(() => {
  const c = caseFor(normalizeVessel(EXAMPLE_VESSELS.CAESAR_GLOBAL), 0);
  const report = (global) => buildWrcReportHtml(calculateWrc537Cases(c), { vessel: { name: 'N1', count: 1, others: [], global } });
  const html = report({ axes: c.axes, angle: c.attachmentAngle, cases: c.loadCases });
  assert.match(html, /data-role="report-global"/);
  assert.match(html, /<th class="n">Fx \(N\)<\/th>/);
  assert.match(html, /<th class="n">Mz \(N·m\)<\/th>/);
  assert.ok(html.includes('<td class="n">-4936</td>'), 'the expansion Fz as entered');
  assert.ok(html.includes('shell axis (0.000, 1.000, 0.000), N1 (1.000, 0.000, 0.000)'), 'the direction cosines');
  assert.ok(html.includes('P = F·n'), 'the conversion');
  assert.ok(html.includes('<td class="n">8657</td>'), 'the converted Mt in the WRC table');
  assert.doesNotMatch(report(null), /report-global/, 'nothing when no case is in global axes');
}, 'the report shows the global loads, the axes, the direction cosines and the conversion');

console.log(`wrc vessel axes: ${passed} checks passed (CAESAR II conversion exact on 3 load cases; hand cases; inverse; model)`);
