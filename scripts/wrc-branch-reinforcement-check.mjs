/**
 * Branch connection, the hand numbers (src/app/branch/branch-reinforcement.js, branch-sif.js, branch-case.js).
 * Criteria set before the run (2026-12-19):
 *  H1. The CRF workbook PEC-EN-VSS-L-3478's own example (Appendix 1, row 35; its cached values, read with openpyxl):
 *      every intermediate and the verdict within 1e-9 (relative).
 *  H2. A second, separately written path through B31.3 304.3.3 (below, not sharing code) on three more cases (90
 *      degrees with corrosion and no pad; 60 degrees with Sb < Sh; a pad thicker than the zone, which cuts the branch
 *      fillet): within 1e-9.
 *  H3. B31.3 304.3.1 limits and the input refusals are reported.
 *  H4. The i and k equations (B31.3 Table D300 and EPRI TR-110996) against values worked by hand here.
 */
import assert from 'node:assert/strict';
import { branchReinforcement, minimumWall, pressureThickness, WORKBOOK_EXAMPLE, BRANCH_HAND_LIMITS } from '../src/app/branch/branch-reinforcement.js';
import { b31_3TableD300, epriBranchFactors } from '../src/app/branch/branch-sif.js';
import { DEFAULT_BRANCH_CASE, branchFieldStates, runBranchCase, normalizeBranchCase } from '../src/app/branch/branch-case.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const rel = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);

// H1. The workbook's cached values.
{
  const r = branchReinforcement(WORKBOOK_EXAMPLE);
  const cached = {
    th: 0.21546659233210397, tb: 0.1463329263431936, Th: 2.975, Tb: 2.6687499999999997, Tr: 2.975, L4: 7.4375,
    d1: 154.09624529007837, d2: 154.09624529007837, Dreff: 228, Treff: 2.975, tc: 2.135, tr: 1.7,
  };
  for (const [k, v] of Object.entries(cached)) rel(r[k], v, 1e-9, k);
  const areas = { A1: 42.92740716066354, A2: 425.23373687415796, A3: 53.06264197846279, A4: 212.3037347167468, padArea: 197.4072847167468, branchWeld: 9.116449999999999, padWeld: 5.779999999999999 };
  for (const [k, v] of Object.entries(areas)) rel(r.areas[k], v, 1e-9, k);
  rel(r.available, 690.6001135693675, 1e-9, 'A2 + A3 + A4');
  assert.equal(r.adequate, true, 'the workbook says YES');
  assert.equal(r.inRange, true);
  ok('H1. CRF workbook example: th, tb, Th, Tb, L4, d1, d2, A1 to A4 and the verdict as its cached values');
}

// H2. A second path, written from B31.3 304.3.3 without the module's code.
function second({ P, angle, header: h, branch: b, pad }) {
  const s = Math.sin((angle / 180) * Math.PI);
  const tmin = (x) => x.T * (1 - x.millPercent / 100) - (x.millMm || 0);
  const tp = (x) => (P * x.D) / (2 * (x.S * x.E * x.W + P * x.Y));
  const th = tp(h); const tb = tp(b);
  const Th = tmin(h); const Tb = tmin(b);
  const Tr = pad ? pad.T * (1 - h.millPercent / 100) : 0;
  const zone = Math.min(2.5 * (Th - h.c), 2.5 * (Tb - b.c) + Tr);
  const hole = (b.D - 2 * (Tb - b.c)) / s;
  let half = Math.max(hole, Tb - b.c + Th - h.c + hole / 2);
  if (half > h.D) half = h.D;
  const need = th * hole * (2 - s);
  const run = (2 * half - hole) * (Th - th - h.c);
  let br = (2 * zone * (Tb - tb - b.c)) / s;
  if (b.S < h.S) br *= b.S / h.S;
  let extra = 0;
  if (pad) extra += Math.min(Tr, zone) * (Math.min(pad.D, 2 * half) - b.D / s);
  const leg1 = Math.min(0.7 * b.T, 6) / Math.SQRT1_2; // fillet leg from the throat
  let w1 = leg1 * leg1; // two fillets, each half a square of the leg
  const top = Tr + leg1;
  if (top > zone) w1 = Tr >= zone ? 0 : w1 - (top - zone) ** 2;
  extra += w1;
  if (pad) {
    const leg2 = (0.5 * pad.T) / Math.SQRT1_2;
    let w2 = leg2 * leg2;
    const out = pad.D / 2 + leg2;
    if (out > half) w2 = pad.D / 2 >= half ? 0 : w2 - (out - half) ** 2;
    extra += w2;
  }
  return { th, tb, Th, Tb, L4: zone, d1: hole, d2: half, A1: need, available: run + br + extra, ok: need <= run + br + extra };
}
const steel = (D, T, S = 138, c = 0) => ({ D, T, S, E: 1, W: 1, Y: 0.4, c, millPercent: 12.5, millMm: 0 });
const CASES = {
  'NPS 10 × NPS 6 at 90 degrees, c 1.5 mm, no pad': { P: 4, angle: 90, header: steel(273.1, 9.27, 138, 1.5), branch: steel(168.3, 7.11, 138, 1.5), pad: null },
  'NPS 12 × NPS 8 at 60 degrees, Sb below Sh, pad': { P: 2, angle: 60, header: steel(323.85, 9.53, 138, 3), branch: steel(219.1, 8.18, 120, 3), pad: { D: 300, T: 9.27 } },
  'NPS 6 × NPS 4 at 90 degrees, pad thicker than the zone': { P: 2, angle: 90, header: steel(168.3, 3.4), branch: steel(114.3, 3.05), pad: { D: 200, T: 10 } },
};
for (const [name, input] of Object.entries(CASES)) {
  const a = branchReinforcement(input);
  const b = second(input);
  for (const k of ['th', 'tb', 'Th', 'Tb', 'L4', 'd1', 'd2']) rel(a[k], b[k], 1e-9, `${name} ${k}`);
  rel(a.required, b.A1, 1e-9, `${name} A1`);
  rel(a.available, b.available, 1e-9, `${name} available`);
  assert.equal(a.adequate, b.ok, `${name} verdict`);
}
assert.ok(branchReinforcement(CASES['NPS 12 × NPS 8 at 60 degrees, Sb below Sh, pad']).areas.A3 < branchReinforcement(CASES['NPS 12 × NPS 8 at 60 degrees, Sb below Sh, pad']).areas.A3full, 'A3 cut by Sb/Sh');
assert.equal(branchReinforcement(CASES['NPS 6 × NPS 4 at 90 degrees, pad thicker than the zone']).areas.branchWeld, 0, 'a pad thicker than L4 leaves no branch fillet in the zone');
rel(minimumWall(10, 12.5), 8.75, 1e-12, 'mill %');
rel(pressureThickness(1, 100, 100, 1, 1, 0.4), 100 / (2 * 100.4), 1e-12, 'eq. 3a');
ok('H2. a second path through 304.3.3 agrees on three more cases (90 and 60 degrees, corrosion, Sb < Sh, pad over the zone)');

// H3. Limits and refusals.
{
  const base = CASES['NPS 10 × NPS 6 at 90 degrees, c 1.5 mm, no pad'];
  assert.ok(branchReinforcement({ ...base, angle: 40 }).applicability.some((t) => t.includes('45 degrees')));
  assert.ok(branchReinforcement({ ...base, branch: steel(323.85, 9.53) }).applicability.some((t) => t.includes('larger than the run')));
  assert.ok(branchReinforcement({ ...base, header: steel(610, 5.0), branch: steel(406.4, 5) }).applicability.some((t) => t.includes('half the run')));
  assert.equal(branchReinforcement({ ...base, P: 0 }).ok, false);
  assert.ok(branchReinforcement({ ...base, header: { ...base.header, millMm: 0.5 } }).reasons.some((t) => t.includes('not both')));
  assert.equal(BRANCH_HAND_LIMITS.length, 5);
  ok('H3. B31.3 304.3.1 limits (angle, Db/Dh, Dh/Th 100) and the refusals are reported');
}

// H4. The factor equations by hand.
{
  // Run 168.3 × 3.4: r2 = 82.45, h = 3.4/82.45 = 0.0412371; i_o = 0.9/h^(2/3) = 0.9/0.119361 = 7.5402; i_i = 5.9052.
  const u = b31_3TableD300({ runOutsideDiameter: 168.3, runWall: 3.4 });
  rel(u.h, 3.4 / 82.45, 1e-12, 'h unreinforced');
  rel(u.outOfPlane, 0.9 / (3.4 / 82.45) ** (2 / 3), 1e-12, 'i_o');
  rel(u.inPlane, 0.75 * u.outOfPlane + 0.25, 1e-12, 'i_i');
  rel(u.outOfPlane, 7.5402, 1e-4, 'i_o by hand');
  rel(u.inPlane, 5.9052, 1e-4, 'i_i by hand');
  const p = b31_3TableD300({ runOutsideDiameter: 168.3, runWall: 3.4, pad: { T: 3.4 } });
  rel(p.h, (5.1 ** 2.5) / (3.4 ** 1.5 * 82.45), 1e-12, 'h with pad');
  const thick = b31_3TableD300({ runOutsideDiameter: 168.3, runWall: 3.4, pad: { T: 6 } });
  rel(thick.h, (4.05 * 3.4) / 82.45, 1e-12, 'h with a pad over 1.5 T');
  // EPRI TR-110996 model 12 (ORNL-1): Do 10, T 0.1, do 5, t 0.05 in: R/T 49.5, r/t 49.5, r/R 0.5; D/T 99, d/D 0.5, d/t 99.
  const e = epriBranchFactors({ runOutsideDiameter: 10, runWall: 0.1, branchOutsideDiameter: 5, branchWall: 0.05 });
  rel(e.i.branch.inPlane, 0.515 * 49.5 ** 1.05 * 49.5 ** -0.387 * 0.5 ** 0.49, 1e-12, 'i_ib');
  rel(e.i.branch.outOfPlane, 1.28 * (0.64 - 0.0625) * 49.5 ** 1.4 * 49.5 ** -0.558 * 0.5 ** 0.4057, 1e-12, 'i_ob');
  rel(e.i.branch.torsion, Math.max(1, 0.85 * 49.5 * 49.5 ** -0.5 * 0.5 ** 2.1), 1e-12, 'i_tb');
  rel(e.k.inPlane, 0.488 * 99 ** 1.279 * 0.5 ** 0.391 * 99 ** -0.602, 1e-12, 'k_ib');
  rel(e.k.outOfPlane, 0.828 * (1.5 - 0.9375 + 0.125) * 99 ** 1.72 * 0.5 ** 0.5057 * 99 ** -0.717, 1e-12, 'k_ob');
  rel(e.k.torsion, 2.43 * 99 ** 0.751 * 0.5 ** 2.11 * 99 ** -0.553, 1e-12, 'k_tb');
  assert.equal(e.inRange, true);
  assert.equal(epriBranchFactors({ runOutsideDiameter: 10, runWall: 1.2, branchOutsideDiameter: 5, branchWall: 0.05 }).inRange, false, 'R/T below 9 is outside');
  // The tab's case: sources and the workbook example as the default.
  const c = normalizeBranchCase(DEFAULT_BRANCH_CASE);
  // The workbook's 6 in and 4 in Sch 10 pipes are the B36.10M ones; everything else is the workbook's own.
  const states = Object.entries(branchFieldStates(c));
  const inState = (s) => states.filter(([, v]) => v.state === s).map(([path]) => path).sort();
  assert.deepEqual(inState('database'), ['branch.outsideDiameter', 'branch.wall', 'run.outsideDiameter', 'run.wall']);
  assert.deepEqual(inState('choice'), ['branch.nps', 'branch.schedule', 'run.nps', 'run.schedule']);
  assert.deepEqual(inState('empty'), ['branch.grade', 'branch.seam', 'run.grade', 'run.seam']);
  assert.equal(inState('example').length, states.length - 12);
  const run = runBranchCase(c);
  rel(run.reinforcement.available, 690.6001135693675, 1e-9, 'tab default = workbook');
  assert.equal(branchFieldStates({ ...c, design: { ...c.design, angle: 90 } })['design.angle'].state, 'typed');
  ok('H4. B31.3 Table D300 (h, i_o, i_i, pad forms) and the EPRI TR-110996 equations as worked by hand; the tab starts from the workbook');
}
console.log(`${checks} checks passed`);
