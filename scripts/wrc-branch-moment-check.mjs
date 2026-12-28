/**
 * Branch connection, the moment check to B31.3 (src/app/branch/branch-moments.js, branch-b31j.js; docs/BRANCH.md section 7).
 * Criteria set before the run (2026-12-27):
 *  M1. The ASME B31J factors, both editions, pad and no pad: a second path (below, the printed equations as a table of coefficients and
 *      powers, not sharing code) within 1e-12 on 144 geometries and three angles; and the review's case 5A worked by hand.
 *  M2. Published numbers: ASME B31.3-2006, Appendix S, Example 3 (as recorded in the owner's LFEA repository): two pipe points, a tee's
 *      run and a reducing tee's branch within 0.1 %, and the allowable range SA.
 *  M3. The review's cases 5A and 5B with 5, 3 and 2 kN·m: every stress as worked by hand outside this app.
 *  M4. Allowables: the lower pipe's S, W, 1.33 Sh, f and its limits; the sustained index and its thin-wall divisor.
 *  M5. The verdict: passes, fails, or not settled when the two editions disagree; another source that ends the other way is named.
 *  M6. With every moment blank nothing changes: no check, the same pressure result and record; an old saved case opens blank.
 *  M7. A started row asks for its blanks; what B31J does not cover is refused with its reason; walls less corrosion where they belong.
 *  M8. The cold allowable fills from the database, follows the material, and is left alone once typed or cleared.
 *  M9. The page's words and the record hold the check; the fatigue screen takes the range that was typed.
 */
import assert from 'node:assert/strict';
import { B31J_EDITIONS, b31jFactors, b31jProblems } from '../src/app/branch/branch-b31j.js';
import { DEFAULT_BRANCH_CASE, normalizeBranchCase, runBranchCase, withBranchInput } from '../src/app/branch/branch-case.js';
import { branchFeSpec } from '../src/app/branch/branch-fe-spec.js';
import { momentStates } from '../src/app/branch/branch-moment-inputs.js';
import { momentInputsHtml, momentSectionHtml, momentVerdict, momentVerdictHtml, momentsMissing } from '../src/app/branch/branch-moment-view.js';
import { MOMENT_LIMITS, branchMoments, combinedStress, effectiveModulus, pipeSection, rangeFactor, sustainedIndex } from '../src/app/branch/branch-moments.js';
import { buildBranchRecordHtml } from '../src/app/branch/branch-record.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const rel = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1e-9, Math.abs(b)), `${what}: ${a} vs ${b}`);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.006, `${what}: ${a} vs ${b}`);

// M1. The second path. A row: [polynomial of d/D [c0, c1, c2, c3], power of the slenderness, power of t/T, power of d/D].
const P1 = [1, 0, 0, 0];
const TEE = { ib: [P1, 2 / 3, 0.7, 0.18, 0.33], ob: [P1, 2 / 3, 0.37, 0.37, 0.42], tb: [P1, 2 / 3, 1.1, 1.1, 0.42], ir: [P1, 0.35, -0.52, 0.72, 0.98], or: [P1, 0.29, -0.53, 1.95, 0.61], tr: [P1, 2 / 3, -0.5, 1, 0.34] };
const PLAIN = { ib: [[0.038, 1.45, -2.39, 1.34], 0.76, 0.74, 0, 1], ob: [[0.038, 2, 2, -3.1], 2 / 3, 1, 0, 1], tb: [P1, 0.8, 0.29, 2, 0.45], or: [[0, 1, -2.7, 2.62], 0.43, -0.7, 0, 1], tr: [P1, 0.46, -0.45, 1.37, 1.2] };
const PAD = { ib: [[0, 3.33, -5.49, 2.94], 0, 0.3, 0, 1], ob: [[0, 2.86, 2.4, -4.34], 0, 0.3, 0, 1], tb: [P1, 0, 0.3, 2, 0.642], or: [[0, 1.29, -2.87, 2.39], 0.35, -0.25, 0, 1], tr: [P1, 2 / 3, -0.6, 1.4, 0.36] };
const val = ([p, a, b, c, k], slender, tT, dD) => k * (p[0] + dD * (p[1] + dD * (p[2] + dD * p[3]))) * Math.exp(a * Math.log(slender) + b * Math.log(tT) + c * Math.log(dD));
function second({ Do, T, Db, t, tp = 0 }, edition, angle) {
  const [R, r] = [(Do - T) / 2, (Db - t) / 2];
  const [q, y, x] = [R / T, t / T, r / R];
  const late = edition === '2023';
  const at = (table, key, s, yMin = 0, xMin = 0) => val(table[key], s, y < yMin ? yMin : y, x < xMin ? xMin : x);
  const tee = Object.fromEntries(Object.keys(TEE).map((k) => [k, at(TEE, k, q, late && k.endsWith('b') ? 0.6 : 0)]));
  const lift = (a, b, c) => (y > 0.85 || x >= 1 || 2 * q < 25 ? 1 : Math.max((a * y + b * y * y + c) * (2 * q) ** 0.34, 1));
  const bound = (i, cap) => {
    const j = Object.fromEntries(Object.keys(i).map((k) => [k, Math.max(cap ? Math.min(i[k], cap[k]) : i[k], tee[k], 1)]));
    if (j.ob < j.ib) j.ob = j.ib;
    if (j.ir < j.or) j.ir = j.or;
    return j;
  };
  const plain = bound({
    ib: at(PLAIN, 'ib', q, 1), ob: at(PLAIN, 'ob', q, late ? 0.6 : 0.85) * lift(0.75, -0.89, 0.18), tb: at(PLAIN, 'tb', q), or: at(PLAIN, 'or', q, 0.5, 0.5), tr: at(PLAIN, 'tr', q, 0.15),
    ir: Math.max(1.5, 1.2 * (late ? x : Math.sqrt(x)) * q ** 0.4 / y ** 0.35),
  });
  let out = plain;
  if (tp) {
    const thick = T + Math.min(tp, 1.5 * T) / 2;
    const [s, m] = [R / thick, (T * Math.cbrt(R) ** 2) / Math.cbrt(thick) ** 5];
    out = bound({
      ib: m * at(PAD, 'ib', s), ob: m * at(PAD, 'ob', s, 0.85) * lift(1.07, -1.08, 0.026), tb: m * at(PAD, 'tb', s), or: at(PAD, 'or', s), tr: at(PAD, 'tr', s),
      ir: Math.max(1.5, s ** 0.45 * (late ? x / y ** 0.34 : x ** 0.54 * y ** 0.34)),
    }, plain);
  }
  if (angle < 85) out = { ...out, tb: out.ob };
  return out;
}
const flat = (i) => ({ ib: i.branch.inPlane, ob: i.branch.outOfPlane, tb: i.branch.torsion, ir: i.run.inPlane, or: i.run.outOfPlane, tr: i.run.torsion });
{
  let n = 0;
  for (const T of [4, 7, 12, 25]) for (const share of [0.15, 0.45, 0.8, 1]) for (const wall of [0.1, 0.55, 0.8, 1.3].slice(1)) for (const tp of [0, 0.7, 2]) {
    const g = { Do: 323.8, T, Db: 323.8 * share, t: T * wall, tp: tp * T };
    for (const angle of [90, 85, 60]) for (const e of B31J_EDITIONS) {
      const a = flat(b31jFactors({ runOutsideDiameter: g.Do, runWall: g.T, branchOutsideDiameter: g.Db, branchWall: g.t, pad: g.tp ? { T: g.tp } : null, angle }, e));
      const b = second(g, e, angle);
      for (const k of Object.keys(b)) rel(a[k], b[k], 1e-12, `${JSON.stringify(g)} ${angle} ${e} ${k}`);
    }
    n += 1;
  }
  assert.equal(n, 144);
  // Case 5A by hand: R 157.135, r 80.595, R/T 16.4885, d/D 0.512903, t/T 0.746065. In-plane [0.038 + 0.743709 − 0.628732 + 0.180802]·8.4163.
  const five = { runOutsideDiameter: 323.8, runWall: 9.53, branchOutsideDiameter: 168.3, branchWall: 7.11 };
  const [old, late] = B31J_EDITIONS.map((e) => flat(b31jFactors(five, e)));
  rel(old.ib, 2.80876, 1e-5, '5A in-plane'); rel(old.ob, 6.45172, 1e-5, '5A out-of-plane 2017, t/T taken as 0.85'); rel(late.ob, 5.66283, 1e-5, '5A out-of-plane 2023, its own t/T'); rel(old.tb, 1.0236, 1e-4, '5A torsion');
  assert.throws(() => b31jFactors(five, '2008'), /No ASME B31J 2008/u);
  ok('M1. the ASME B31J factors of both editions on 144 geometries at three angles, by a second path, and case 5A by hand');
}

// M2. Published: a header NPS 24 STD, branches NPS 20 STD, welding tees with Table D300's h = 3.1 T/r. MPa and kN·m as printed.
{
  const [head, line] = [pipeSection(609.6, 9.53), pipeSection(508, 9.53)];
  const straight = { inPlane: 1, outOfPlane: 1, torsion: 1, axial: 1 };
  const io = 0.9 / ((3.1 * 9.53) / ((609.6 - 9.53) / 2)) ** (2 / 3);
  const tee = { ...straight, inPlane: 0.75 * io + 0.25, outOfPlane: io };
  const M = (Mi) => ({ Mi, Mo: 0, Mt: 0 });
  rel(combinedStress(M(147.47), straight, head).S, 55.61, 1e-3, 'point 10');
  rel(combinedStress(M(45.9), straight, line).S, 25.155, 1e-3, 'point 110');
  rel(combinedStress(M(-147.47), tee, head).S, 189.945, 1e-3, 'point 20, the tee\'s run');
  rel(combinedStress(M(45.9), tee, line, effectiveModulus(508, 9.53, 9.53, tee.inPlane)).S, 84.36, 1e-3, 'point 30, the reducing branch on its effective modulus');
  rel(1.2 * (1.25 * 137.857 + 0.25 * 138.047), 248.2, 1e-4, 'SA with its f of 1.2');
  assert.equal(effectiveModulus(100, 4, 9, 1.5), Math.PI * 48 ** 2 * 6, 'Ts is ii·Tb where that is less than the run\'s wall');
  ok('M2. ASME B31.3-2006, Appendix S, Example 3: four published stresses within 0.1 %, and SA');
}

// The review's case 5A: NPS 12 STD, NPS 6 Sch 40, A106 Gr.B, 150 °C, 2 MPa, 90 degrees, no pad; 5B with a pad 300 × 9.53 mm.
const steps = (c, list) => list.reduce((now, [path, v]) => withBranchInput(now, path, v), c);
const row = (leg, kind, [Mi, Mo, Mt, F] = [5, 3, 2]) => [['Mi', Mi], ['Mo', Mo], ['Mt', Mt], ...(F === undefined ? [] : [['F', F]])].map(([a, v]) => [`moments.${leg}.${kind}.${a}`, v]);
const A = steps(normalizeBranchCase({}), [['design.pressure', 2], ['design.angle', 90], ['design.temperature', 150], ['run.nps', '12'], ['run.schedule', 'B36.10M:9.53'], ['branch.nps', '6'], ['branch.schedule', 'B36.10M:7.11'], ['run.grade', 'A106 Gr.B'], ['pad.on', false]]);
const B = steps(A, [['pad.on', true], ['pad.outsideDiameter', 300], ['pad.thickness', 9.53]]);
const moments = (c, list = []) => runBranchCase(steps(c, list)).moments;
const stepsIn = (html) => (html.match(/<tr><td>2\.\d+<\/td>/gu) ?? []).length;
assert.deepEqual(normalizeBranchCase(steps(A, row('branch', 'sustained'))).moments.branch.sustained, { Mi: 5, Mo: 3, Mt: 2, F: '' }, 'a saved case keeps its moments');
const only = (m, leg, kind) => { assert.ok(m?.ok, `a result for ${leg} ${kind}: ${m?.reasons}`); return m.rows.find((r) => r.leg === leg && r.kind === kind); };

// M3. Worked by hand (Z of the branch 139,230 mm³, A 3,600.5 mm²; 2 MPa on the bore 10.357 MPa).
{
  const m = moments(A, [...row('branch', 'sustained'), ...row('branch', 'displacement')]);
  const S = only(m, 'branch', 'sustained');
  const E = only(m, 'branch', 'displacement');
  near(S.by['b31j-2017'].Sa, 10.357, 'Sa'); near(S.by['b31j-2017'].Sb, 128.816, 'Sb'); near(S.by['b31j-2017'].St, 7.182, 'St'); near(S.by['b31j-2017'].S, 139.913, 'SL 2017'); near(S.by['b31j-2023'].S, 129.888, 'SL 2023');
  near(E.by['b31j-2017'].S, 172.383, 'SE 2017'); near(E.by['b31j-2023'].S, 158.993, 'SE 2023');
  near(m.allowables.SA, 206.845, 'SA'); near(S.limit, 137.88, 'Sh');
  assert.equal(E.stress, E.by['b31j-2017'].S, 'the higher edition is the one shown');
  // Beside it: EPRI i 2.7523 / 7.4837 / 1.0244 on the same Z, and Table D300 i 4.6228 / 5.8304 on Ze = π·80.595²·9.53 = 194,473 mm³.
  near(E.by.epri.S, Math.hypot((Math.hypot(2.7523 * 5, 7.48366 * 3) * 1e6) / 139230.317, (1.02436 * 2e6) / 139230.317), 'SE by EPRI');
  near(E.by.d300.S, Math.hypot((Math.hypot(4.622775 * 5, 5.830367 * 3) * 1e6) / 194472.847, 2e6 / 139230.317), 'SE by Table D300');
  // Occasional: its own stress, without the pressure, on top of SL.
  const O = only(moments(A, [...row('branch', 'sustained', [1, 1, 1]), ...row('branch', 'occasional', [2, 0, 0])]), 'branch', 'occasional').by['b31j-2017'];
  const alone = only(moments(A, row('branch', 'sustained', [1, 1, 1])), 'branch', 'sustained').by['b31j-2017'];
  near(O.S - alone.S, (0.75 * 2.80876 * 2e6) / 139230.317, 'the occasional loads add their own stress');
  // The pad by Sketch 2.2: i 1.99348 in-plane, 4.74832 out-of-plane (4.7483·max(1, 0.73)), 1 in torsion. The run by its own Z.
  const pad = moments(B, [...row('branch', 'sustained'), ...row('run', 'displacement', [20, 0, 0])]);
  near(only(pad, 'branch', 'sustained').stress, 104.998, '5B SL');
  rel(only(pad, 'run', 'displacement').by['b31j-2017'].S, (1.882004 * 20e6) / pipeSection(323.8, 9.53).Z, 1e-5, 'the run on its own section modulus');
  assert.deepEqual(only(pad, 'branch', 'sustained').by.epri, { why: 'for a branch without a pad only' });
  // Axial: out-of-plane i for the range, 1 for sustained loads; it never lowers the pressure's own.
  const pull = only(moments(A, row('branch', 'displacement', [0, 0, 0, 30])), 'branch', 'displacement').by['b31j-2017'];
  near(pull.S, (6.45172 * 30e3) / pipeSection(168.3, 7.11).A, 'the range\'s force on i_o');
  const force = (F) => only(moments(A, row('branch', 'sustained', [0, 0, 0, F])), 'branch', 'sustained').by['b31j-2017'].S;
  near(force(30), 10.357 + 30e3 / 3600.4565, 'a pull adds to the pressure'); near(force(-30), 10.357, 'a push does not take from it'); assert.ok(force(-90) > 20, 'a push larger than the pressure\'s force counts by itself');
  for (const signs of [[-5, 3, 2], [5, -3, -2]]) near(only(moments(A, row('branch', 'sustained', signs)), 'branch', 'sustained').stress, 139.913, 'signs of moments');
  ok('M3. cases 5A and 5B: sustained, occasional and displacement stresses as worked by hand, on the branch and the run');
}

// M4. Allowables.
{
  const base = [...row('branch', 'sustained'), ...row('branch', 'occasional'), ...row('branch', 'displacement')];
  const m = moments(A, [...base, ['branch.S', 120], ['moments.Sc', 130]]);
  near(only(m, 'branch', 'sustained').limit, 120, 'the lower S'); near(only(m, 'branch', 'occasional').limit, 159.6, '1.33 Sh'); near(m.allowables.SA, 192.5, 'SA');
  near(moments(A, [...base, ['run.W', 0.9]]).allowables.Sh, 124.092, 'W below 1 lowers Sh'); near(moments(A, [...base, ['run.E', 0.8]]).allowables.Sh, 137.88, 'E does not');
  for (const [N, f] of [['', 1], [1, 1], [7000, 1], [8000, 1], [64000, 0.5], [1e9, 0.15]]) rel(rangeFactor(N), f, 1e-9, `f at ${N}`);
  near(moments(A, [...base, ['moments.cycles', 64000]]).allowables.SA, 206.845 / 2, 'SA with cycles');
  assert.equal(sustainedIndex(1.2, 40), 1); rel(sustainedIndex(4, 40), 3, 1e-12, '0.75 i'); rel(sustainedIndex(4, 80), 3 / 0.82, 1e-12, 'over 50'); assert.equal(sustainedIndex(4, 50), 3);
  ok('M4. the lower allowable, W, 1.33 Sh, f and the sustained index');
}

// M5. The verdict.
{
  const both = moments(A, [...row('branch', 'sustained'), ...row('branch', 'displacement')]);
  assert.equal(both.status, 'EDITION'); assert.equal(only(both, 'branch', 'sustained').status, 'EDITION'); assert.equal(only(both, 'branch', 'displacement').status, 'PASS');
  const v = momentVerdict(both);
  assert.equal(v.state, 'fail', 'not settled is not a pass');
  assert.match(`${v.head}: ${v.text}`, /^Not settled for the moments: the two editions of ASME B31J give different answers\. Branch, sustained, against 137\.9 MPa: 139\.9 MPa by ASME B31J-2017, which fails; 129\.9 MPa by ASME B31J-2023, which passes\./u);
  const pass = moments(A, row('branch', 'displacement'));
  assert.deepEqual([pass.status, pass.unchecked, pass.rows[0].others], ['PASS', ['run'], []]);
  assert.match(momentVerdict(pass).text, /Highest: Branch, displacement range, 172\.4 MPa against 206\.8 \(ratio 0\.833\)\. The run is not checked/u);
  assert.equal(momentVerdict(pass).beside, '');
  // At 5.7 and 3.42 kN·m B31J still passes and EPRI's factors would not; Table D300 passes a padded branch that B31J fails.
  const epri = moments(A, row('branch', 'displacement', [5.7, 3.42, 2]));
  assert.deepEqual([epri.status, epri.rows[0].others], ['PASS', ['epri']]);
  assert.match(momentVerdict(epri).beside, /^Another source of factors changes a verdict\. Branch, displacement range: 2\d\d\.\d MPa by EPRI TR-110996, which would fail\. They do not set the verdict here\.$/u);
  const d300 = moments(B, row('branch', 'sustained', [7, 4.5, 2]));
  assert.deepEqual([d300.status, d300.rows[0].others], ['FAIL', ['d300']]); assert.match(momentVerdict(d300).beside, /B31\.3 Table D300 \(before B31J\), which would pass/u);
  assert.equal(moments(A, [...row('branch', 'sustained'), ...row('run', 'sustained', [400, 0, 0])]).status, 'FAIL', 'one failure outweighs an unsettled row');
  // At exactly the limit it passes.
  const S = only(pass, 'branch', 'displacement').stress; const at = (limit) => branchMoments({ P: 2, angle: 90, run: { D: 323.8, T: 9.53, S: 4 * limit, W: 1, c: 0 }, branch: { D: 168.3, T: 7.11, S: 4 * limit, W: 1, c: 0 }, moments: { ...steps(A, row('branch', 'displacement')).moments, Sc: 1e-9 } }).status;
  assert.deepEqual([at(S * 1.000001), at(S * 0.999999)], ['PASS', 'EDITION']);
  ok('M5. passes, fails, and is not settled when the editions disagree; the sources that end the other way are named');
}

// M6. Blank moments.
{
  const at = new Date(Date.UTC(2026, 11, 27));
  const fresh = runBranchCase(normalizeBranchCase({}));
  assert.equal(fresh.moments, null); assert.deepEqual([momentVerdictHtml(null), momentSectionHtml(null), momentsMissing(null)], ['', '', []]);
  const saved = structuredClone(A); delete saved.moments; saved.version = 2;
  const opened = runBranchCase(saved);
  assert.deepEqual(opened.case, A, 'a case saved before this opens with its values and blank moments'); assert.equal(opened.moments, null);
  near(opened.reinforcement.required, 363.91, '5A A1'); near(opened.reinforcement.available, 1141.06, '5A available');
  const html = buildBranchRecordHtml(saved, { generatedAt: at });
  assert.ok(!/[Mm]oments on the connection|Cold allowable|B31J-20/u.test(html), 'nothing of the moments in the record'); assert.equal(stepsIn(html), 14);
  const typed = steps(A, [...row('branch', 'sustained', [50, 30, 20])]);
  assert.deepEqual(runBranchCase(typed).reinforcement, opened.reinforcement, 'the pressure check does not change'); assert.deepEqual([runBranchCase(typed).d300, runBranchCase(typed).epri], [opened.d300, opened.epri]);
  assert.deepEqual(branchFeSpec(typed), branchFeSpec(A), 'nor does the FE model');
  assert.deepEqual(normalizeBranchCase({ moments: { branch: { sustained: { Mi: 'x', Mo: '4', Mt: null }, other: 3 }, run: 7, Sc: {} } }).moments.branch.sustained, { Mi: '', Mo: 4, Mt: '', F: '' });
  assert.equal(DEFAULT_BRANCH_CASE.moments.branch.sustained.Mi, '');
  ok('M6. with every moment blank the case, the pressure result, the FE model and the record are as before');
}

// M7. What is asked for and what is refused.
{
  const why = (c, list) => { const m = moments(c, list); assert.equal(m.ok, false); return m.reasons.join(' '); };
  assert.equal(why(A, [['moments.branch.sustained.Mi', 5]]), 'Input required for the moments: Branch, sustained: out-of-plane moment; Branch, sustained: torsion moment. Type 0 for none.');
  assert.match(why(A, row('run', 'occasional')), /Run, sustained: its moments, which the occasional loads add to/u);
  assert.match(why(A, [['run.grade', ''], ...row('branch', 'displacement')]), /Cold allowable Sc/u); assert.match(why(A, [...row('branch', 'displacement'), ['moments.cycles', 0]]), /Displacement cycles, more than 0/u);
  assert.equal(moments(A, row('branch', 'sustained', [0, 0, 0]))?.status, 'PASS', 'a 0 is an answer');
  assert.match(why(A, [...row('branch', 'sustained'), ['run.wall', 200]]), /The run pipe cannot exist/u); assert.match(why(A, [...row('branch', 'sustained'), ['design.pressure', '']]), /design pressure/u);
  assert.match(why(A, [...row('branch', 'sustained'), ['branch.corrosionAllowance', 8]]), /The branch pipe has no wall left after its corrosion allowance/u); assert.match(why(A, [...row('branch', 'sustained'), ['branch.S', '']]), /branch pipe's allowable/u);
  // B31J's own limits: the tab's starting example is at 45 degrees with d/D 0.675.
  assert.match(why(normalizeBranchCase({}), row('branch', 'sustained')), /^The branch is at 45 degrees: off square by more than 5 degrees, ASME B31J needs D\/T below 50 and d\/D of 0\.6 or less, and here they are 48\.5 and 0\.675\.$/u);
  assert.equal(moments(A, [...row('branch', 'sustained'), ['design.angle', 60]]).ok, true, 'd/D 0.513 and D/T 33 at 60 degrees');
  const g = (Do, T, Db, t, angle = 90) => b31jProblems({ runOutsideDiameter: Do, runWall: T, branchOutsideDiameter: Db, branchWall: t, angle });
  assert.deepEqual([g(1010, 10, 100, 5), g(101, 1, 50, 5), g(100, 5, 80, 0.8), g(100, 5, 100, 5)], [[], [], [], []]); assert.match(g(1030, 10, 100, 5)[0], /R\/T is 51/u); assert.match(g(500, 10, 103, 1)[0], /r\/t is 51/u); assert.match(g(100, 5, 110, 5)[0], /d\/D is 1\.105/u); assert.match(g(300, 10, 100, 5, 44)[0], /none|no factors below 45/u);
  // Corrosion: off A and Z for sustained loads, not for the range, and never off the walls of i.
  const thin = [...row('branch', 'sustained'), ...row('branch', 'displacement'), ['branch.corrosionAllowance', 1.5], ['run.corrosionAllowance', 1.5]];
  const [c, n] = [moments(A, thin), moments(A, [...row('branch', 'sustained'), ...row('branch', 'displacement')])];
  assert.deepEqual(c.factors, n.factors, 'i on the nominal walls'); near(only(c, 'branch', 'displacement').stress, only(n, 'branch', 'displacement').stress, 'the range on the nominal section');
  near(only(c, 'branch', 'sustained').by['b31j-2017'].Z, pipeSection(168.3, 5.61).Z, 'Z less corrosion'); near(only(c, 'branch', 'sustained').by['b31j-2017'].A, pipeSection(168.3, 5.61).A, 'A less corrosion');
  ok('M7. blanks are asked for, B31J\'s limits are kept with their reason, and corrosion is taken where it belongs');
}

// M8. The cold allowable.
{
  assert.equal(steps(A, row('branch', 'sustained')).moments.Sc, '', 'not filled while no range is typed');
  const c = steps(A, row('branch', 'displacement'));
  assert.equal(c.moments.Sc, 137.9); assert.match(momentStates(c)['moments.Sc'].text, /^Source: ASME B31\.3, 2022, Table A-1, p\. 175, line 31 \(A106 Gr\.B, 20 ksi, up to 100 °F\)$/u);
  assert.equal(steps(c, [['branch.grade', 'A312 TP316L']]).moments.Sc, 115.14, 'the lower of the two'); assert.equal(steps(c, [['run.grade', '']]).moments.Sc, '');
  assert.equal(steps(c, [['moments.Sc', 100], ['run.grade', 'A312 TP316L']]).moments.Sc, 100, 'a typed one stays'); assert.equal(steps(c, [['moments.Sc', '']]).moments.Sc, '', 'and a cleared one');
  assert.equal(momentStates(steps(c, [['moments.Sc', '']]))['moments.Sc'].state, 'required'); assert.equal(momentStates(A)['moments.Sc'].state, 'empty');
  ok('M8. the cold allowable fills, follows the materials, and is left alone once typed');
}

// M9. The page's words and the record.
{
  const c = steps(A, [...row('branch', 'sustained'), ...row('branch', 'displacement'), ...row('run', 'sustained', [20, 5, 0])]);
  const m = runBranchCase(c).moments;
  const section = momentSectionHtml(m);
  assert.equal(section.split('data-moment-row=').length - 1, 3); assert.match(section, /momentsToFatigue/u); assert.ok(!/momentsToFatigue/u.test(momentSectionHtml(moments(A, row('branch', 'sustained')))), 'no range, no button');
  for (const s of MOMENT_LIMITS) assert.ok(section.includes(s.replaceAll('\'', '&#39;')), s);
  assert.match(momentVerdictHtml(m), /data-status="EDITION"/u); assert.match(momentVerdictHtml(m), /shoe__verdict--bad/u);
  assert.equal(momentInputsHtml({ prefix: 'branch', attr: 'data-bk' }).split('data-bk="moments.').length - 1, 26 + 7, 'two legs of three rows of four, Sc and N; then the seven of the code (wrc-code-values-check)');
  const html = buildBranchRecordHtml(c, { generatedAt: new Date(Date.UTC(2026, 11, 27)) });
  assert.match(html, /data-role="record-moment-verdict" class="fail">Not settled for the moments/u); assert.match(html, /Branch, sustained: in-plane<\/td><td class="n">5<\/td><td>kN·m<\/td><td>Typed/u);
  assert.equal(stepsIn(html), 14 + 6, 'two legs\' factors, SA and three checks'); assert.match(html, /Sa 10\.4, Sb 128\.8, St 7\.2: 139\.9 MPa/u); assert.match(html, /data-role="record-moment-bars"/u);
  assert.match(html, /data-role="record-verdict" class="pass">Adequate for internal pressure/u, 'the pressure verdict is its own'); assert.ok(html.includes('were not read in the code itself'));
  ok('M9. the page and the record hold the moment check beside an unchanged pressure verdict');
}
console.log(`${checks} checks passed`);
