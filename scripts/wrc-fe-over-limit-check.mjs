/**
 * The tabs say what their FE says about the case on the screen (docs/TABS-2-TO-7-REVIEW.md; ADV/FEA-82).
 *  W1. The warning beside a verdict: only when the hand check passes and an FE number is over its limit; it gives the number,
 *      its limit and ratio, and whether the number has settled; the words come out escaped.
 *  W2. The review's trunnion case 3A (NPS 10 Sch 40, NPS 6 trunnion, no pad, thermal): Kellogg passes at 0.89, the FE is over
 *      3·S on its first mesh, so there is a warning. Sustained, Kellogg fails, so there is none; nor with a pad that holds.
 *  W3. "Read at" names the point that is highest for the loads as entered when two are alike with signs dropped: Du, not Cu;
 *      reversed loads name Cu. The values are the same as before.
 *  W4. In every tab with an FE the note "the inputs have changed" is worked out where the FE's results are drawn, so a new
 *      run clears it; and each of the five that can be over a limit shows the warning, for the case on the screen only.
 *  W5. The sketches: the shoe's gives the loads of the load case picked; the trunnion's turns an arrow round for a minus.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoriesOver, feOverLimitHtml } from '../src/app/convergence/fe-over-limit.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase } from '../src/app/shoe/shoe-case.js';
import { shoeSketchSvg } from '../src/app/shoe/shoe-sketch.js';
import { trunnionCategories } from '../src/app/stress-categories/trunnion-categories.js';
import { DEFAULT_TRUNNION_CASE, normalizeTrunnionCase, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { combineFe, feTrunnionInput, trunnionFeComparison } from '../src/app/trunnion/trunnion-compare.js';
import { solveTrunnionFe } from '../src/app/trunnion/trunnion-fe.js';
import { trunnionSketchSvg } from '../src/app/trunnion/trunnion-sketch.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const words = (html) => html.replace(/<[^>]+>/gu, '');

{
  const finding = { what: 'PL + Pb + Q', value: 449.23, limit: 413.64, ratio: 1.086 };
  const say = (extra = {}, f = {}) => feOverLimitHtml({ role: 'x', check: 'the hand check', passes: true, findings: [{ ...finding, ...f }], ...extra });
  assert.equal(words(say()), 'The hand check passes, but the FE is over its limit. PL + Pb + Q: 449.2 MPa against 413.6 MPa (1.09); whether this number has settled was not judged. The result of the hand check is not changed. Settle the difference before relying on the pass.');
  assert.match(say(), /data-role="x-fe-over"/u);
  assert.match(say({}, { judged: { verdict: 'NOT_CONVERGED' } }), /this number has not settled: it still changes as the mesh gets finer/u);
  assert.match(say({}, { judged: { verdict: 'PASS' } }), /this number has settled/u); assert.match(say({ judging: true }), /still being worked out/u);
  assert.equal(say({ passes: false }), '', 'W1 the hand check fails already'); assert.equal(say({ findings: [] }), '', 'W1 nothing over');
  assert.match(say({}, { under: true, value: 0.09, limit: 0.101, ratio: 0.891, digits: 3 }), /0\.090 MPa against the least allowed, 0\.101 MPa \(0\.89\)/u);
  assert.ok(!say({}, { what: '<b>' }).includes('<b>'), 'W1 escaped');
  const items = [{ id: 'PM', words: 'Pm', value: 200, limit: 100, ratio: 2, pass: false }, { id: 'PL', words: 'PL', value: 1, limit: 2, ratio: 0.5, pass: true, sectionId: 's' }, { id: 'PLPB', words: 'PL + Pb', value: 3, limit: 2, ratio: 1.5, pass: false, sectionId: 's' }];
  const over = categoriesOver({ status: 'CALCULATED', items }, () => ({ verdict: 'NOT_CONVERGED' }), 'Case "A", ');
  assert.deepEqual(over.map((f) => [f.what, f.judged.verdict]), [['Case "A", Pm', 'PASS'], ['Case "A", PL + Pb', 'NOT_CONVERGED']], 'W1 those over only; a stress by formula needs no mesh');
  assert.deepEqual(categoriesOver({ status: 'INPUT_REQUIRED', items }), []); assert.deepEqual(categoriesOver({ problem: 'not read' }), []);
  ok('W1 the warning: when, what and how sure');
}
const D = DEFAULT_TRUNNION_CASE;
const case3A = ({ thermal = true, FC = 5000, FA = -15000 } = {}) => normalizeTrunnionCase({
  ...D, pipe: { ...D.pipe, outsideDiameter: 273, wall: 9.27, corrosionAllowance: 3 }, trunnion: { outsideDiameter: 168.3, wall: 7.11, arm: 300 }, pad: { ...D.pad, on: false },
  design: { pressure: 2, temperature: 150, Sh: 137.88, factor: 1.5, cap: true, thermal }, loads: { FA, FL: 0, FC, ML: 0, MC: 0, MT: 0 },
});
const mesh1 = solveTrunnionFe(feTrunnionInput(case3A()), { level: 0 });
const warning = (c) => { const { kellogg } = runTrunnionCase(c); return feOverLimitHtml({ role: 'trunnion', check: 'the hand check', passes: kellogg.ok && kellogg.pass, findings: categoriesOver(trunnionCategories(c, mesh1)) }); };
{
  const k = runTrunnionCase(case3A()).kellogg; assert.equal(k.pass, true); assert.equal(k.worst.ratio.toFixed(2), '0.89', 'W2 the review\'s hand ratio');
  assert.match(words(warning(case3A())), /^The hand check passes, but the FE is over its limit\. PL \+ Pb \+ Q: 441\.3 MPa against 413\.6 MPa \(1\.07\)/u);
  const sustained = runTrunnionCase(case3A({ thermal: false })).kellogg; assert.equal(sustained.worst.ratio.toFixed(2), '1.08'); assert.equal(warning(case3A({ thermal: false })), '', 'W2 it fails by hand, so no warning');
  assert.equal(warning(case3A({ FC: 500, FA: -1500 })), '', 'W2 a tenth of the load: both hold');
  ok('W2 the review\'s case 3A, thermal, is warned about');
}
{
  const at = (c) => combineFe(mesh1, c).places.WELD; const now = at(case3A());
  assert.deepEqual([now.around.location, now.along.location, now.around.alike], ['Du', 'Du', ['Cu']], 'W3 Du governs'); assert.equal(combineFe(mesh1, case3A()).governing.location, 'Du', 'W3 as the table with signs says');
  assert.equal(at(case3A({ FC: -5000 })).around.location, 'Cu', 'W3 the other way round');
  const highest = Math.max(...combineFe(mesh1, case3A()).rows.map((r) => r.kellogg.around)); assert.equal(now.around.value, highest, 'W3 the value is still the highest');
  const row = trunnionFeComparison(case3A(), runTrunnionCase(case3A()).kellogg, [mesh1]).rows[1]; assert.deepEqual([row.location, row.alike, row.fe], ['Du', ['Cu'], highest]);
  assert.match(read('src/app/trunnion/trunnion-panel.js'), /r\.location \?\? '—'\)\}\$\{r\.alike\.length \?/u, 'W3 the tab says which other point is alike');
  ok('W3 the point named is the one the loads govern at');
}
{
  for (const tab of ['trunnion', 'branch', 'barepipe', 'skirt', 'extpressure']) {
    const panel = read(`src/app/${tab}/${tab}-panel.js`); const note = `$('[data-role="${tab}-fe-stale"]').hidden = !(run?.results.length && run.key !== runKey());`;
    assert.equal(panel.split(note).length, 2, `W4 ${tab}: once`);
    const drawn = panel.slice(panel.indexOf('  function renderFe() {'), panel.indexOf('  function stop(')); assert.ok(drawn.includes(note), `W4 ${tab}: where the FE is drawn`);
    assert.ok(drawn.indexOf(note) < drawn.indexOf('return;'), `W4 ${tab}: before it can return`);
    if (tab === 'branch') continue; // its FE has no pressure and its hand check nothing else, so neither has a limit the other shares
    assert.ok(drawn.includes('if (run.key === runKey()'), `W4 ${tab}: for the case on the screen`); assert.ok(drawn.includes('showOver(feOverLimitHtml({') && drawn.includes("} else showOver('');"), `W4 ${tab}: shown and taken away`);
  }
  const fe = read('src/app/shoe/shoe-fe-panel.js'); assert.match(fe, /run\.key !== runKey\(getState\(\)\)\) \{ onOver\(\(\) => ''\); return; \}/u, 'W4 the shoe: for the case on the screen');
  assert.match(read('src/app/shoe/shoe-panel.js'), /feOver\(result\.cases\.map\(\(c\) => c\.pass\)\)/u, 'W4 the shoe: by load case');
  ok('W4 the old-run note goes with a new run, and the warning is for the case on the screen');
}
{
  const shoe = normalizeShoeCase(DEFAULT_SHOE_CASE); const loads = (i) => shoeSketchSvg(shoe, i).match(/data-role="sketch-loads"[^>]*>([^<]*)</u)[1];
  assert.deepEqual([loads(), loads(1)], ['Sustained (Sustained): W 20 kN, WL 0 kN, WC 0 kN', 'Thermal (Thermal (expansion)): W 20 kN, WL 6 kN, WC 4 kN']); assert.equal(loads(9), loads(0), 'W5 a load case that is gone');
  assert.match(read('src/app/shoe/shoe-panel.js'), /act === 'pickCase'\) \{ selected = Number\(el\.dataset\.index\); \$\('\[data-slot="sketch"\]'\)\.innerHTML = shoeSketchSvg\(state, selected\)/u, 'W5 picking a case redraws it');
  const line = (c, role) => trunnionSketchSvg(c).match(new RegExp(`data-role="sketch-${role}"><line x1="([\\d.]+)" y1="([\\d.]+)" x2="([\\d.]+)" y2="([\\d.]+)"`, 'u')).slice(1).map(Number);
  const [, up1, , up2] = line(case3A({ FA: 15000 }), 'FA'); const [, down1, , down2] = line(case3A(), 'FA'); assert.ok(up2 < up1 && down2 > down1, 'W5 FA turned round');
  assert.match(trunnionSketchSvg(case3A()), /FA -15000 N \(towards the pipe\)/u); assert.match(trunnionSketchSvg(case3A({ FA: 15000 })), /FA 15000 N \(away from the pipe\)/u);
  const flip = (FL) => { const [a, , b] = line({ ...case3A(), loads: { FA: 0, FL, FC: 0 } }, 'FL'); return Math.sign(b - a); }; assert.deepEqual([flip(1), flip(-1), flip('')], [1, -1, 1]);
  const FC = (v) => trunnionSketchSvg(case3A({ FC: v })).match(/data-role="sketch-FC">(.*?)<text/u)[1]; assert.ok(FC(5).includes('r="2.2"') && !FC(5).includes('<path')); assert.ok(FC(-5).includes('<path') && !FC(-5).includes('r="2.2"'), 'W5 FC into the page');
  ok('W5 the sketches show the case picked and the loads\' own directions');
}
console.log(`wrc-fe-over-limit-check: ${checks} checks passed`);
