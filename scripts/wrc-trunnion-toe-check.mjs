/**
 * Pipe trunnion: where the shell FE reads the weld toe beside the trunnion, at C and D (trunnion-fe.js toeBeside, 24 Dec 2026):
 *  T1. the toe is where the trunnion's outside surface meets the pipe's, or its pad's, found here by halving on the two
 *      circles; a weld leg is laid off along the outside; the branch and the rigid weld keep the old place;
 *  T2. against a solid model of a trunnion without a weld (public/calculix/sizes.json, Rm/T 10, d/D 0.55) the stress round the
 *      pipe is within 3 % under both loads, where the old place read 16 and 12 % low. A finding, held; nothing was fitted;
 *  T3. on the tab's own example the toe cannot be read: C and D have no number, and nothing names the largest of the
 *      points left: not the comparison, the stress categories, the fatigue screen, the convergence list, the joints or
 *      the modeller;
 *  T4. the page says so in words, says what is not covered with a pad, and shows no broken number.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { trunnionConvergence } from '../src/app/convergence/trunnion-series.js';
import { fatigueBodyHtml } from '../src/app/fatigue/fatigue-card.js';
import { judgedRanges, roundToeRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { asRound } from './lib/as-round.mjs';
import { screenFatigue } from '../src/app/fatigue/iiw-fatigue.js';
import { trunnionFeView } from '../src/app/modeller/trunnion-link-fe.js';
import { trunnionCategories } from '../src/app/stress-categories/trunnion-categories.js';
import { DEFAULT_TRUNNION_CASE, normalizeTrunnionCase, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { combineFe, feTrunnionInput, noGoverningWords, trunnionFeComparison, unitFactors } from '../src/app/trunnion/trunnion-compare.js';
import { WELD_LINK, solveTrunnionFe, toeBeside, trunnionFeGeometry, weldToeRead } from '../src/app/trunnion/trunnion-fe.js';
import { trunnionJointNumbers, trunnionJointRows } from '../src/app/trunnion/trunnion-joint.js';
import { trunnionJointNote } from '../src/app/trunnion/trunnion-joint-view.js';

// The modeller's results bring their style sheet with them, which Node does not read.
registerHooks({ load: (url, context, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)) });
const { trunnionFeHtml } = await import('../src/app/modeller/trunnion-link-results.js');

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a}, expected ${b}`);

// T1.
const example = feTrunnionInput(DEFAULT_TRUNNION_CASE);
{
  const pipe = { pipeOutsideDiameter: 254, pipeWall: 12, trunnionOutsideDiameter: 140, trunnionWall: 6, arm: 300 };
  for (const input of [pipe, { ...pipe, pad: { width: 60, thickness: 8 } }, { ...pipe, weldLeg: 6 }, { ...pipe, trunnionOutsideDiameter: 60, trunnionWall: 0 }, example]) {
    const g = trunnionFeGeometry(input);
    const outside = input.pipeOutsideDiameter / 2 + (input.pad?.thickness ?? 0);
    let [lo, hi] = [0, Math.PI / 2];
    for (let i = 0; i < 80; i += 1) { const mid = (lo + hi) / 2; if (outside * Math.sin(mid) < input.trunnionOutsideDiameter / 2) lo = mid; else hi = mid; }
    let line = 0; // the shells' own weld line, by halving too
    { let [a, b] = [0, Math.PI / 2]; for (let i = 0; i < 80; i += 1) { line = (a + b) / 2; if (g.Rm * Math.sin(line) < g.rt) a = line; else b = line; } }
    const toe = toeBeside(g);
    near(toe.toe, g.Rm * (lo + (input.weldLeg ?? 0) / outside - line), 1e-9, 'the toe from the weld line');
    near(toe.t, (g.Tpad * g.Rm) / outside, 1e-9, 'the wall, as the same angle on the mid-wall');
    assert.equal(toe.readable, toe.toe + 0.4 * toe.t >= 0);
    assert.ok(toe.toe < g.ro - g.rt + (input.weldLeg ?? 0), 'nearer the trunnion than the old place');
  }
  assert.equal(toeBeside(trunnionFeGeometry({ ...pipe, weldLeg: 6, weldLink: WELD_LINK.RIGID })), null, 'a rigid weld keeps its place');
  assert.equal(toeBeside(trunnionFeGeometry({ ...pipe, open: true })), null, 'a branch keeps its place');
  assert.equal(toeBeside(trunnionFeGeometry(example)).readable, false, 'the tab\'s example');
  assert.equal(toeBeside(trunnionFeGeometry({ ...example, trunnionOutsideDiameter: 114.3 })).readable, true, 'a smaller trunnion on the same pad');
}
ok('T1. the toe beside the trunnion is where the outside surfaces meet; a branch and a rigid weld keep theirs');

// T2.
{
  const { pipe, rows } = JSON.parse(readFileSync(new URL('../public/calculix/sizes.json', import.meta.url), 'utf8'));
  const { solid, radius, size, tube } = rows.find((r) => r.name === 'trunnion 10 0.55 0.5');
  const T = pipe.outsideDiameter / 2 / (radius + 0.5);
  const r = solveTrunnionFe({ pipeOutsideDiameter: pipe.outsideDiameter, pipeWall: T, pipeLength: pipe.length, trunnionOutsideDiameter: size * pipe.outsideDiameter, trunnionWall: T * tube, arm: 355.6 }, { level: 1 });
  for (const load of ['FA', 'MC']) {
    const app = r.cases[load].points.find((p) => p.place === 'WELD' && p.location === 'Du').circumferential;
    console.log(`  ${load}: app ${app.toFixed(3)}, solid ${solid[load].toFixed(3)} MPa per unit load, ${((app / solid[load] - 1) * 100).toFixed(1)} %`);
    near(app / solid[load], 1, 0.03, `${load} at Du against the solid`);
  }
}
ok('T2. round the pipe beside the trunnion: within 3 % of the solid model with no weld');

// T3.
const c = normalizeTrunnionCase(DEFAULT_TRUNNION_CASE);
const kellogg = runTrunnionCase(c).kellogg;
const one = solveTrunnionFe(example, { level: 0 });
const meshes = [1, 4, 16].map((k) => ({ ...one, mesh: { ...one.mesh, unknowns: one.mesh.unknowns * k } }));
const factors = unitFactors(c);
// The screen reads the rigid weld's run, whose toe can be read here; were a place not readable, it must say so: this run's points stand in for one.
const judged = judgedRanges(meshes.map(asRound), (r) => roundToeRanges(r, factors), 1);
{
  assert.equal(weldToeRead(one), false);
  for (const load of Object.values(one.cases)) for (const p of load.points) {
    const read = !(p.place === 'WELD' && /^[CD]/u.test(p.location));
    for (const key of ['longitudinal', 'circumferential', 'shear', 'totalLongitudinal', 'stressIntensity']) assert.equal(Number.isFinite(p[key]), read, `${p.place} ${p.location} ${key}`);
    assert.equal(Object.values(p.section).every(Number.isFinite), read);
  }
  const combined = combineFe(one, c);
  assert.equal(combined.governing, null, 'no governing stress');
  assert.ok(Number.isNaN(combined.places.WELD?.along.value) && Number.isNaN(combined.places.WELD?.around.value), 'nor a largest at the weld');
  assert.ok(combined.places.PAD_EDGE.around.value > 0, 'the pad\'s edge is read as before');
  const { rows, governing, points } = trunnionFeComparison(c, kellogg, meshes.slice(0, 2));
  assert.equal(governing, null);
  assert.deepEqual(rows.map((r) => Number.isFinite(r.fe)), [false, false, true, true]);
  assert.deepEqual(points.filter((p) => Number.isFinite(p.signed.stressIntensity)).map((p) => p.location), ['Au', 'Al', 'Bu', 'Bl'], 'what was read is still shown');
  let categories = null;
  assert.doesNotThrow(() => { categories = trunnionCategories(c, one); }, 'said in words, not an error');
  assert.match(categories.problem, /cannot be read/u);
  assert.equal(categories.items, undefined);
  const study = trunnionConvergence(c, kellogg, meshes, { toes: true });
  assert.equal(study.items.filter((i) => i.category).length, 0, 'no category to judge');
  for (const i of study.items) assert.equal(i.judged.verdict, /^(row-[01]|point-[CD].)$/u.test(i.id) ? 'NOT_JUDGED' : 'PASS', i.id);
  for (const signed of [false, true]) assert.deepEqual(roundToeRanges(asRound(one), factors, { signed }).map((r) => [r.id, Boolean(r.unread), Number.isFinite(r.range)]), [['fatigue-WELD', true, false], ['fatigue-PAD_EDGE', false, true]]);
  assert.equal(roundToeRanges(asRound(one), { ML: 1 })[0].unread, true, 'one load alone, though its own largest is along the pipe');
  for (const cycles of ['', 1000]) {
    const screen = screenFatigue(judged, { cycles, amplitude: 'CONSTANT', classId: 'FAT90', gammaM: 1 });
    assert.equal(screen.ok, true, screen.problems.join(' '));
    assert.equal(screen.governing, null, 'no hot spot is named as governing');
    assert.equal(screen.status, 'NO_VERDICT');
    assert.deepEqual(screen.rows.map((r) => r.status), ['NO_VERDICT', cycles ? 'OK' : 'NO_CYCLES']);
  }
  const line = trunnionJointNumbers(solveTrunnionFe({ ...example, weldLeg: 6 }, { level: 0 }), c);
  const rigid = trunnionJointNumbers(solveTrunnionFe({ ...example, weldLeg: 6, weldLink: WELD_LINK.RIGID }, { level: 0 }), c);
  assert.deepEqual(['weld-along', 'weld-around', 'weld-signed'].map((id) => line.values[id]), [null, null, null]);
  assert.ok(line.unread && !line.narrow && line.values['pad-around'] > 0 && line.values['k-inPlane'] > 0);
  assert.ok(!rigid.unread && rigid.values['weld-signed'] > 0, 'the rigid weld is read where it was');
  assert.ok(trunnionJointRows(line, rigid).filter((r) => r.id.startsWith('weld-')).every((r) => r.change === null));
  assert.match(trunnionJointNote(6, line, c), /No hot spot at the weld for the weld-line joint/u);
  assert.match(trunnionJointNote(6, line, c), /11 to 15 % low/u);
  assert.doesNotMatch(trunnionJointNote(6, rigid, c), /No hot spot at the weld/u);
}
ok('T3. the example: C and D have no number, and nothing names the largest of what is left');

// T4.
{
  const { notes } = trunnionFeComparison(c, kellogg, [one]);
  assert.deepEqual(notes.map((n) => n.id), ['unread', 'pad']);
  assert.match(notes[1].text, /has no weld.*13 % low/u);
  assert.equal(noGoverningWords(notes), 'as C and D cannot be read');
  const bare = { ...c, pad: { ...c.pad, on: false } };
  const plain = solveTrunnionFe(feTrunnionInput(bare), { level: 0 });
  assert.deepEqual(trunnionFeComparison(bare, runTrunnionCase(bare).kellogg, [plain]).notes, [], 'no pad, and the toe read: no note');
  const blank = trunnionFeComparison({ ...bare, loads: { ...bare.loads, FC: '' } }, null, [plain]);
  assert.equal(blank.governing, null);
  assert.equal(noGoverningWords(blank.notes), 'until every load is typed');
  const html = trunnionFeHtml(trunnionFeView(c, meshes), { limits: [], padFromTab: false, judging: false });
  assert.match(html, /no largest FE stress intensity, as C and D cannot be read/u);
  assert.match(html, /data-role="trunnion-link-note-pad"/u);
  const fatigue = fatigueBodyHtml('trunnion', { cycles: '', amplitude: 'CONSTANT', classId: 'FAT90', gammaM: 1 }, { groups: [{ rows: judged }] });
  assert.match(fatigue, /it cannot be read/u);
  assert.match(fatigue, /data-status="NO_VERDICT"/u);
  for (const text of [html, fatigue]) assert.doesNotMatch(text, /NaN|undefined|Governing/u);
}
ok('T4. the words on the tab, in the fatigue screen and in the modeller');
console.log(`wrc-trunnion-toe-check: ${checks} checks passed`);
