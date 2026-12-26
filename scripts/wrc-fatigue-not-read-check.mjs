/**
 * What the fatigue screens read and do not read (docs/FATIGUE.md sections 8 and 9; src/app/fatigue/not-read.js).
 *  N1. Every figure in the notes above the screens is what the solids' results hold (tools/calculix/solid/more.json, lugs.json), worked out here again.
 *  N2. Withheld: a converged hot spot that would fit gets no cycles, allowed range, damage or "Fits", typed cycles or not; one that fails still
 *      fails, with its cycles; one not converged stays so. Without it, nothing changes.
 *  N3. The page: the note stands above the inputs and the results; where it withholds, no "Fits", no cycles and no allowed moment under it; a failing one is shown.
 *  N4. Each tab hands its own note to the screen: branch, trunnion (hollow or solid), the WRC 537 tab by the attachment solved, and the shoe, which gives no pass since 2026-12-25 (its figures: wrc-shoe-plates-check.mjs).
 *  N5. The Branch tab's sentence on the two joints calls neither hot spot the highest stress.
 *  N6. The trunnion's data.
 *  N7. The branch's torsion: no "Fits", cycles, damage or allowed moment, alone or in a range between two states, however small; the reason beside it;
 *      one that fails still fails. The same torsion in both states holds nothing, and bending is judged as before. The trunnion's torsion, the same.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { branchFatigueData } from '../src/app/branch/branch-fatigue.js';
import { JOINT_AGAINST_SOLIDS } from '../src/app/branch/branch-joint-view.js';
import { fatigueBodyHtml, mountFatigue } from '../src/app/fatigue/fatigue-card.js';
import { FATIGUE_STATUS_WORDS, screenFatigue } from '../src/app/fatigue/iiw-fatigue.js';
import { AGAINST_SOLIDS as F, BRANCH_TORSION_HELD, NOT_READ, NOZZLE_TORSION_HELD, TRUNNION_TORSION_HELD, trunnionNotRead } from '../src/app/fatigue/not-read.js';
import { trunnionFatigueData } from '../src/app/trunnion/trunnion-fatigue.js';
import { wrcNotRead } from '../src/app/wrc/wrc-fatigue.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const solids = (name) => JSON.parse(read(`tools/calculix/solid/${name}.json`)).rows;
const LOADS = ['FA', 'ML', 'MC', 'MT']; const MOMENTS = ['ML', 'MC', 'MT']; const PULL_AND_BENDING = ['FA', 'ML', 'MC'];
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };

// N1.
{
  const rows = solids('more');
  const family = (f) => rows.filter((r) => r.family === f);
  const ends = (v) => { assert.ok(v.length && v.every(Number.isFinite)); return [Math.min(...v), Math.max(...v)]; };
  const span = (list, loads, f) => ends(list.flatMap((r) => loads.map((l) => f(r.solid, r.app.edge ?? r.app.rigid, l))));
  const side = (solid, app, l) => solid.tube[l] / app[l];
  const off = (solid, app, l) => 1 - app[l] / solid.round[l];
  const pct = (v) => Math.round(100 * v);
  const x = (v) => v.toFixed(1);

  // The Branch tab's joint table reads the run's axis points; the fatigue screens the largest of both sides (more.json: round, tube).
  const branch = family('branch');
  assert.ok(branch.every((r) => LOADS.every((l) => r.solid.tube[l] > r.solid.round[l])), 'the branch\'s side is the higher one in every branch');
  assert.deepEqual({ models: branch.length, bare: span(branch.filter((r) => !r.pad), MOMENTS, side).map(x), padded: span(branch.filter((r) => r.pad), MOMENTS, side).map(x) },
    { ...F.joint, bare: [...F.joint.bare], padded: [...F.joint.padded] }, 'N1 the joint table');
  const both = (list, loads) => ends(list.flatMap((r) => loads.map((l) => Math.max(r.app.round[l], r.app.tube[l]) / Math.max(r.solid.round[l], r.solid.tube[l]) - 1))).map(pct);
  console.log('  highest on either side, app over solid: before (the tab\'s old reading) and now, FA ML MC MT');
  for (const r of [...branch, ...family('trunnion'), ...family('nozzle')]) {
    const ratio = (f) => LOADS.map((l) => { const v = f(l); return (v === null ? 'none' : (v / Math.max(r.solid.round[l], r.solid.tube[l])).toFixed(2)).padStart(5); }).join('');
    console.log(`  ${r.name.padEnd(26)} ${ratio((l) => r.app[{ branch: 'rigid', trunnion: 'main', nozzle: 'edge' }[r.family]][l])}   ${ratio((l) => Math.max(r.app.round[l], r.app.tube[l]))}`);
  }
  const thick = (f, loads) => { const list = solids('thick').filter((r) => r.family === f); assert.ok(list.every((r) => r.tube === 1), 'N1 every one has all of the pipe\'s wall'); return { models: list.length, bending: both(list, loads), torsion: both(list, ['MT']) }; };
  assert.ok([...branch, ...family('trunnion')].every((r) => r.tube === 0.5), 'every one has half the pipe\'s wall');
  assert.deepEqual({ models: branch.length, bending: both(branch, ['ML', 'MC']), torsion: both(branch, ['MT']), torsionLowOn: branch.filter((r) => both([r], ['MT'])[0] < 0).length, thick: thick('branch', ['ML', 'MC']) }, { ...F.branch, bending: [...F.branch.bending], torsion: [...F.branch.torsion] }, 'N1 branch');
  const trunnion = family('trunnion');
  assert.deepEqual({ models: trunnion.length, bending: both(trunnion, PULL_AND_BENDING), torsion: both(trunnion, ['MT']), torsionLowOn: trunnion.filter((r) => both([r], ['MT'])[0] < 0).length, thick: thick('trunnion', PULL_AND_BENDING) }, { ...F.trunnion, bending: [...F.trunnion.bending], torsion: [...F.trunnion.torsion] }, 'N1 trunnion');
  const nozzle = family('nozzle');
  const open = [...branch, ...nozzle];
  assert.deepEqual({ models: nozzle.length, bending: both(nozzle, PULL_AND_BENDING), torsion: both(nozzle, ['MT']), openLow: [open.filter((r) => Math.max(r.app.round.MT, r.app.tube.MT) < Math.max(r.solid.round.MT, r.solid.tube.MT)).length, open.length] },
    { ...F.nozzleWeld, bending: [...F.nozzleWeld.bending], torsion: [...F.nozzleWeld.torsion], openLow: [...F.nozzleWeld.openLow] }, 'N1 nozzle with its weld');
  assert.deepEqual([...new Set(nozzle.map((r) => r.tube))], [0.5, 1], 'half and all of the shell\'s wall');
  assert.deepEqual({ models: nozzle.length, loaded: x(span(nozzle, PULL_AND_BENDING, side)[1]), torsion: span(nozzle, ['MT'], side).map(x), torsionLow: span(nozzle, ['MT'], off).map(pct), alongLow: pct(span(nozzle, ['ML'], off)[1]) },
    { ...F.nozzle, torsion: [...F.nozzle.torsion], torsionLow: [...F.nozzle.torsionLow] }, 'N1 nozzle');
  const lugs = solids('lugs');
  const lugLow = (loads) => { const v = lugs.flatMap((r) => loads.map((l) => 1 - r.app[l].mid / r.solid[l].all)); return [Math.min(...v), Math.max(...v)]; };
  assert.deepEqual({ models: lugs.length, torsionLow: lugLow(['MT']).map(pct), otherLow: pct(lugLow(PULL_AND_BENDING)[1]) }, { ...F.lug, torsionLow: [...F.lug.torsionLow] }, 'N1 lug');
  assert.ok(lugs.every((r) => r.solid.MT.at > 0.4 && r.solid.MT.at < 1), 'under torsion the highest is off the middle');
  const said = (key, words) => { for (const w of words) assert.ok(NOT_READ[key].text.includes(w), `N1 the ${key} warning holds "${w}"`); };
  said('branch', ['21 to 50 % high under bending', 'from 11 % low to 20 % high', 'On 5 branches as thick as the run it read 6 to 36 % high under bending and 8 to 14 % high under torsion', 'any torsion in it gets no "Fits", no cycles and no allowed moment']);
  assert.match(BRANCH_TORSION_HELD, /up to 11 % low \(on 5 of 10 solid models\)/u);
  said('trunnion', ['20 to 58 % high under a pull or bending', 'from 6 % low to 17 % high', 'On 5 trunnions as thick as the pipe it read 4 to 46 % high under a pull or bending and 1 to 20 % high under torsion', 'any torsion in it gets no "Fits"']);
  assert.match(TRUNNION_TORSION_HELD, /up to 6 % low \(on 1 of 10 solid models\)/u);
  said('nozzleWeld', ['10 nozzles, with half and all of the shell\'s wall', '2 to 59 % high under a pull or bending', 'from 1 % low to 16 % high', 'up to 11 % low', 'any torsion in it gets no "Fits"', 'with a pad was compared as a branch only']);
  assert.match(NOZZLE_TORSION_HELD, /up to 11 % low \(on 6 of 20 solid models of branches and nozzles\)/u);
  said('nozzle', ['shell\'s side only', 'up to 3.8 times', '1.8 to 5.1 times', '9 to 64 % low', 'up to 46 % low']);
  said('lug', ['middles', '59 to 77 % low', 'up to 23 % low', 'not read here']);
}
ok('N1. the warnings\' figures are the solids\' results');

const good = { id: 'a', label: 'a', range: 50, thickness: 10, verdict: 'PASS' };
const high = { id: 'h', label: 'h', range: 100, thickness: 10, verdict: 'PASS' }; // 1.458 million cycles
const unsettled = { id: 'u', label: 'u', range: 100, thickness: 10, verdict: 'NOT_CONVERGED' };
const HOLD = { withhold: true };

// N2.
for (const cycles of ['', 1000]) {
  const s = screenFatigue([good, high, unsettled], { cycles }, HOLD);
  for (const r of s.rows) assert.deepEqual([r.allowable, r.allowedRange, r.damage], [null, null, null], `N2 ${r.id} at ${cycles}: no cycles, allowed range or damage`);
  assert.deepEqual(s.rows.map((r) => r.status), ['NOT_ALL_READ', 'NOT_ALL_READ', 'NO_VERDICT']);
  assert.equal(s.status, 'NOT_ALL_READ'); assert.equal(s.governing, null);
  assert.deepEqual(s.rows.map((r) => r.range), [50, 100, 100], 'N2 the ranges are still given');
}
{
  const s = screenFatigue([good, high], { cycles: 2e6 }, HOLD);
  assert.deepEqual(s.rows.map((r) => r.status), ['NOT_ALL_READ', 'FAILS']);
  assert.equal(s.status, 'FAILS', 'N2 one that already fails still fails');
  assert.equal(s.governing.id, 'h'); assert.ok(Math.abs(s.rows[1].damage - 2e6 / 1458000) < 1e-9);
  assert.equal(screenFatigue([good, high], { cycles: 1000 }).status, 'OK', 'N2 a screen that is not withheld is as it was');
  assert.equal(screenFatigue([good], { cycles: '' }).status, 'NO_CYCLES');
}
ok('N2. withheld: no cycles, allowed range or fit; a hot spot that fails still fails');

// N3.
{
  const settings = { classId: 'FAT90', gammaM: 1 };
  for (const cycles of ['', 1000]) {
    const html = fatigueBodyHtml('t', { ...settings, cycles }, { groups: [{ rows: [good, high] }], perUnit: [{ id: 'unit-MC', name: 'Out-of-plane', unit: 'kN·m', range: 40, thickness: 10, verdict: 'PASS' }] }, HOLD);
    assert.doesNotMatch(html, /Fits|shoe__verdict--ok|Governing|\d kN·m<\/td>|\d,\d{3}/u, `N3 at ${cycles || 'no'} cycles`);
    assert.ok(html.includes(FATIGUE_STATUS_WORDS.NOT_ALL_READ)); assert.match(html, /<td>No verdict<\/td>/u);
    assert.match(html, /<td>100\.0<\/td>/u, 'N3 the range is on the page');
  }
  // Even where 1 kN·m itself would fail, no allowed moment is given.
  assert.doesNotMatch(fatigueBodyHtml('t', { ...settings, cycles: 2e6 }, { groups: [], perUnit: [{ id: 'unit-MC', name: 'x', unit: 'kN·m', range: 400, thickness: 10, verdict: 'PASS' }] }, HOLD), /\d kN·m<\/td>/u);
  assert.match(fatigueBodyHtml('t', { ...settings, cycles: 2e6 }, { groups: [{ rows: [good, high] }] }, HOLD), /Does not fit/u);

  // Mounted: a stand-in for the page keeps what each slot holds.
  const mount = (notRead) => {
    const slots = {};
    const host = { querySelector: (sel) => { const key = /data-slot="([^"]+)"/u.exec(sel)[1]; slots[key] ??= { innerHTML: '' }; return slots[key]; }, addEventListener() {}, removeEventListener() {}, replaceChildren() {} };
    mountFatigue(host, { name: 't', intro: '', storage: null, notRead, rowsOf: () => ({ groups: [{ rows: [good] }] }) });
    return { slots, page: host.innerHTML };
  };
  const held = mount(() => NOT_READ.nozzle);
  const order = ['fatigue-not-read', 'fatigue-inputs', 'fatigue-body'].map((slot) => held.page.indexOf(`data-slot="${slot}"`));
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], 'N3 the warning is above the inputs and the results');
  assert.match(held.slots['fatigue-not-read'].innerHTML, /role="note" data-role="t-fatigue-not-read"><strong>No fatigue pass from this screen/u);
  assert.match(held.slots['fatigue-body'].innerHTML, /data-status="NOT_ALL_READ"/u, 'N3 the warning withholds the verdict');
  assert.match(held.slots['fatigue-not-read'].innerHTML, /shoe__verdict--bad/u);
  const both = mount(() => NOT_READ.branch);
  assert.match(both.slots['fatigue-not-read'].innerHTML, /<strong>This screen reads both sides of the weld/u);
  assert.doesNotMatch(both.slots['fatigue-not-read'].innerHTML, /shoe__verdict--bad/u, 'N3 no warning where both sides are read');
  assert.match(both.slots['fatigue-body'].innerHTML, /data-status="NO_CYCLES"/u, 'N3 nor is anything withheld');
  const warned = mount(() => ({ withhold: false, title: 'A warning.', text: 'It only warns.' }));
  assert.match(warned.slots['fatigue-not-read'].innerHTML, /It only warns/u);
  assert.match(warned.slots['fatigue-body'].innerHTML, /data-status="NO_CYCLES"/u, 'N3 a warning alone withholds nothing');
  for (const [key, words] of [['shoeMeet', /shoe__verdict--bad.*a plate of this shoe ends on another one/us], ['shoePad', /shoe__verdict--bad.*the shoe stands on a pad/us]]) {
    const shoe = mount(() => NOT_READ[key]); assert.match(shoe.slots['fatigue-not-read'].innerHTML, words);
    assert.match(shoe.slots['fatigue-body'].innerHTML, /data-status="NOT_ALL_READ"/u, `N3 ${key} gives no pass`);
  }
  assert.equal(mount(() => null).slots['fatigue-not-read'].innerHTML, '');
}
ok('N3. the page: the warning above the results, and nothing under it that reads as a pass');

// N4.
{
  const wired = (file, key) => assert.match(read(file), new RegExp(`notRead: \\(\\) => NOT_READ\\.${key},`, 'u'), `N4 ${file}`);
  wired('src/app/branch/branch-panel.js', 'branch');
  assert.match(read('src/app/shoe/shoe-fe-panel.js'), /return input && shoeNotRead\(input\); \},/u, 'N4 the shoe\'s own plates choose its note');
  assert.match(read('src/app/wrc/wrc-fatigue.js'), /notRead: \(\) => wrcNotRead\(getRuns\(\)\)/u);
  assert.match(read('src/app/wrc/wrc-panel.js'), /mountWrcFatigue\(\$\('\[data-slot="feFatigue"\]'\), \{ getRuns: fatigueRuns \}\)/u);
  assert.equal(wrcNotRead({ run: { result: { geometry: { halfWidth: 50, halfLength: 100 } } } }), NOT_READ.lug);
  assert.equal(wrcNotRead({ run: { result: { geometry: { attachmentRadius: 80 } } } }), NOT_READ.nozzle);
  assert.match(read('src/app/lafea/lug-shell.js'), /const geometry = \{[^}]*halfWidth/u, 'a lug\'s result has the half width it is known by');
  assert.doesNotMatch(read('src/app/lafea/nozzle-shell.js'), /const geometry = \{[^}]*halfWidth/u);
  assert.match(read('src/app/trunnion/trunnion-panel.js'), /notRead: \(\) => trunnionNotRead\(state\),/u);
  assert.equal(trunnionNotRead({ trunnion: { wall: '0' } }), NOT_READ.solidTrunnion, 'N4 a solid bar\'s own side is not read');
  for (const wall of ['', '5']) assert.equal(trunnionNotRead({ trunnion: { wall } }), NOT_READ.trunnion);
  assert.match(read('src/app/trunnion/trunnion-panel.js'), /rowsOf: \(settings\) => trunnionFatigueData\(joint\.runOf\('rigid'\), state, settings\),/u, 'N4 the trunnion\'s screen reads the rigid joint\'s run');
  assert.match(read('src/app/trunnion/trunnion-panel.js'), /mountTrunnionJoint\([^;]*onRun: \(\) => fatigue\?\.refresh\(\)/u, 'N4 and is drawn again when it has solved');
  for (const [key, held] of [['branch', false], ['trunnion', false], ['solidTrunnion', true], ['nozzle', true], ['lug', true], ['shoe', false], ['shoeMeet', true], ['shoePad', true], ['nozzleWeld', false], ['lugWeld', false]]) assert.equal(NOT_READ[key].withhold, held, `N4 ${key}`);
}
ok('N4. every tab has its own warning');

// N5.
assert.match(JOINT_AGAINST_SOLIDS, /^Neither hot spot is the highest stress at the weld: both are on the run's side only\. The branch's own side is not in this table \(the fatigue screen below reads it\)/u);
for (const words of ['1.5 to 3.4 times what the rigid weld reads', '1.7 to 6.4 times with one', '20 to 40 % low', '8 % low to 8 % high']) assert.ok(JOINT_AGAINST_SOLIDS.includes(words), `N5 "${words}"`);
ok('N5. the Branch tab points to neither joint\'s hot spot as the highest');

// N6. The trunnion's data: the rigid run or the reason why not, the loads as typed, and a blank one asked for.
{
  const state = { loads: { FA: '2000', FL: '0', FC: '0', ML: '0', MC: '0', MT: '0' }, trunnion: { wall: '5' } };
  const point = (place, v) => ({ place, angle: 0, face: 'outside', across: v, along: 0, shear: 0 });
  const mesh = (i, link = 'RIGID') => ({ mesh: { unknowns: 5000 * 4 ** i }, geometry: { T: 8, Tpad: 8, tw: 4, toeWeld: 6, toePad: null, weld: { link } }, cases: Object.fromEntries(['FA', 'FL', 'FC', 'ML', 'MC', 'MT'].map((l) => [l, { round: [point('WELD', 3), point('WELD_TUBE', 7)] }])) });
  const run = { state: 'done', results: [0, 1, 2].map((i) => mesh(i)) };
  assert.deepEqual(trunnionFatigueData(run, state).groups[0].rows.map((r) => [r.id, r.range, r.thickness, r.verdict]), [['fatigue-WELD', 6, 8, 'PASS'], ['fatigue-WELD_TUBE', 14, 4, 'PASS']]);
  const between = (b) => trunnionFatigueData(run, state, { mode: 'STATES', ...Object.fromEntries(Object.entries({ ...state.loads, ...b }).map(([k, v]) => [`B.${k}`, v])) });
  assert.equal(between({ FA: '-1000' }).groups[0].rows[1].range, 21, 'N6 3 kN between the two');
  assert.equal(between({ FA: '2000' }).groups[0].rows[1].range, 0);
  assert.match(between({ FA: '' }).problem, /^Input required: FA/u);
  assert.match(trunnionFatigueData(run, { ...state, loads: { ...state.loads, FC: '' } }).problem, /^Input required: FC/u, 'N6 a blank load is not 0');
  assert.match(trunnionFatigueData({ state: 'none', needs: ['Input required: Fillet weld leg.'], results: [] }, state).problem, /needs: Input required: Fillet weld leg/u);
  assert.match(trunnionFatigueData({ state: 'done', results: [mesh(0, 'LINE')] }, state).problem, /no rigid weld/u);
}
ok('N6. the trunnion\'s screen: both sides of the rigid weld at the loads typed, or the reason why not');

// N7.
{
  const point = (place, v) => ({ place, angle: 0, face: 'outside', across: v, along: 0, shear: 0 });
  const unit = (id, range) => ({ id: `unit-${id}`, spot: 'fatigue-WELD_TUBE', name: id, unit: 'kN·m', range, thickness: 4, location: 'x' });
  const results = [0, 1, 2].map((i) => ({ mesh: { unknowns: 5000 * 4 ** i }, geometry: { T: 8, Tpad: 8, tw: 4, toeWeld: 6, toePad: null, weld: { link: 'RIGID' } },
    fatigueUnit: [unit('ML', 20), unit('MC', 40), unit('MT', 10)],
    fatigueCases: Object.fromEntries([['ML', 20], ['MC', 40], ['MT', 10]].map(([l, v]) => [l, { round: [point('WELD', v / 2), point('WELD_TUBE', v)] }])) }));
  const run = { state: 'done', results };
  const page = (cycles, settings = {}) => fatigueBodyHtml('branch', { classId: 'FAT90', gammaM: 1, cycles, ...settings }, branchFatigueData(run, settings), { withhold: NOT_READ.branch.withhold });
  const why = 'under torsion this screen reads up to 11 % low';
  // Each moment alone.
  for (const cycles of ['', '1000', '100000']) {
    const [ml, mc, mt] = page(cycles).match(/<tr data-fatigue-unit.*?<\/tr>/gsu);
    assert.match(mt, new RegExp(`<td>No verdict: ${why}`, 'u'), `N7 torsion alone at ${cycles || 'no'} cycles`);
    assert.doesNotMatch(mt, /\d kN·m<\/td>/u); assert.match(mt, /<td>10\.000 per kN·m<\/td>/u, 'N7 its range is shown');
    for (const row of [ml, mc]) { assert.doesNotMatch(row, /No verdict/u); if (cycles) assert.match(row, /<td>[\d.]+ kN·m<\/td>/u, 'N7 bending keeps its allowed moment'); }
  }
  // Between two states.
  const typed = (a, b) => ({ mode: 'STATES', ...Object.fromEntries(Object.entries({ A: a, B: b }).flatMap(([k, [ML, MC, MT]]) => [[`${k}.ML`, ML], [`${k}.MC`, MC], [`${k}.MT`, MT]])) });
  const verdictOf = (html) => /data-role="branch-fatigue-verdict" data-status="([A-Z_]+)"/u.exec(html)[1];
  for (const [a, b] of [[['0', '0', '1'], ['0', '0', '0']], [['1', '1', '1'], ['0', '0', '-1']], [['0', '1', '0'], ['0', '0', '0.001']]]) {
    for (const cycles of ['', '1000']) {
      const html = page(cycles, typed(a, b));
      assert.equal(verdictOf(html), 'NOT_ALL_READ', `N7 states ${a} and ${b}`);
      assert.doesNotMatch(html, /Fits|shoe__verdict--ok|Governing|\d,\d{3}|over 10/u); assert.ok(html.includes(`No fatigue verdict: ${why}`));
      assert.equal((html.match(/<td>—<\/td><td>—<\/td><td>No verdict<\/td>/gu) ?? []).length, 2, 'N7 no cycles or damage in any row');
    }
  }
  const failing = page('2000000', typed(['0', '3', '1'], ['0', '0', '0'])); // 130 MPa on the branch, 65 on the run
  assert.equal(verdictOf(failing), 'FAILS', 'N7 one that already fails still fails');
  assert.match(failing, /Does not fit.*Governing.*For the others: under torsion/su); assert.match(failing, /<td>No verdict<\/td>/u); assert.doesNotMatch(failing, /<td>Fits<\/td>/u);
  for (const mt of ['0', '5', '-0.3']) assert.equal(verdictOf(page('1000', typed(['0', '1', mt], ['0', '0', mt]))), 'OK', `N7 the same torsion in both (${mt}) has no range`);
  assert.equal(verdictOf(page('2000000', typed(['0', '3', '1'], ['0', '0', '1']))), 'FAILS');
  // The trunnion's, the same: held with torsion in the range, and judged without.
  const trunnionAt = (MT, settings) => trunnionFatigueData({ state: 'done', results: results.map((r) => ({ ...r, cases: Object.fromEntries(['FA', 'FL', 'FC', 'ML', 'MC', 'MT'].map((l) => [l, r.fatigueCases[l] ?? r.fatigueCases.ML])) })) },
    { loads: { FA: '0', FL: '0', FC: '0', ML: '0', MC: '1000', MT }, trunnion: { wall: '4' } }, settings);
  const judged = (MT, settings) => /data-status="([A-Z_]+)"/u.exec(fatigueBodyHtml('trunnion', { cycles: 1000 }, trunnionAt(MT, settings)))[1];
  assert.ok(trunnionAt('1').groups.every((g) => g.held === TRUNNION_TORSION_HELD)); assert.equal(judged('1'), 'NOT_ALL_READ', 'N7 a trunnion\'s torsion gets no pass');
  assert.equal(judged('0'), 'OK', 'N7 its bending is judged');
  const stateB = (MT) => ({ mode: 'STATES', 'B.FA': '0', 'B.FL': '0', 'B.FC': '0', 'B.ML': '0', 'B.MC': '0', 'B.MT': MT });
  assert.equal(judged('1000', stateB('0')), 'NOT_ALL_READ'); assert.equal(judged('1000', stateB('1000')), 'OK', 'N7 the same torsion in both has no range');
}
ok('N7. a branch\'s or trunnion\'s torsion gets no pass, alone or in a range between two states; what fails still fails');

console.log(`wrc-fatigue-not-read-check: ${checks} pass`);
