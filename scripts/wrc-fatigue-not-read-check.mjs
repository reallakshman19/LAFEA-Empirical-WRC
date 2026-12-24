/**
 * What the fatigue screens do not read (docs/FATIGUE.md section 8; src/app/fatigue/not-read.js).
 *  N1. Every figure in the warnings is what the solids' results hold (tools/calculix/solid/more.json, lugs.json), worked out here again.
 *  N2. Withheld: a converged hot spot that would fit gets no cycles, allowed range, damage or "Fits", typed cycles or not; one that fails still
 *      fails, with its cycles; one not converged stays so. Without it, nothing changes.
 *  N3. The page: the warning stands above the inputs and the results; no "Fits", no cycles and no allowed moment under it; a failing one is shown.
 *  N4. Each tab hands its own warning to the screen: branch, trunnion, the WRC 537 tab by the attachment solved, and the shoe, which only warns.
 *  N5. The Branch tab's sentence on the two joints calls neither hot spot the highest stress, and its note agrees with the warning.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JOINT_AGAINST_SOLIDS } from '../src/app/branch/branch-joint-view.js';
import { branchFatigueNote } from '../src/app/branch/branch-fatigue.js';
import { fatigueBodyHtml, mountFatigue } from '../src/app/fatigue/fatigue-card.js';
import { FATIGUE_STATUS_WORDS, screenFatigue } from '../src/app/fatigue/iiw-fatigue.js';
import { AGAINST_SOLIDS as F, NOT_READ } from '../src/app/fatigue/not-read.js';
import { wrcNotRead } from '../src/app/wrc/wrc-fatigue.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const solids = (name) => JSON.parse(read(`tools/calculix/solid/${name}.json`)).rows;
const LOADS = ['FA', 'ML', 'MC', 'MT']; const MOMENTS = ['ML', 'MC', 'MT']; const PULL_AND_BENDING = ['FA', 'ML', 'MC'];
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };

// N1.
{
  const rows = solids('more');
  const SCREEN = { branch: 'rigid', trunnion: 'main', nozzle: 'edge' }; // the run each tab's screen reads
  const family = (f) => rows.filter((r) => r.family === f && r.app[SCREEN[f]].ML !== null);
  const span = (list, loads, f) => { const v = list.flatMap((r) => loads.map((l) => f(r.solid, r.app[SCREEN[r.family]], l))); assert.ok(v.length && v.every(Number.isFinite)); return [Math.min(...v), Math.max(...v)]; };
  const side = (solid, app, l) => solid.tube[l] / app[l];
  const off = (solid, app, l) => 1 - app[l] / solid.round[l];
  const pct = (v) => Math.round(100 * v);
  const x = (v) => v.toFixed(1);

  const branch = family('branch');
  assert.ok(branch.every((r) => LOADS.every((l) => r.solid.tube[l] > r.solid.round[l])), 'the branch\'s side is the higher one in every branch');
  assert.ok(branch.every((r) => r.tube === 0.5), 'every branch has half the run\'s wall');
  assert.deepEqual({
    models: branch.length, bare: span(branch.filter((r) => !r.pad), MOMENTS, side).map(x), padded: span(branch.filter((r) => r.pad), MOMENTS, side).map(x),
    torsionLow: pct(span(branch, ['MT'], off)[1]),
  }, { ...F.branch, bare: [...F.branch.bare], padded: [...F.branch.padded] }, 'N1 branch');
  const trunnion = family('trunnion');
  assert.ok(trunnion.every((r) => r.tube === 0.5));
  assert.deepEqual({ models: trunnion.length, loaded: x(span(trunnion, PULL_AND_BENDING, side)[1]), torsion: span(trunnion, ['MT'], side).map(x), torsionLow: span(trunnion, ['MT'], off).map(pct) },
    { ...F.trunnion, torsion: [...F.trunnion.torsion], torsionLow: [...F.trunnion.torsionLow] }, 'N1 trunnion');
  const nozzle = family('nozzle');
  assert.deepEqual({ models: nozzle.length, loaded: x(span(nozzle, PULL_AND_BENDING, side)[1]), torsion: span(nozzle, ['MT'], side).map(x), torsionLow: span(nozzle, ['MT'], off).map(pct), alongLow: pct(span(nozzle, ['ML'], off)[1]) },
    { ...F.nozzle, torsion: [...F.nozzle.torsion], torsionLow: [...F.nozzle.torsionLow] }, 'N1 nozzle');
  const lugs = solids('lugs');
  const lugLow = (loads) => { const v = lugs.flatMap((r) => loads.map((l) => 1 - r.app[l].mid / r.solid[l].all)); return [Math.min(...v), Math.max(...v)]; };
  assert.deepEqual({ models: lugs.length, torsionLow: lugLow(['MT']).map(pct), otherLow: pct(lugLow(PULL_AND_BENDING)[1]) }, { ...F.lug, torsionLow: [...F.lug.torsionLow] }, 'N1 lug');
  assert.ok(lugs.every((r) => r.solid.MT.at > 0.4 && r.solid.MT.at < 1), 'under torsion the highest is off the middle');
  const said = (key, words) => { for (const w of words) assert.ok(NOT_READ[key].text.includes(w), `N1 the ${key} warning holds "${w}"`); };
  said('branch', ['run\'s side of the weld only', '1.5 to 3.4 times', '1.8 to 6.7 times', 'up to 53 % low']);
  said('trunnion', ['pipe\'s side of the weld only', 'up to 2.0 times', '2.7 to 5.4 times', '19 to 49 % low']);
  said('nozzle', ['shell\'s side only', 'up to 3.8 times', '1.8 to 5.1 times', '9 to 64 % low', 'up to 46 % low']);
  said('lug', ['middles', '59 to 77 % low', 'up to 23 % low', 'not compared']);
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
  const held = mount(() => NOT_READ.branch);
  const order = ['fatigue-not-read', 'fatigue-inputs', 'fatigue-body'].map((slot) => held.page.indexOf(`data-slot="${slot}"`));
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], 'N3 the warning is above the inputs and the results');
  assert.match(held.slots['fatigue-not-read'].innerHTML, /role="note" data-role="t-fatigue-not-read"><strong>No fatigue pass from this screen/u);
  assert.match(held.slots['fatigue-body'].innerHTML, /data-status="NOT_ALL_READ"/u, 'N3 the warning withholds the verdict');
  const warned = mount(() => NOT_READ.shoe);
  assert.match(warned.slots['fatigue-not-read'].innerHTML, /not been compared with a solid model/u);
  assert.match(warned.slots['fatigue-body'].innerHTML, /data-status="NO_CYCLES"/u, 'N3 the shoe only warns');
  assert.equal(mount(() => null).slots['fatigue-not-read'].innerHTML, '');
}
ok('N3. the page: the warning above the results, and nothing under it that reads as a pass');

// N4.
{
  const wired = (file, key) => assert.match(read(file), new RegExp(`notRead: \\(\\) => NOT_READ\\.${key},`, 'u'), `N4 ${file}`);
  wired('src/app/branch/branch-panel.js', 'branch'); wired('src/app/trunnion/trunnion-panel.js', 'trunnion'); wired('src/app/shoe/shoe-fe-panel.js', 'shoe');
  assert.match(read('src/app/wrc/wrc-fatigue.js'), /notRead: \(\) => wrcNotRead\(getRuns\(\)\)/u);
  assert.equal(wrcNotRead({ run: { result: { geometry: { halfWidth: 50, halfLength: 100 } } } }), NOT_READ.lug);
  assert.equal(wrcNotRead({ run: { result: { geometry: { attachmentRadius: 80 } } } }), NOT_READ.nozzle);
  assert.match(read('src/app/lafea/lug-shell.js'), /const geometry = \{[^}]*halfWidth/u, 'a lug\'s result has the half width it is known by');
  assert.doesNotMatch(read('src/app/lafea/nozzle-shell.js'), /const geometry = \{[^}]*halfWidth/u);
  for (const key of ['branch', 'trunnion', 'nozzle', 'lug']) assert.equal(NOT_READ[key].withhold, true, `N4 ${key} withholds`);
}
ok('N4. every tab has its own warning');

// N5.
assert.match(JOINT_AGAINST_SOLIDS, /^Neither hot spot is the highest stress at the weld: both are on the run's side only\. The branch's own side is not read/u);
assert.doesNotMatch(JOINT_AGAINST_SOLIDS, /^Use|Use the rigid/u);
for (const words of ['1.5 to 3.4 times what the rigid weld reads', '1.8 to 6.7 times with one', '20 to 40 % low', '7 % low to 21 % high']) assert.ok(JOINT_AGAINST_SOLIDS.includes(words), `N5 "${words}"`);
assert.doesNotMatch(branchFatigueNote().text, /were not compared|the range shown/u);
ok('N5. the Branch tab points to neither joint\'s hot spot as the highest');

console.log(`wrc-fatigue-not-read-check: ${checks} pass`);
