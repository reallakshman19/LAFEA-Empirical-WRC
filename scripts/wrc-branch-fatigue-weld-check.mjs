/**
 * The Branch tab's fatigue screen reads the run with the rigid weld, and no other (roadmap 3.2, docs/BRANCH.md section 6).
 *  W1. Why not the main run: against the welded CalculiX solids of public/calculix/sizes.json it reads low on the run under MC; the table is printed.
 *  W2. No run, or one that is stale, running, stopped or failed: no number, and the reason. The same for a run without a
 *      weld, or with the weld-line joint, and for a pad too narrow to read the toe.
 *  W3. A finished rigid run: its own ranges, judged on its own meshes; one mesh is not judged, so no allowed range.
 *  W4. The wiring: the tab hands the screen joint.runOf('rigid') and nothing else, and the worker, run here, solves all three
 *      joints and gives fatigue numbers for the rigid weld alone.
 *  W5. Solved: a branch of the solids' results with the rigid weld gives the file's own number, on the branch's side, above both the run without a
 *      weld and the solid.
 * BRANCH_FATIGUE_QUICK=1 (the falsifiers) leaves out W5.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { branchFatigueData } from '../src/app/branch/branch-fatigue.js';
import { branchFeInput } from '../src/app/branch/branch-fe.js';
import { fatigueBodyHtml } from '../src/app/fatigue/fatigue-card.js';
import { branchUnitRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const sizes = JSON.parse(read('public/calculix/sizes.json'));
const rows = sizes.rows.filter((r) => r.family === 'branch-weld');

// W1.
{
  const off = (run, load) => rows.map((r) => r.across[run][load] / r.across.solid[load] - 1);
  assert.equal(rows.length, 8);
  assert.equal(off('main', 'MC').filter((v) => v < -0.1).length, 7, 'without a weld, 12 to 21 % low on the run under MC on 7 of the 8');
  const p = (v) => `${v < 0 ? '-' : '+'}${Math.abs(v * 100).toFixed(1)} %`.padStart(8);
  console.log('  on the run, at the axis points: radius d/D tube   MC no weld  rigid   ML no weld  rigid');
  rows.forEach((r, i) => console.log(`  ${String(r.radius).padStart(4)} ${r.size} ${r.tube}   ${p(off('main', 'MC')[i])} ${p(off('rigid', 'MC')[i])}   ${p(off('main', 'ML')[i])} ${p(off('rigid', 'ML')[i])}`));
  ok('W1. why the main run is not read');
}

// Made-up runs: the point stresses do not matter here, the source of the numbers does.
const mesh = (i, mc, geometry = {}) => ({ mesh: { unknowns: 5000 * 4 ** i }, geometry: { T: 8, Tpad: 8, toeWeld: 6, toePad: null, weld: { link: 'RIGID' }, ...geometry }, fatigueUnit: [{ id: 'unit-MC', name: 'Out-of-plane moment', unit: 'kN·m', range: mc, thickness: 8, location: 'x' }] });
const meshes = (geometry) => [104, 101, 100.25].map((mc, i) => mesh(i, mc, geometry));
const page = (data) => fatigueBodyHtml('branch', { cycles: '100000', classId: 'FAT90', gammaM: 1 }, data);

// W2.
{
  const refused = [
    [{ state: 'none', needs: [], results: [] }, /needs the run with the rigid weld\. Press/u],
    [{ state: 'none', needs: ['a branch at 90 degrees.'], results: [] }, /needs: a branch at 90 degrees\./u],
    [{ state: 'stale', results: [] }, /inputs have changed/u],
    [{ state: 'running', results: [] }, /still solving/u],
    [{ state: 'stopped', results: meshes() }, /was stopped/u],
    [{ state: 'error', error: 'out of memory', results: meshes() }, /failed \(out of memory\)/u],
    [{ state: 'done', results: [] }, /no rigid weld/u],
    [{ state: 'done', results: meshes({ weld: null }) }, /no rigid weld/u],
    [{ state: 'done', results: meshes({ weld: { link: 'LINE' } }) }, /no rigid weld/u],
    [{ state: 'done', results: meshes({ Tpad: 14, toePad: 19.9 }) }, /pad is too narrow/u],
  ];
  for (const [run, why] of refused) {
    const data = branchFatigueData(run);
    assert.deepEqual(Object.keys(data), ['problem'], `${run.state}: no numbers`);
    assert.match(data.problem, /^No fatigue result: /u);
    assert.match(data.problem, why);
    const html = page(data);
    assert.match(html, /data-role="branch-fatigue-none"/u);
    assert.doesNotMatch(html, /<table/u, `${run.state}: no table`);
  }
  ok('W2. no rigid-weld run, no result, and the reason');
}

// W3.
{
  const data = branchFatigueData({ state: 'done', results: meshes() });
  assert.equal(data.perUnit[0].range, 101, 'the second mesh is shown');
  assert.equal(data.perUnit[0].verdict, 'PASS');
  assert.match(page(data), /<td>[\d.]+ kN·m<\/td>/u, 'a settled range gets its allowed moment');
  assert.equal(branchFatigueData({ state: 'done', results: meshes({ Tpad: 14, toePad: 20 }) }).perUnit.length, 1, 'the outer point just on the pad');
  const one = branchFatigueData({ state: 'done', results: meshes().slice(0, 1) });
  assert.notEqual(one.perUnit[0].verdict, 'PASS');
  assert.match(page(one), /No verdict/u);
  // Between two moment states: the same run, the difference of the two, and a blank moment is asked for.
  const point = (f) => [{ place: 'WELD', angle: 0, face: 'outside', across: f, along: 0, shear: 0 }];
  const states = (settings, geometry) => branchFatigueData({ state: 'done', results: meshes(geometry).map((m) => ({ ...m, fatigueCases: { ML: { round: point(3) }, MC: { round: point(m.fatigueUnit[0].range) }, MT: { round: point(0) } } })) }, { mode: 'STATES', ...settings });
  const typed = { 'A.ML': '2', 'A.MC': '1', 'A.MT': '0', 'B.ML': '0', 'B.MC': '-1', 'B.MT': '0' };
  const [row] = states(typed).groups[0].rows;
  assert.ok(Math.abs(row.range - (2 * 3 + 2 * 101)) < 1e-9 && row.verdict === 'PASS', `the range between the states: ${row.range}`);
  assert.match(states({ ...typed, 'B.MC': '' }).problem, /^Input required: Out-of-plane moment, state B\. Type 0/u);
  assert.match(states(typed, { weld: null }).problem, /no rigid weld/u, 'the states read the rigid run too');
  ok('W3. a finished rigid run: its own ranges and its own convergence verdict');
}

// W4.
{
  const panel = read('src/app/branch/branch-panel.js');
  assert.match(panel, /rowsOf: \(settings\) => branchFatigueData\(joint\.runOf\('rigid'\), settings\)/u, 'the screen reads the rigid joint\'s run');
  assert.doesNotMatch(panel, /judgedUnitRanges|branchUnitRanges|fatigueUnit/u, 'the tab gives it nothing of its main run');
  // The worker itself, with a stand-in for its page: every joint the tab solves comes back, and only the rigid one with fatigue numbers.
  const sent = [];
  globalThis.self = { postMessage: (m) => sent.push(structuredClone(m)) };
  await import('../src/app/branch/branch-worker.js');
  const spec = { runOutsideDiameter: 168.3, runWall: 7, branchOutsideDiameter: 60.3, branchWall: 4, branchLength: 80, runLength: 700 };
  for (const [link, joint, fatigue] of [[{}, false, false], [{ weldLeg: 4, weldLink: 'LINE' }, true, false], [{ weldLeg: 4, weldLink: 'RIGID' }, true, true]]) {
    globalThis.self.onmessage({ data: { spec: { ...spec, ...link }, level: 0 } });
    const { ok: solved, error, result } = sent.at(-1);
    assert.equal(solved, true, `${link.weldLink ?? 'no weld'}: ${error}`);
    assert.deepEqual([Boolean(result.joint), Boolean(result.fatigueUnit), Boolean(result.fatigueCases)], [joint, fatigue, fatigue], `${link.weldLink ?? 'no weld'}: what the worker sends`);
  }
  delete globalThis.self;
  ok('W4. the tab hands the screen the rigid weld\'s run and no other');
}

// W5. The solids' 10, 0.55 branch without a pad, as tools/calculix/solid/more.mjs builds it (mesh 2).
if (process.env.BRANCH_FATIGUE_QUICK !== '1') {
  const file = JSON.parse(read('tools/calculix/solid/more.json'));
  const row = file.rows.find((r) => r.name === 'branch 10 0.55');
  const D = file.pipe.outsideDiameter;
  const T = D / 2 / (row.radius + 0.5);
  const input = branchFeInput({ runOutsideDiameter: D, runWall: T, branchOutsideDiameter: row.size * D, branchWall: T * row.tube, branchLength: 1.2 * row.size * D, runLength: file.pipe.length });
  const result = solveTrunnionFe({ ...input, weldLeg: row.leg * T, weldLink: 'RIGID' }, { level: 1, poissonRatio: 0.3 });
  const { perUnit } = branchFatigueData({ state: 'done', results: [{ mesh: result.mesh, geometry: result.geometry, fatigueUnit: branchUnitRanges(result) }] });
  for (const load of ['MC', 'ML']) {
    const u = perUnit.find((x) => x.id === `unit-${load}`);
    assert.ok(Math.abs(u.range / row.app.tube[load] - 1) < 1e-3, `${load}: ${u.range} against the file's ${row.app.tube[load]}`);
    assert.equal(u.spot, 'fatigue-WELD_TUBE', `${load}: the branch's side governs`);
    assert.ok(u.range > row.solid.tube[load] && u.range > 1.5 * row.app.main[load], `${load}: above the solid, and well above the run without a weld`);
  }
  ok('W5. solved: the screen\'s range is the branch\'s side of the rigid weld');
}
console.log(`wrc-branch-fatigue-weld-check: ${checks} checks passed`);
