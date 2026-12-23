/**
 * Stress categories at a junction (roadmap 1.2), without a shell solve:
 *  1. thin cylinder: the section forces of a cylinder under pressure give Pm = p·Rm/t exactly;
 *  2. thick cylinder (Lamé): the linearised wall against the closed-form membrane and bending, from the exact stresses
 *     and from the axisymmetric FE's;
 *  3. the skirt: its own linearised sections and this module's agree, and its category is the range screen's number;
 *  4. the limits: fed WRC 537's own stresses, the categories are the WRC 537 tab's code check, item by item;
 *  5. the Table 5.6 rows as the owner confirmed them, the rules by load type, and what a blank input does;
 *  6. what the page says.
 */
import assert from 'node:assert/strict';
import { JUNCTIONS, TABLE_5_6_ROWS, axisymmetricIntensity, lineariseWall, rowWords, sectionFromForces, sectionFromSurfaces, stressCategories, withMembrane } from '../src/core/stress-categories/index.js';
import { EXAMPLE_CASES, calculateWrc537 } from '../src/app/wrc/wrc-calc.js';
import { lameCylinder } from '../src/app/wrc/wrc-pressure.js';
import { addBlock, finishMesh, graded, locate, newBuilder, solveThermoelastic, stressIntensity } from '../src/app/skirt/skirt-axi.js';
import { linearise, skirtFeSpec, solveSkirtFe } from '../src/app/skirt/skirt-fe.js';
import { DEFAULT_SKIRT_CASE, feSkirtInput, normalizeSkirtCase, runSkirtCase, skirtFeComparison } from '../src/app/skirt/skirt-case.js';
import { skirtCategories } from '../src/app/stress-categories/skirt-categories.js';
import { categoriesHtml, categoriesReportHtml } from '../src/app/stress-categories/category-view.js';

const near = (a, b, rel, words) => assert.ok(Math.abs(a - b) <= rel * Math.max(1e-12, Math.abs(b)), `${words}: ${a} against ${b}`);

// 1. Thin cylinder: N = p·Rm around, p·Rm/2 along, no moment.
{
  const [p, Rm, t] = [2, 1000, 10];
  const s = sectionFromForces({ N: [p * Rm, (p * Rm) / 2, 0], M: [0, 0, 0], t });
  assert.deepEqual([...s.membrane], [200, 100, 0]);
  assert.equal(s.membraneIntensity, 200, 'thin cylinder: p·Rm/t');
  assert.equal(s.surfaceIntensity, 200, 'no bending, so the surface is the membrane');
  const c = stressCategories({ junction: 'NOZZLE_SHELL', sections: [{ id: 'A', label: 'A', section: s }], general: (p * Rm) / t, S: 250 });
  assert.equal(c.items[0].id, 'PM');
  assert.equal(c.items[0].value, 200);
  assert.equal(c.items[0].ratio, 0.8);
  // Bending alone: 6·M/t², one sign outside and the other inside; both ways to a section agree.
  const b = sectionFromForces({ N: [100, 0, 30], M: [500, -200, 40], t });
  assert.deepEqual([...b.bending], [30, -12, 2.4]);
  const back = sectionFromSurfaces({ outside: b.outside, inside: b.inside, t });
  for (const k of [0, 1, 2]) { near(back.N[k], b.N[k], 1e-12, 'N back'); near(back.M[k], b.M[k], 1e-12, 'M back'); }
  assert.equal(b.surface, 'outside');
  assert.equal(sectionFromForces({ N: [100, 0, 0], M: [-500, 0, 0], t }).surface, 'inside');
  // Tresca with principal stresses of one sign: the third, zero, counts.
  assert.equal(sectionFromForces({ N: [2000, 1500, 0], M: [0, 0, 0], t }).membraneIntensity, 200);
  near(withMembrane(b, [5, 7, 0]).membrane[1], b.membrane[1] + 7, 1e-12, 'a pressure added to the membrane');
  assert.equal(withMembrane(b, [5, 7, 0]).M[0], b.M[0]);
}

// 2. Lamé, ro/ri = 2: σθ = A + B/r², σr = A − B/r², σz = A.
const E = 200000;
const nu = 0.3;
{
  const [p, ri, ro] = [30, 100, 200];
  const [t, rm] = [ro - ri, (ro + ri) / 2];
  const A = (p * ri * ri) / (ro * ro - ri * ri);
  const B = A * ro * ro;
  const exact = {
    hoop: (p * ri) / t, radial: A - B / (ri * ro), axial: A,
    bending: (6 / (t * t)) * B * (Math.log(ro / ri) - rm * (1 / ri - 1 / ro)),
  };
  const at = (r) => [A - B / (r * r), A, A + B / (r * r), 0];
  near(at(ri)[2], lameCylinder(p, rm, t).inside.hoop, 1e-12, 'Lamé as the WRC tab has it');
  const wall = (n, stress) => lineariseWall(Array.from({ length: n }, (_, i) => stress(ri + (t * i) / (n - 1))), { r0: ri, r1: ro });
  const compare = (s, rel, words) => {
    near(s.membrane[2], exact.hoop, rel, `${words}: hoop membrane p·ri/t`);
    near(s.membrane[0], exact.radial, rel, `${words}: radial membrane`);
    near(s.membrane[1], exact.axial, rel, `${words}: axial membrane`);
    near(s.bending[2], exact.bending, rel, `${words}: hoop bending`);
    near(s.bending[0], -exact.bending, rel, `${words}: radial bending`);
    near(s.membraneIntensity, exact.hoop - exact.radial, rel, `${words}: membrane intensity`);
    near(s.surfaceIntensity, Math.max(exact.hoop - exact.radial + 2 * exact.bending, exact.hoop - exact.radial - 2 * exact.bending), rel, `${words}: membrane + bending intensity`);
  };
  const closed = wall(401, at);
  compare(closed, 1e-9, 'Lamé, exact stresses');
  assert.equal(closed.surface, 'inside', 'the inside surface governs a thick cylinder');
  // The same wall as axisymmetric FE, its faces moved as Lamé has them (closed ends).
  const ez = ((1 - 2 * nu) / E) * A;
  const ur = (r) => ((1 - 2 * nu) / E) * A * r + ((1 + nu) / E) * (B / r);
  const builder = newBuilder();
  addBlock(builder, graded(ri, ro, 12, 3), graded(0, 60, 4), (u, v) => ({ r: u, z: v }));
  const mesh = finishMesh(builder);
  const fixed = new Map();
  for (let i = 0; i < mesh.r.length; i += 1) {
    if (Math.abs(mesh.z[i]) < 1e-9 || Math.abs(mesh.z[i] - 60) < 1e-9) fixed.set(2 * i + 1, ez * mesh.z[i]);
    if (Math.abs(mesh.r[i] - ri) < 1e-9 || Math.abs(mesh.r[i] - ro) < 1e-9) fixed.set(2 * i, ur(mesh.r[i]));
  }
  const el = solveThermoelastic(mesh, { E, nu, alpha: 0, Tref: 0, T: new Float64Array(mesh.r.length), fixed });
  const inWall = (r) => { const h = locate(mesh, Math.min(Math.max(r, ri + 1e-7 * t), ro - 1e-7 * t), 31); return el.stressAt(h.e, h.xi, h.eta); };
  compare(wall(41, inWall), 2e-3, 'Lamé, FE');
  // 3a. The skirt's own linearisation of the same FE section.
  const own = linearise(mesh, el, ri, ro, 31);
  const mine = wall(41, inWall);
  near(mine.membraneIntensity, own.membraneIntensity, 1e-10, 'the skirt\'s membrane intensity');
  near(mine.surfaceIntensity, own.membranePlusBending, 1e-10, 'the skirt\'s membrane + bending intensity');
  for (const [c, key] of [[1, 'axial'], [2, 'hoop']]) { near(mine.membrane[c], own[key].membrane, 1e-9, `${key} membrane`); assert.ok(Math.abs(mine.bending[c] - own[key].bending) < 1e-8, `${key} bending`); }
  near(axisymmetricIntensity([10, -40, 25, 12]), stressIntensity([10, -40, 25, 12]), 1e-12, 'one stress intensity');
}

// 3b. The skirt tab's example, solved: the category is Q, membrane and bending, held to 3·S as its range screen is.
{
  const state = normalizeSkirtCase({ ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, S: 138 } });
  const result = solveSkirtFe(skirtFeSpec(feSkirtInput(state)), { level: 1 });
  const screen = skirtFeComparison([result], runSkirtCase(state)).screen;
  const c = skirtCategories(result, 138);
  assert.deepEqual(c.items.map((i) => i.id), ['Q']);
  assert.equal(c.items[0].value, Math.max(result.sections[0].membranePlusBending, result.sections[1].membranePlusBending));
  near(c.items[0].ratio, screen.ratio, 1e-12, 'the range screen\'s ratio');
  assert.equal(c.items[0].limit, 414);
  assert.equal(c.junction.rowId, 'THERMAL');
  const blank = skirtCategories(result, null);
  assert.equal(blank.status, 'INPUT_REQUIRED');
  assert.equal(blank.items[0].limit, null);
  const html = categoriesHtml(c);
  assert.match(html, /temperature difference between shell and head/u);
  assert.ok(!/NaN|undefined|null/u.test(html + categoriesReportHtml(c) + categoriesHtml(blank)), 'nothing unset on the skirt\'s section');
}

// 4. WRC 537's stresses in, its code check out.
let compared = 0;
for (const name of ['GAMMA5_ORACLE', 'CAESAR_GAMMA48', 'TRUNNION_10IN', 'LUG_200X100']) {
  for (const loadType of ['', 'SUSTAINED', 'OCCASIONAL', 'OPERATING']) {
    for (const bendingClass of ['Q', 'PB']) {
      for (const [allowableSps, designPressure] of [['', 0.8], [350, 0]]) {
        const input = { ...EXAMPLE_CASES[name], allowableS: 120, allowableSps, designPressure, bendingClass, loadType, occasionalFactor: 1.33 };
        const wrc = calculateWrc537(input);
        assert.ok(wrc.ok && wrc.codeCheck, `${name} calculates`);
        const at = (l) => { const r = wrc.rows.find((x) => x.location === l); return [r.circumferential, r.longitudinal, r.shear]; };
        const sections = ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id, section: sectionFromSurfaces({ outside: at(`${id}u`), inside: at(`${id}l`), t: wrc.geometry.T }) }));
        const c = stressCategories({ junction: 'NOZZLE_SHELL', sections, general: (designPressure * wrc.geometry.Rm) / wrc.geometry.T, loadType, bendingClass, k: 1.33, S: 120, SPS: allowableSps === '' ? null : allowableSps });
        const theirs = wrc.codeCheck.items.filter((i) => ['PM', 'PL', 'PLPB', 'PLPBQ'].includes(i.id));
        assert.deepEqual(c.items.map((i) => i.id), theirs.map((i) => i.id), `${name} ${loadType} ${bendingClass}: the same checks`);
        c.items.forEach((i, k) => {
          assert.ok(Math.abs(i.value - theirs[k].value) < 1e-9, `${name} ${loadType} ${i.id}: ${i.value} against ${theirs[k].value}`);
          near(i.limit, theirs[k].limit, 1e-12, `${name} ${loadType} ${i.id} limit`);
          assert.equal(i.pass, theirs[k].pass);
          compared += 1;
        });
      }
    }
  }
}

// 5. The rows, the rules and the blanks.
{
  const { NEAR_OPENING, SHELL_JUNCTION, THERMAL, GENERAL_PRESSURE } = TABLE_5_6_ROWS;
  assert.deepEqual([NEAR_OPENING.membrane, NEAR_OPENING.bending], ['PL', 'Q']);
  assert.deepEqual([SHELL_JUNCTION.membrane, SHELL_JUNCTION.bending], ['PL', 'Q']);
  assert.deepEqual([THERMAL.membrane, THERMAL.bending], ['Q', 'Q']);
  assert.equal(GENERAL_PRESSURE.membrane, 'PM');
  assert.deepEqual(Object.fromEntries(Object.entries(JUNCTIONS).map(([k, j]) => [k, [j.rowId, Boolean(j.analogy)]])), {
    NOZZLE_SHELL: ['NEAR_OPENING', false], WELDED_ATTACHMENT: ['NEAR_OPENING', true], PAD_EDGE: ['NEAR_OPENING', true],
    SKIRT_MECHANICAL: ['SHELL_JUNCTION', false], SKIRT_THERMAL: ['THERMAL', false],
  });
  assert.equal(rowWords(NEAR_OPENING), 'Any shell or head: near nozzle or other opening (external load or moment, or internal pressure); membrane PL, bending Q');
  const s = (id, N, M) => ({ id, label: id, section: sectionFromForces({ N: [N, 0, 0], M: [M, 0, 0], t: 10 }) });
  const sections = [s('A', 1000, 100), s('B', 400, 3000)]; // A: membrane 100, bending 6; B: membrane 40, bending 180
  const run = (more) => stressCategories({ junction: 'NOZZLE_SHELL', sections, general: 60, S: 100, ...more });
  const plain = run({});
  assert.deepEqual(plain.items.map((i) => [i.id, i.value, i.sectionId, i.limit]), [['PM', 60, null, 100], ['PL', 100, 'A', 150], ['PLPBQ', 220, 'B', 300]]);
  assert.equal(plain.worst.id, 'PLPBQ');
  assert.equal(plain.pass, true);
  assert.equal(run({ loadType: 'SUSTAINED' }).pass, false, 'sustained: the bending is primary, 220 over 150');
  assert.match(run({ loadType: 'SUSTAINED' }).rule, /conservative rule, not the table's/u);
  assert.deepEqual(run({ loadType: 'OCCASIONAL', k: 1.25 }).items.map((i) => i.limit), [125, 187.5, 187.5]);
  assert.deepEqual(run({ loadType: 'OPERATING' }).items.map((i) => i.id), ['PLPBQ']);
  assert.equal(run({ SPS: 210 }).items[2].pass, false, 'the S_PS entered is used');
  for (const [more, word] of [[{ S: null }, /allowable stress S/u], [{ S: NaN }, /allowable stress S/u], [{ loadType: 'OCCASIONAL', k: NaN }, /occasional factor k/u], [{ loadType: 'OCCASIONAL', k: 0.9 }, /occasional factor k/u]]) {
    const c = run(more);
    assert.equal(c.status, 'INPUT_REQUIRED');
    assert.match(c.missing.join(), word);
    assert.ok(c.pass === null && c.worst === null && c.items.every((i) => i.limit === null && i.pass === null), 'no verdict without the input');
    const html = categoriesHtml({ ...c, axes: ['around', 'along'], notes: [] });
    assert.match(html, /Input required/u);
    assert.ok(!/Within|Over<|NaN|undefined|null/u.test(html), 'no verdict on the page either');
  }
  assert.deepEqual(stressCategories({ junction: 'SKIRT_THERMAL', sections, S: 100, loadType: 'SUSTAINED' }).items.map((i) => i.id), ['Q'], 'thermal stress is Q whatever the load type');
  assert.throws(() => run({ junction: 'NOZZLE_NECK' }), /Unknown junction/u);

  // 6. The page: the row with every result, the analogy, a bar of the share used.
  const passed = () => ({ verdict: 'PASS', word: '', reason: '', values: [], change: null });
  const welded = categoriesHtml({ ...stressCategories({ junction: 'WELDED_ATTACHMENT', sections, S: 100, loadType: 'SUSTAINED' }), axes: ['around', 'along'], notes: ['A note.'] }, { verdictOf: passed });
  assert.match(welded, /Any shell or head: near nozzle or other opening/u);
  assert.match(welded, /by analogy: the table names no row for a welded attachment/u);
  assert.match(welded, /aria-label="67 % of the limit"><i data-pass="true" style="width:66\.7%"/u);
  assert.match(welded, /aria-label="147 % of the limit"><i data-pass="false" style="width:100\.0%"/u);
  assert.match(welded, /not IIW hot-spot stresses/u);
  assert.match(welded, /Division 2, 2025 edition, Part 5, Table 5\.6; [^<]*not yet checked against the printed table/u);
  // A number that has not converged is said to be no basis for a pass; one that has is not.
  const c = { ...stressCategories({ junction: 'NOZZLE_SHELL', sections, S: 100, loadType: 'SUSTAINED' }), axes: ['around', 'along'], notes: [] };
  const verdictOf = (item) => ({ verdict: item.id === 'PL' ? 'PASS' : 'NOT_CONVERGED', word: '', reason: '', values: [], change: null });
  for (const html of [categoriesHtml(c, { verdictOf }), categoriesReportHtml(c, { verdictOf })]) assert.match(html, /Within<[\s\S]*Over, unconfirmed<[\s\S]*behind P<sub>L<\/sub> \+ P<sub>b<\/sub> has not passed its convergence check/u);
  assert.match(categoriesHtml(c), /data-pass="open"[\s\S]*Within, unconfirmed<[\s\S]*have not passed their/u, 'one mesh only is no confirmation');
  assert.ok(!/not passed|unconfirmed/u.test(categoriesHtml(c, { verdictOf: passed })));
}

console.log(`Stress categories: thin cylinder and Lamé exact, the skirt's sections agree, ${compared} checks as the WRC 537 tab has them, the confirmed Table 5.6 rows, no verdict without the inputs. PASS`);
