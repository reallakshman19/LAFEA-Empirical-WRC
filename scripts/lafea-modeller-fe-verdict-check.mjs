/**
 * Roadmap 2.3: the modeller's two FE runs carry the app's convergence verdict, and the one that models the whole pipe
 * its stress categories.
 *  1. The limits are optional and never assumed: a blank S or k is asked for.
 *  2. The judging meshes lie on either side of the one shown, for every mesh the feature takes; a mesh too coarse to be
 *     judged is refused with the least that will do.
 *  3. The WRC comparison FE posts the shown result first, unchanged, and at the tab's mesh solves the tab's own three.
 *  4. The local shell's edge stresses: a stress that is linear in the radius is read back exactly, both surfaces, with
 *     the attachment rolled and the model turned in space; a real solve has the symmetry of its load.
 *  5. The local shell's three meshes are judged on the numbers shown.
 *  6. Why the local shell is held to no limit: ends clamped nearer the attachment lower the tab FE's stress.
 */
import assert from 'node:assert/strict';
import { feLimitFields, limitsAsCase, readFeLimits } from '../src/app/modeller/fe-limits.js';
import { LOCAL_SHELL_DIVISIONS, NOZZLE_DIVISIONS, judgingMeshes } from '../src/app/modeller/fe-meshes.js';
import { legacyFeOperation } from '../src/app/modeller/legacy-fe.js';
import { solveAroundMesh } from '../src/app/modeller/legacy-fe-study.js';
import { preparePhysicalShell } from '../src/app/modeller/physical-shell.js';
import { solvePhysicalShellMechanical } from '../src/app/modeller/physical-shell-solve.js';
import { hostSections, localShellConvergence } from '../src/app/modeller/physical-shell-sections.js';
import { LOCAL_FE_LIMIT, localShellStudy } from '../src/app/modeller/physical-shell-study.js';
import { surfaceFrame } from '../src/app/modeller/surface-frame.js';
import { solveNozzleShell, inPlane } from '../src/app/lafea/nozzle-shell.js';
import { solveOnThreeMeshes } from '../src/app/convergence/nozzle-series.js';
import { nozzleCategories } from '../src/app/stress-categories/nozzle-categories.js';

let passed = 0;
const ok = (fn, name) => { fn(); passed += 1; console.log(`  PASS ${name}`); };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// 1. Limits.
const fe = { patchFactor: 2.5, patchDivisions: 16, rings: 10, ringGrading: 1.7, plugRings: 3, loadRing: 1, plugFactor: 4, outerGrowth: 1.35, maxOuterElement: 400, elasticModulus: 200000, poissonRatio: 0.3, preconditioner: 'IC0' };
const LOCATIONS = ['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl'];
const nozzleResult = (dofs, scale = 1) => {
  const rows = LOCATIONS.map((location, i) => ({ location, fe: scale * (40 + i), feCircumferential: scale * (40 + i), feLongitudinal: scale * 20, feShear: 0 }));
  return { rows, feGoverning: rows[7], mesh: { dofs }, geometry: { meanRadius: 500, thickness: 10 } };
};
ok(() => {
  assert.deepEqual(legacyFeOperation(fe, [{ kind: 'wrc-screen' }]).limits, {}, 'an older model has no limits');
  assert.deepEqual(readFeLimits({ loadType: '', allowableS: '', allowableSps: null }), {});
  assert.deepEqual(readFeLimits({ loadType: 'OCCASIONAL', allowableS: 138, occasionalFactor: 1.2 }), { loadType: 'OCCASIONAL', allowableS: 138, occasionalFactor: 1.2 });
  for (const bad of [{ loadType: 'WIND' }, { allowableS: 0 }, { allowableS: NaN }, { allowableSps: -1 }, { occasionalFactor: 0.9 }]) assert.throws(() => readFeLimits(bad), Error, JSON.stringify(bad));
  assert.ok(feLimitFields.every(([, , , rule]) => rule.optional));
  const categories = (limits) => nozzleCategories({ input: { attachmentType: 'TRUNNION', designPressure: 0, ...limitsAsCase(limits) }, reference: {}, result: nozzleResult(1) });
  assert.deepEqual([categories({}).status, categories({}).missing], ['INPUT_REQUIRED', ['allowable stress S']]);
  const occasional = categories({ loadType: 'OCCASIONAL', allowableS: 138 });
  assert.deepEqual([occasional.status, occasional.missing], ['INPUT_REQUIRED', ['occasional factor k (1 or more)']], 'the tab\'s k is not assumed');
  const whole = categories({ loadType: 'SUSTAINED', allowableS: 100, allowableSps: 250 });
  assert.deepEqual([whole.status, whole.items.map((i) => i.id), whole.items.at(-1).limit], ['CALCULATED', ['PM', 'PL', 'PLPB'], 150]);
  assert.equal(categories({ loadType: 'OPERATING', allowableS: 100, allowableSps: 250 }).items[0].limit, 250);
}, 'the limits are optional, and a blank one is asked for, not assumed');

// 2. The judging meshes.
ok(() => {
  assert.deepEqual(judgingMeshes({ patchDivisions: 16, rings: 10 }, NOZZLE_DIVISIONS), { coarse: { patchDivisions: 12, rings: 8 }, fine: { patchDivisions: 24, rings: 15 } });
  let judged = 0;
  for (const [divisions, others] of [[NOZZLE_DIVISIONS, { rings: 10 }], [LOCAL_SHELL_DIVISIONS, { hostRings: 6, tubeRings: 4 }]]) {
    const [key, { step, least }] = Object.entries(divisions)[0];
    for (let n = least; n <= 96; n += step) {
      const { coarse, fine, reason } = judgingMeshes({ [key]: n, ...others }, divisions);
      if (reason) { const wanted = Number(/at least (\d+)/u.exec(reason)[1]); assert.ok(wanted > n && !judgingMeshes({ [key]: wanted, ...others }, divisions).reason, reason); continue; }
      judged += 1;
      assert.ok(coarse[key] < n && n < fine[key] && coarse[key] >= least && coarse[key] % step === 0 && fine[key] % step === 0, `${key} ${n}: ${coarse[key]}, ${fine[key]}`);
    }
  }
  assert.ok(judged > 60);
  assert.match(judgingMeshes({ sectors: 24, hostRings: 2, tubeRings: 1 }, LOCAL_SHELL_DIVISIONS).reason, /3 host radial intervals and 3 attachment axial intervals/u);
}, 'the judging meshes lie either side of the one shown, or the mesh is refused with what will do');

// 3. The WRC comparison FE.
ok(() => {
  const run = (solver) => { const asked = []; const events = []; const result = solver((o) => { asked.push([o.patchDivisions ?? 16, o.rings ?? 10, o.field !== false]); return nozzleResult((o.patchDivisions ?? 16) ** 2 * 100, 1 + 0.4 / (o.patchDivisions ?? 16) ** 2); }, (shown) => events.push([asked.length, shown])); return { asked, events, result }; };
  const mine = run((solve, shown) => solveAroundMesh(solve, fe, shown));
  const tab = run((solve, shown) => solveOnThreeMeshes(solve, {}, shown));
  assert.deepEqual(mine.asked, [[16, 10, true], [12, 8, false], [24, 15, false]]);
  assert.deepEqual(mine.asked, tab.asked, 'the tab\'s three meshes at the tab\'s mesh');
  assert.deepEqual(mine.result.convergence, tab.result.convergence, 'and the tab\'s verdicts');
  assert.deepEqual([mine.events.length, mine.events[0]?.[0]], [1, 1], 'the shown result comes before the other two are solved');
  const { convergence, ...rest } = mine.result;
  assert.deepEqual(rest, mine.events[0][1], 'the shown numbers do not change');
  assert.equal(convergence.items[0].judged.verdict, 'PASS');
  const twenty = run((solve, shown) => solveAroundMesh(solve, { ...fe, patchDivisions: 32, rings: 20 }, shown));
  assert.deepEqual(twenty.asked.map((a) => a[0]), [32, 24, 48], 'a finer mesh is judged by meshes round it');
  let calls = 0;
  const broken = solveAroundMesh(() => { calls += 1; if (calls > 1) throw new Error('no memory'); return nozzleResult(100); }, fe);
  assert.deepEqual([broken.convergence, broken.convergenceError, broken.feGoverning.fe], [null, 'no memory', 47]);
  assert.match(solveAroundMesh(() => nozzleResult(100), { ...fe, patchDivisions: 4 }).convergenceError, /at least 6 patch/u);
}, 'the WRC comparison FE is judged on meshes round its own, the tab\'s at the tab\'s mesh');

// 4. The local shell's edge stresses.
const pipe = { kind: 'annular-sweep', section: { outer: 105, inner: 95 }, path: { kind: 'line-path', length: 500 } };
const elbow = { ...pipe, path: { kind: 'arc-path', radius: 300, angle: 90 } };
const tube = { kind: 'annular-sweep', section: { outer: 12, inner: 8 }, path: { kind: 'line-path', length: 70 } };
const settings = { patchRadius: 40, sectors: 24, hostRings: 6, tubeRings: 4, hostE: 200000, hostNu: 0.3, tubeE: 200000, tubeNu: 0.3, pressure: 0, boundary: 'fixed' };
const place = (roll = 0, azimuth = 0) => ({ station: 0.5, azimuth, offset: -25, inclination: 0, roll });
const zero = { Fx: 0, Fy: 0, Fz: 0, Mx: 0, My: 0, Mz: 0 };
const dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);
/** A force along the attachment (host normal), or a moment about a direction of the frame. */
const plan = (host, placement, load, s = settings) => {
  const frame = surfaceFrame(host, placement);
  const [F, M] = load(frame);
  return { host, placement, tube, settings: s, load: { state: 'mapped', reference: frame.point, global: { ...zero, Fx: F[0], Fy: F[1], Fz: F[2], Mx: M[0], My: M[1], Mz: M[2] } } };
};
const pull = (f) => [f.normal.map((v) => 1000 * v), [0, 0, 0]];
const jobOf = (p) => localShellStudy(p, (s) => preparePhysicalShell(p.host, p.placement, p.tube, 'external', p.load, s)).jobs[0];
const solve = ({ mesh, axes }) => { let found; const result = solvePhysicalShellMechanical(mesh, (x) => { found = x; }); return { result, found, sections: hostSections({ mesh, axes, ...found }) }; };
ok(() => {
  for (const [host, roll] of [[pipe, 0], [pipe, 90], [pipe, -45], [elbow, 0]]) {
    const { mesh, axes } = jobOf(plan(host, place(roll), pull));
    const { found } = solve({ mesh, axes });
    // Stress put in by hand, linear in the mesh's own radius: [around, along, shear] = c + d·r, another one inside; with
    // a part that changes sign across each axis line, which reading both sides of the line takes out.
    const field = { TOP: [[80, 30, 5], [-0.7, 0.2, 0.05]], BOTTOM: [[-60, -10, 12], [0.4, -0.1, 0.02]] };
    const nodes = new Map(mesh.nodes.map((n) => [n.nodeId, n]));
    const source = new Map(mesh.elements.map((e) => [e.elementId, e]));
    const mean = (rows) => rows[0].map((_, i) => rows.reduce((t, r) => t + r[i], 0) / rows.length);
    const recovered = found.elements.filter((e) => source.get(e.elementId).materialId === 'host').map((e) => {
      const ids = source.get(e.elementId).nodeIds;
      const corners = ids.map((id) => nodes.get(id));
      const r = Math.hypot(...mean(ids.map((id) => { if (id === 'HC') return [0, 0]; const [j, i] = id.slice(1).split(':').map(Number); const q = 10 + 30 * j / 6; return [q * Math.cos(Math.PI * i / 12), q * Math.sin(Math.PI * i / 12)]; })));
      const turn = ids.includes('HC') ? 0 : ids.reduce((t, id) => t + ((Number(id.split(':')[1]) - Number(e.elementId.slice(1, -1).split(':')[1]) + 24) % 24), 0) / 3 + Number(e.elementId.slice(1, -1).split(':')[1]);
      const odd = 20 * Math.sin((4 * Math.PI * turn) / 12);
      const u = inPlane(mean(corners.map((c) => c.rotationBasis2)), e.localFrame);
      const v = inPlane(mean(corners.map((c) => c.rotationBasis1)), e.localFrame);
      const flipped = dot(e.localFrame.ez, corners[0].director) < 0;
      const surfaces = ['TOP', 'BOTTOM'].map((surface) => {
        const [c, d] = field[flipped ? (surface === 'TOP' ? 'BOTTOM' : 'TOP') : surface];
        const [a, l, t] = c.map((k, i) => k + d[i] * r + odd);
        return { surface, combinedStress: { sigmaX: a * u[0] ** 2 + l * v[0] ** 2 + 2 * t * u[0] * v[0], sigmaY: a * u[1] ** 2 + l * v[1] ** 2 + 2 * t * u[1] * v[1], tauXY: a * u[0] * u[1] + l * v[0] * v[1] + t * (u[0] * v[1] + u[1] * v[0]) } };
      });
      return { elementId: e.elementId, integrationPoints: [{ surfaces }] };
    });
    for (const { label, section } of hostSections({ mesh, axes, recovered, elements: found.elements })) {
      for (const [side, surface] of [['outside', 'TOP'], ['inside', 'BOTTOM']]) section[side].forEach((got, i) => near(got, field[surface][0][i] + 10 * field[surface][1][i], 0.35, `${host.path.kind} roll ${roll} ${label} ${side} ${i}`));
      assert.equal(section.t, 10);
    }
  }
}, 'a stress linear in the radius is read back at the edge, on both surfaces');
ok(() => {
  const flat = (sections) => sections.flatMap((s) => [...s.section.outside, ...s.section.inside]);
  const base = solve(jobOf(plan(pipe, place(), pull))).sections;
  assert.deepEqual(base.map((s) => s.id), ['end', 'side+', 'start', 'side-']);
  const [end, plus, start, minus] = base.map((s) => s.section);
  near(end.surfaceIntensity, start.surfaceIntensity, 1e-6 * end.surfaceIntensity, 'a pull is the same at both ends');
  near(plus.surfaceIntensity, minus.surfaceIntensity, 1e-6 * plus.surfaceIntensity, 'and at both sides');
  assert.ok(end.outside[1] > end.outside[0] && plus.outside[0] > plus.outside[1], 'the larger stress points away from the attachment');
  assert.ok(end.outside[1] > 0 && end.inside[1] < 0, 'a pull puts the outside in tension');
  // Leaning toward the host's end: that side is pressed in, the other pulled out.
  const lean = solve(jobOf(plan(pipe, place(), (f) => [[0, 0, 0], f.transverse.map((v) => 20000 * v)]))).sections.map((s) => s.section.outside[1]);
  assert.ok(lean[0] < 0 && lean[2] > 0 && Math.abs(lean[1]) < 0.2 * lean[2], `lean toward the end: ${lean}`);
  // The same for an attachment further round, and rolled by whole sectors: the sections stay with the host.
  for (const [roll, azimuth] of [[90, 0], [15, 0], [0, 70], [-60, 200]]) flat(solve(jobOf(plan(pipe, place(roll, azimuth), pull))).sections).forEach((v, i) => near(v, flat(base)[i], 1e-5, `roll ${roll}, azimuth ${azimuth}`));
  const leanRolled = solve(jobOf(plan(pipe, place(90), (f) => [[0, 0, 0], f.transverse.map((v) => 20000 * v)]))).sections.map((s) => s.section.outside[1]);
  leanRolled.forEach((v, i) => near(v, lean[i], 1e-5, 'the lean, rolled'));
  assert.throws(() => solve(jobOf(plan(pipe, place(7), pull))), /rolled so that no mesh line/u);
}, 'a real solve has the symmetry of its load, and its sections stay with the host');

// 5. The local shell's meshes and verdicts.
ok(() => {
  const p = plan(elbow, place(), pull);
  const build = (s) => preparePhysicalShell(p.host, p.placement, p.tube, 'external', p.load, s);
  const { jobs, reason } = localShellStudy(p, build);
  assert.equal(reason, '');
  assert.deepEqual(jobs.map((j) => [j.axes.sectors, j.axes.hostRings, j.mesh.interfacePairs.length]), [[24, 6, 24], [20, 5, 20], [36, 9, 36]]);
  assert.deepEqual(jobs[0].mesh, build(settings), 'the shown mesh is the one asked for');
  const [shown, coarse, fine] = jobs.map(solve);
  assert.equal(shown.result.maximum.vonMises, solvePhysicalShellMechanical(build(settings)).maximum.vonMises, 'and so is its result');
  const study = localShellConvergence([coarse, shown, fine]);
  assert.equal(study.items.length, 13);
  assert.deepEqual(study.items[0].judged.values, [coarse, shown, fine].map((o) => o.result.maximum.vonMises));
  assert.equal(study.items[0].judged.kind, 'PEAK');
  const item = (id) => study.items.find((i) => i.id === id).judged;
  assert.equal(item('end-membrane').values[1], shown.sections[0].section.membraneIntensity);
  assert.equal(Math.max(item('side+-outside').values[1], item('side+-inside').values[1]), shown.sections[1].section.surfaceIntensity);
  assert.ok(study.items.every((i) => ['PASS', 'NOT_CONVERGED', 'SINGULAR'].includes(i.judged.verdict)));
  const coarseOnly = localShellStudy({ ...p, settings: { ...settings, tubeRings: 1 } }, build);
  assert.deepEqual([coarseOnly.jobs.length, /at least 3 attachment/u.test(coarseOnly.reason)], [1, true]);
}, 'the local shell is judged on the numbers shown, on meshes round its own');

// 6. The clamp.
ok(() => {
  const highest = (length) => Math.max(...solveNozzleShell({ meanRadius: 500, thickness: 10, attachmentRadius: 50, length, station: length / 2 }, { P: { P: -10000, Vc: 0, Vl: 0, Mc: 0, Ml: 0, Mt: 0 } }, { patchDivisions: 12, rings: 8 }).cases[0].points.map((q) => Math.abs(q.circumferential)));
  const [close, further] = [highest(480), highest(1000)];
  // With the shell core's DISPLACEMENT rule (2026-12-22, docs/SHELL-NORMAL-ROTATION.md): 82.01 against 101.53 MPa, 0.808.
  // Before: 79.21 against 101.00, 0.784, held as below 0.8 of the longer pipe. Both values and their ratio are now held,
  // the ratio to ±0.02; it stays well under 1, which is what this part shows.
  assert.equal(Math.round(close), 82);
  assert.equal(Math.round(further), 102);
  assert.ok(Math.abs(close / further - 0.808) <= 0.02 && close < further, `${close} against ${further}`);
  assert.match(LOCAL_FE_LIMIT, /Not held to an allowable/u);
}, 'ends clamped nearer the attachment lower the stress, so the local shell is held to no limit');

console.log(`PASS modeller FE verdicts and categories (${passed} checks).`);
