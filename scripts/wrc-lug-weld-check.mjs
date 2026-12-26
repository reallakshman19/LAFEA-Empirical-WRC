/**
 * The WRC 537 tab's lug solved with its weld, for the fatigue screen (docs/FATIGUE.md section 12; vessel-mesh/vessel-fe.js BLOCK, wrc/lug-weld.js, wrc-weld-run.js).
 *  L1. The model is the case's: corroded shell, the lug a weld leg narrower on every side than the footprint typed, its place, a length that its rigid end does not
 *      show in; what is missing or cannot be done is said (a pad too narrow to be read, a footprint no wider than its welds), and what the mesh refuses is said in words.
 *  L2. The loads: at the shell's surface the model carries the case's six loads, no more; the stresses read on the lug carry the pull and both bending moments; each
 *      load alone pulls and presses the shell where the cross-check has it.
 *  L3. The weld: every column's section is one rigid piece from toe to toe, the toe is a rectangle with round corners, and the shell under the lug keeps its wall.
 *  L4. Solved from a case like one of tools/calculix/solid/lugs-weld.json, it gives that file's numbers on both sides, on two meshes.
 *  L5. The screen: with the run, both sides and the lug's own note, and it can fit, with torsion too up to 2 shell walls thick and not above; without it, the
 *      cross-check, which gives no pass.
 *  L6. The file: under a pull and bending the higher side is the solid's or above on every one, and under torsion on every lug whose torsion is judged, with the wall
 *      correction of a thick lug counted or not; the figures the page says are the file's.
 * LUG_WELD_QUICK=1 (the falsifiers) solves the coarsest mesh of L4 alone, and leaves out L2's cross-check, whose signs wrc-weld-run-check.mjs holds too.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fatigueBodyHtml } from '../src/app/fatigue/fatigue-card.js';
import { roundToeRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { AGAINST_SOLIDS, LUG_TORSION_HELD, LUG_TORSION_WALLS, NOT_READ } from '../src/app/fatigue/not-read.js';
import { solveLugShell } from '../src/app/lafea/lug-shell.js';
import { wrcLoadsToShell } from '../src/app/lafea/nozzle-shell.js';
import { buildVesselFe, vesselFeProblems } from '../src/app/vessel-mesh/vessel-fe.js';
import { solveLugWeld } from '../src/app/wrc/lug-weld.js';
import { DEFAULT_CASE, calculateWrcAttachment } from '../src/app/wrc/wrc-calc.js';
import { weldBoxHtml, wrcFatigueData, wrcNotRead } from '../src/app/wrc/wrc-fatigue.js';
import { fieldApplies, WRC_FIELDS } from '../src/app/wrc/wrc-inputs.js';
import { createWeldRun, hasWeldRun, weldParts, weldRunFactors, weldRunModel } from '../src/app/wrc/wrc-weld-run.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const quick = process.env.LUG_WELD_QUICK === '1';
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${what}: ${a} against ${b}`);
const CASE = Object.freeze({ ...DEFAULT_CASE, attachmentType: 'RECTANGULAR', corrosionAllowance: 2, attachmentLength: 212, attachmentWidth: 112, weldLeg: 6, attachmentStation: 900 });
const LOADS = ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'];

// L1.
{
  const { input, needs, key } = weldRunModel(CASE);
  assert.deepEqual(needs, []); assert.equal(key, JSON.stringify(input));
  assert.deepEqual(input, { shell: { outsideDiameter: 1000, wall: 10, length: 3000 }, station: 900, halfRound: 50, halfAlong: 100, weldLeg: 6, arm: 306 }, 'L1 the lug is a leg narrower on every side, and its load 1.5 of its longer side up');
  const long = weldRunModel({ ...CASE, cylinderLength: '', attachmentStation: '' }).input;
  assert.deepEqual([long.shell.length, long.station], [8 * 495, 4 * 495]);
  const said = (change, words) => { const m = weldRunModel({ ...CASE, ...change }); assert.equal(m.input, null); assert.match(m.needs.join(' '), words); };
  said({ weldLeg: '' }, /^Input required: Fillet weld leg at the shell\.$/u); said({ weldLeg: 0 }, /leg must be more than 0/u); said({ attachmentWidth: '', attachmentLength: '' }, /Length along the shell .* Width around the shell/u);
  said({ attachmentWidth: 12 }, /has the weld in it.*more than two weld legs/u);
  assert.deepEqual(weldRunModel({ ...CASE, padLength: 300, padWidth: 220, padThickness: 10 }).input, { ...input, arm: 316, pad: { width: 44, thickness: 10 } }, 'L1 a pad reaches past the weld as far as it does where it reaches least');
  said({ padLength: 300, padWidth: 220 }, /^Input required: Pad thickness\.$/u); said({ padLength: 300, padWidth: 150, padThickness: 10 }, /^The pad must reach past the weld on every side by more than 1\.2 times/u); said({ padLength: 300, padWidth: 220, padThickness: -1 }, /thickness must be more than 0/u);
  assert.deepEqual([{}, { shellType: 'SPHERE' }].map((c) => hasWeldRun({ ...CASE, ...c })), [true, false]);
  assert.equal(weldParts(CASE).tube, 'lug');
  const leg = WRC_FIELDS.find((f) => f.key === 'weldLeg'); assert.equal(fieldApplies(leg, CASE), true, 'L1 the leg is asked for on a lug'); assert.equal(fieldApplies(leg, { ...CASE, shellType: 'SPHERE' }), false);
  assert.throws(() => solveLugWeld({ ...input, station: 90 }, { level: 0 }), /The lug/u, 'L1 too near the end');
  assert.throws(() => solveLugWeld({ ...input, halfRound: 490, arm: 2000 }, { level: 0 }), /^Error: The lug is too large for this model/u);
  // Its worker's sentences, and the run is given the case, so that it can choose the worker.
  const asked = []; const run = createWeldRun({ startWorker: (c) => { asked.push(c.attachmentType); return { postMessage() {}, terminate() {} }; } });
  run.start(CASE); assert.deepEqual([asked, run.runOf(CASE).state], [['RECTANGULAR'], 'running']); run.destroy();
  assert.match(readFileSync(new URL('../src/app/wrc/wrc-fatigue.js', import.meta.url), 'utf8'), /isRectangular\(c\) \? new Worker\(new URL\('\.\/lug-weld-worker\.js'/u);
  const numbers = (c) => JSON.stringify(calculateWrcAttachment({ ...c, loads: { ...DEFAULT_CASE.loads, Mt: 0 } }), (k, v) => (k === 'input' || k === 'weldLeg' ? undefined : v));
  assert.equal(numbers({ ...CASE, weldLeg: '' }), numbers(CASE), 'L1 the weld leg changes no WRC 537 number');
  ok('L1. the model is the case\'s, and what stops it is said');
}

// L3.
{
  const { shell, halfRound, halfAlong, weldLeg, arm, station } = weldRunModel(CASE).input;
  const block = (more) => ({ shell, attachments: [{ id: 'L', kind: 'BLOCK', station, angle: 30, halfRound, halfAlong, weldLeg, arm, ...more }] });
  const fe = buildVesselFe(block(), { level: 0 }); const at = new Map(fe.nodes.map((n, i) => [n.nodeId, i]));
  const [{ g, stations, rings }] = fe.attachments; assert.deepEqual([g.long, g.wall], [1, 100], 'L3 a plate along its longer side, as thick as the lug is wide');
  const toe = rings[0].map((id) => fe.flat.get(id)); const [s0, x0] = [495 * (30 * Math.PI) / 180, 900];
  for (const [s, x] of toe) {
    const [p, q] = [Math.abs(s - s0), Math.abs(x - x0)]; const [u, v] = [Math.max(0, p - halfRound), Math.max(0, q - halfAlong)];
    near(Math.hypot(u, v), weldLeg, 1e-9, 'L3 the toe is a leg from the lug all round');
  }
  const inGroups = new Map(); fe.groups.slice(0, stations.length).forEach((list, k) => list.forEach((i) => { assert.ok(!inGroups.has(i), 'L3 a node is in one section only'); inGroups.set(i, k); }));
  assert.ok(rings[0].every((id) => inGroups.has(at.get(id))), 'L3 every node of the toe moves with the weld');
  stations.forEach((v, k) => { const heights = fe.groups[k].map((i) => fe.nodes[i].nodeId).filter((id) => id.startsWith('T:')); assert.ok(heights.length >= 3 && inGroups.get(at.get(`T:L:${k}:0`)) === k, 'L3 and so does the lug, up to a leg above the shell'); });
  assert.ok(fe.twist.size > 0 && [...fe.twist.keys()].every((i) => inGroups.has(i)), 'L3 the weld may twist (section 11)');
  assert.equal(new Set(fe.elements.filter((e) => e.elementId.startsWith('PQ:')).map((e) => e.thickness)).size, 1); near(fe.elements.find((e) => e.elementId.startsWith('PQ:')).thickness, 10, 1e-9, 'L3 the shell under the lug');
  near(fe.elements.find((e) => e.elementId.startsWith('TQ:')).thickness, 100, 1e-9, 'L3 the lug');
  assert.equal(buildVesselFe(block({ halfRound: 100, halfAlong: 50 }), { level: 0 }).attachments[0].g.long, 0, 'L3 and round the shell where that is the longer side');
  for (const [more, words] of [[{ weldLeg: 0 }, /two half widths and its weld leg/u], [{ arm: 100 }, /length from the shell to the load/u]]) assert.match(vesselFeProblems(block(more), { level: 0 }).join(' '), words);
  // Long, thin lugs and small ones mesh too.
  for (const [a, b] of [[5, 250], [250, 5], [25, 25], [170, 170]]) for (const level of [0, 1]) assert.deepEqual(vesselFeProblems(block({ halfRound: a, halfAlong: b, arm: 800 }), { level }), [], `L3 ${a} by ${b}`);
  ok('L3. the weld is rigid from toe to toe, and round corners stay a leg away');
}

const file = JSON.parse(readFileSync(new URL('../tools/calculix/solid/lugs-weld.json', import.meta.url), 'utf8'));
const FE = ['FA', 'ML', 'MC', 'MT'];
// L4.
const row = file.rows.find((r) => r.name === '10 0.2 0.2 leg 0.5');
const T = 120 / row.radius; const leg = row.leg * T;
const LIKE = { ...DEFAULT_CASE, attachmentType: 'RECTANGULAR', shellOutsideDiameter: 240 + T, shellThickness: T, corrosionAllowance: 0, attachmentWidth: 2 * (row.round * 120 + leg), attachmentLength: 2 * (row.along * 120 + leg), weldLeg: leg, cylinderLength: 960, attachmentStation: 480 };
const like = weldRunModel(LIKE).input;
const solved = solveLugWeld(like, { level: 0 });
const tops = (r) => ({ pipe: Object.fromEntries(FE.map((l) => [l, roundToeRanges(r, { [l]: 1 }).find((x) => x.id === 'fatigue-WELD').range])), lug: Object.fromEntries(FE.map((l) => [l, roundToeRanges(r, { [l]: 1 }).find((x) => x.id === 'fatigue-WELD_TUBE').range])) });
{
  for (const [level, r] of [[0, solved], ...(quick ? [] : [[1, solveLugWeld(like, { level: 1 })]])]) {
    const got = tops(r);
    for (const side of ['pipe', 'lug']) for (const l of FE) near(got[side][l], row.app[side][l].meshes[level], 1e-3, `L4 mesh ${level}, ${side}, ${l}`);
  }
  ok('L4. a case gives the numbers compared with the solids');
}

// L2.
{
  const H = solved.geometry.H; const foot0 = [480, 0, 120 + T / 2];
  const sum = (f, of) => [0, 1, 2].map((i) => Object.entries(f).reduce((t, [name, v]) => t + v * of(solved.cases[name].equilibrium)[i], 0));
  const f = weldRunFactors({ P: 1100, Vc: -700, Vl: 900, Mc: 2e6, Ml: -3e6, Mt: 5e6 }, H);
  const F = sum(f, (e) => e.appliedForce); const M = sum(f, (e) => e.appliedMoment); const c = foot0;
  const foot = [M[0] - (c[1] * F[2] - c[2] * F[1]), M[1] - (c[2] * F[0] - c[0] * F[2]), M[2] - (c[0] * F[1] - c[1] * F[0])];
  const same = (a, b, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-3 * Math.max(...b.map(Math.abs)), `L2 ${what}: ${a} against ${b}`));
  same(F, [-900, -700, -1100], 'the forces'); same(foot, [2e6, -3e6, 5e6], 'the moments at the shell\'s surface');
  // The stress up the lug, over its section, carries the load: membrane × width for the pull and the bending along it, and the faces' difference across it.
  const points = (l) => solved.cases[l].round.filter((p) => p.place === 'WELD_TUBE'); const width = solved.geometry.tw; const half = 0.2 * 120;
  const along = (p) => p.at[1]; // the lug is square: its plate runs along the shell
  const faces = (l) => { const list = points(l); const top = list.filter((p) => p.face === 'outside'); return top.map((p) => { const q = list.find((o) => o.face === 'inside' && Math.abs(along(o) - along(p)) < 1e-9); return { x: along(p), mean: (p.across + q.across) / 2, bend: (p.across - q.across) / 2 }; }); };
  const integral = (list, g) => list.slice(1).reduce((s, p, i) => s + ((p.x - list[i].x) * (g(p) + g(list[i]))) / 2, 0);
  near(integral(faces('FA'), (p) => p.mean) * width, 1000, 0.05, 'L2 the pull');
  near(Math.abs(integral(faces('ML'), (p) => p.mean * p.x) * width), 1e6, 0.1, 'L2 the bending along the lug');
  near(Math.abs(integral(faces('MC'), (p) => p.bend) * width ** 2 / 6), 1e6, 0.1, 'L2 the bending across it');
  near(Math.max(...points('ML').map((p) => Math.abs(along(p)))), half, 1e-9, 'L2 the lug is read up to its two ends');
  if (!quick) {
    // Signs against the cross-check, whose x runs the other way: its A is this model's far side.
    const unit = Object.fromEntries(LOADS.map((l) => [l, wrcLoadsToShell({ [l]: l[0] === 'M' ? 1e6 : 1000 })]));
    const plug = solveLugShell({ meanRadius: 120, thickness: T, halfWidth: half + leg, halfLength: half + leg, length: 960, station: 480 }, unit, { plugFactor: 4 });
    const SIDES = { A: [0, 1], B: [0, -1], C: [-1, 0], D: [1, 0] };
    const spot = (l, side, key) => {
      const own = weldRunFactors({ [l]: l[0] === 'M' ? 1e6 : 1000 }, H); const [s, x] = SIDES[side];
      const [{ i }] = solved.cases.FA.round.map((p, i) => ({ p, i })).filter(({ p }) => p.place === 'WELD' && p.face === 'outside').sort((a, b) => (b.p.at[0] * s + b.p.at[1] * x - Math.abs(b.p.at[0] * x) - Math.abs(b.p.at[1] * s)) - (a.p.at[0] * s + a.p.at[1] * x - Math.abs(a.p.at[0] * x) - Math.abs(a.p.at[1] * s)));
      return Object.entries(own).reduce((t, [name, v]) => t + v * solved.cases[name].round[i][key], 0);
    };
    const its = (l, p, key) => plug.cases.find((k) => k.loadCaseId === l).hotSpots.find((h) => h.location === `${p}u`)[key];
    for (const [l, places] of [['P', 'ABCD'], ['Mc', 'CD'], ['Vc', 'CD'], ['Ml', 'AB'], ['Vl', 'AB']]) for (const p of places) assert.equal(Math.sign(spot(l, p, 'across')), Math.sign(its(l, p, 'across')), `L2 ${l} at ${p}: ${spot(l, p, 'across')} against ${its(l, p, 'across')}`);
    const adds = (t, v) => Math.sign(t) === Math.sign(v);
    for (const p of 'AB') assert.equal(adds(spot('Mt', p, 'shear'), spot('Vc', p, 'shear')), adds(its('Mt', p, 'shear'), its('Vc', p, 'shear')), `L2 torsion with Vc at ${p}`);
  }
  ok('L2. the loads act at the shell\'s surface, in the cross-check\'s directions, and the stresses carry them');
}

// L5. A made-up run: 1 MPa a kN on the shell and 3 on the lug under FA, 2 and 5 MPa a kN·m under any moment.
{
  const point = (place, v) => ({ place, where: 'here', face: 'outside', across: v, along: 0, shear: 0 });
  const mesh = (i, tw = 20) => ({ mesh: { unknowns: 5000 * 4 ** i }, geometry: { lug: true, T: 10, Tpad: 10, tw, H: 300, open: false, toeWeld: 6, toePad: null, weld: { link: 'RIGID' } },
    cases: Object.fromEntries(['FA', 'FL', 'FC', 'ML', 'MC', 'MT'].map((l) => [l, { round: l[0] === 'M' ? [point('WELD', 2), point('WELD_TUBE', 5)] : [point('WELD', 1), point('WELD_TUBE', 3)] }])) });
  const zero = Object.fromEntries(LOADS.map((l) => [l, 0]));
  const spots = ['A', 'B', 'C', 'D'].flatMap((a) => ['u', 'l'].map((s) => ({ location: a + s, across: 40, along: 0, shear: 0, readable: true })));
  const cross = { name: 'Hot', result: { geometry: { halfWidth: 56, halfLength: 106, thickness: 10 }, mesh: { dofs: 1 }, hotSpots: spots, hotSpotMeshes: [1, 4, 16].map((n) => ({ mesh: { unknowns: 1000 * n }, hotSpots: spots })) } };
  const runs = (loads, state = 'done', tw = 20) => ({ run: cross, cases: [], weld: { run: { state, needs: [], results: state === 'done' ? [0, 1, 2].map((i) => mesh(i, tw)) : [] }, name: 'Hot', loads: { ...zero, ...loads }, parts: weldParts(CASE) } });
  const page = (r, settings = {}) => fatigueBodyHtml('wrc', { cycles: '1000', classId: 'FAT90', gammaM: 1, ...settings }, wrcFatigueData(r, settings), { withhold: Boolean(wrcNotRead(r)?.withhold) });
  const status = (html) => /data-role="wrc-fatigue-verdict" data-status="([A-Z_]+)"/u.exec(html)[1];
  const pull = runs({ P: -10000 });
  assert.deepEqual(wrcFatigueData(pull).groups[0].rows.map((r) => [r.label, r.location, r.range, r.thickness, r.verdict]), [['At the weld toe, on the shell', 'here', 10, 10, 'PASS'], ['At the weld toe, on the lug', 'here', 30, 20, 'PASS']]);
  assert.equal(wrcNotRead(pull), NOT_READ.lugWeld); assert.equal(NOT_READ.lugWeld.withhold, false);
  assert.equal(status(page(pull)), 'OK'); assert.equal(status(page(runs({ P: -10000, Mt: 1000 }))), 'OK', 'L5 a thin lug\'s torsion is judged too');
  const thick = (loads) => runs({ P: -10000, ...loads }, 'done', 20.1);
  assert.equal(status(page(thick({ Mt: 1 }))), 'NOT_ALL_READ', 'L5 a thicker one\'s is not'); assert.ok(page(thick({ Mt: 1 })).includes(`No fatigue verdict: ${LUG_TORSION_HELD}`)); assert.equal(status(page(thick({ Ml: 1000 }))), 'OK');
  assert.equal(status(page(thick({ Mt: 200e6 }), { cycles: '2000000' })), 'FAILS');
  assert.equal(status(page(runs({ Mt: 200e6 }), { cycles: '2000000' })), 'FAILS');
  for (const state of ['none', 'running', 'error']) { const r = runs({ P: -10000 }, state); assert.deepEqual([wrcFatigueData(r).groups[0].rows[0].range, status(page(r)), wrcNotRead(r)], [40, 'NOT_ALL_READ', NOT_READ.lug], `L5 ${state}`); }
  const box = weldBoxHtml({ weld: { parts: weldParts(CASE), run: { state: 'none', needs: [], results: [] } } });
  assert.match(box, /cannot read the lug itself\. This solves the lug with its weld, on three meshes/u); assert.match(box, /data-act="weldRun"/u);
  assert.doesNotMatch(weldBoxHtml({ weld: { parts: weldParts(CASE), run: { state: 'none', needs: ['x'], results: [] } } }), /Both are under|<button/u);
  // Where a point is, in words.
  const words = [...new Set(solved.cases.FA.round.map((p) => p.where))];
  for (const w of ['outside, beyond the end of the lug', 'inside, beside the lug, at its middle', 'on its side, at its end', 'on its side, at its middle']) assert.ok(words.includes(w), `L5 "${w}" in ${words.join('; ')}`);
  ok('L5. the screen reads the run with the weld, a thin lug\'s torsion too, and else gives no pass');
}

// L6.
{
  const F = AGAINST_SOLIDS.lugWeld; const pct = (v) => Math.round(100 * (v - 1)) + 0; const ends = (v) => [Math.min(...v), Math.max(...v)];
  const walls = (r) => 2 * Math.min(r.round, r.along) * r.radius; const own = (r, l) => r.app.lug[l].meshes[1] / r.solid.lug[l];
  // `w`: what the wall correction makes a stress on the lug count for beside one on the shell, 1 where both are under 25 mm, at most (its walls)^0.3.
  const higher = (r, l, w = 1) => Math.max(r.app.pipe[l].meshes[1], w * r.app.lug[l].meshes[1]) / Math.max(r.solid.pipe[l], w * r.solid.lug[l]);
  const judged = (r, l) => l !== 'MT' || walls(r) <= LUG_TORSION_WALLS + 1e-9;
  for (const r of file.rows) for (const l of FE) for (const w of [1, Math.max(1, walls(r) ** 0.3)]) if (judged(r, l)) assert.ok(higher(r, l, w) > 0.995, `L6 ${r.name} ${l} reads low: ${higher(r, l, w)}`);
  const thin = file.rows.filter((r) => judged(r, 'MT')); const thick = file.rows.filter((r) => !judged(r, 'MT')); const lows = thick.filter((r) => own(r, 'MT') < 1);
  const spread = (list, loads) => ends(list.flatMap((r) => loads.map((l) => higher(r, l)))).map(pct).map((v) => v || 0);
  assert.deepEqual({ models: file.rows.length, bending: spread(file.rows, ['FA', 'ML', 'MC']), thin: { models: thin.length, torsion: spread(thin, ['MT']) }, thick: { models: thick.length, lowOn: lows.length, low: -pct(Math.min(...thick.map((r) => own(r, 'MT')))) },
    ownLow: -pct(Math.min(...file.rows.flatMap((r) => FE.map((l) => own(r, l))))) }, { ...F, bending: [...F.bending], thin: { ...F.thin, torsion: [...F.thin.torsion] }, thick: { ...F.thick } }, 'L6 the figures');
  for (const r of file.rows) for (const l of ['FA', 'ML', 'MC']) if (own(r, l) < 0.95) assert.ok(r.solid.lug[l] < 0.2 * r.solid.pipe[l], `L6 ${r.name} ${l}: the shell's side is far higher where the lug's own reads low`);
  for (const r of file.rows) for (const by of Object.values(r.finer ?? {})) for (const v of Object.values(by)) assert.ok(Math.abs(v) <= 0.03, `L6 ${r.name}: a finer solid moves it by ${v}`);
  assert.ok(file.rows.filter((r) => r.finer).length >= 2);
  for (const w of ['13 lugs', '0 to 54 % high under a pull or bending', '39 to 82 % high on the 7 lugs up to 2 shell walls thick', 'On 4 of the 6 thicker ones', 'by up to 34 %', 'up to 40 % low']) assert.ok(NOT_READ.lugWeld.text.includes(w), `L6 the page says "${w}"`);
  assert.match(LUG_TORSION_HELD, /up to 34 % low where the lug is more than 2 shell walls thick \(on 4 of 6 solid models\)/u);
  const each = file.rows.flatMap((r) => ['pipe', 'lug'].flatMap((s) => FE.map((l) => r.app[s][l])));
  console.log(`  ${each.filter((x) => x.verdict === 'PASS').length} of ${each.length} hot spots pass the convergence check; the largest move from mesh 2 to 3: ${(100 * Math.max(...each.map((x) => Math.abs(x.meshes[2] / x.meshes[1] - 1)))).toFixed(1)} %`);
  ok('L6. what is judged never reads below the solids, and the page has their figures');
}
console.log(`wrc-lug-weld-check: ${checks} checks passed`);
