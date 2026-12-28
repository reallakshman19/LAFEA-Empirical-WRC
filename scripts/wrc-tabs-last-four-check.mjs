/**
 * Empirical tabs 2 to 7, the last four usability fixes (docs/TABS-2-TO-7-REVIEW.md, section 4).
 *
 *  F1. Undo and Redo on tabs 3 to 7 (src/app/ui-kit/undo.js): the buttons and the keys walk whole cases back and forth, what a choice
 *      filled in included; typing in one box is one step; a list or a tick is a step each time; a box that is no part of the case is
 *      left to the browser; every one of the five tabs has it, and records each way its case can change.
 *  F2. A standard shoe keeps the load cases somebody typed, and says so in its source; the example's and a table's own are replaced as
 *      before; every standard size is then checked with the kept loads, as filling it by hand does.
 *  F3. The FE run buttons on the trunnion, skirt and external pressure tabs wait for blank and impossible inputs, by name; they wait
 *      for nothing that the FE can run, a blank load on the trunnion among them.
 *  F4. The tables and the header at 1440 px are measured in the browser tests (shoe-calculator, bare-pipe, branch-calculator).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BARE_PIPE_FIELDS, normalizeBarePipeCase, withBarePipeInput } from '../src/app/barepipe/barepipe-case.js';
import { BRANCH_FIELDS, normalizeBranchCase, withBranchInput } from '../src/app/branch/branch-case.js';
import { EXT_PRESSURE_FIELDS } from '../src/app/extpressure/extpressure-fields.js';
import { normalizeExtPressureCase, runExtPressureCase, withExtPressureInput } from '../src/app/extpressure/extpressure-case.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, runShoeCase, sourceChanges } from '../src/app/shoe/shoe-case.js';
import { standardShoe } from '../src/app/shoe/shoe-lookup.js';
import { caseForSize } from '../src/app/shoe/shoe-sizes.js';
import { applyAllowables, applyStandardShoe, allowablesFrom, ownLoadCases, standardSizes } from '../src/app/shoe/shoe-standard.js';
import { SKIRT_FIELDS, normalizeSkirtCase, runSkirtCase, withSkirtInput } from '../src/app/skirt/skirt-case.js';
import { skirtFeWaitsFor } from '../src/app/skirt/skirt-needs.js';
import { TRUNNION_FIELDS, normalizeTrunnionCase, withTrunnionInput } from '../src/app/trunnion/trunnion-case.js';
import { feWaitsFor } from '../src/app/trunnion/trunnion-compare.js';
import { trunnionJointProblems } from '../src/app/trunnion/trunnion-joint.js';
import { asField, getPath, setPath } from '../src/app/ui-kit/fields.js';
import { runNeedsHtml, showRunNeeds } from '../src/app/ui-kit/field-view.js';
import { UNDO_ACTIONS, mountUndo, typedIn } from '../src/app/ui-kit/undo.js';

const ok = (name) => console.log(`  ok   ${name}`);
const clone = (v) => structuredClone(v);

/** A page with only what undo.js asks of one: two buttons, listeners, and boxes that are of the case or not. */
function fakePage() {
  const on = { host: {}, doc: {} };
  const listen = (to) => (type, f) => { (to[type] ??= []).push(f); };
  const buttons = { undo: { disabled: null }, redo: { disabled: null } };
  const body = { matches: () => false };
  const doc = { body, documentElement: {}, addEventListener: listen(on.doc) };
  const host = { ownerDocument: doc, isConnected: true, getClientRects: () => [1], contains: (el) => el !== body, addEventListener: listen(on.host), querySelector: (sel) => buttons[/data-act="(\w+)"/u.exec(sel)[1]] };
  const send = (to, type, event) => { for (const f of on[to][type] ?? []) f(event); };
  return {
    host, buttons, gone: () => { host.querySelector = () => null; },
    press: (act) => send('host', 'click', { target: { closest: () => ({ dataset: { act } }) } }),
    leave: () => send('host', 'focusout', {}),
    /** One key press, from the box up to the document, as a browser sends it. Returns whether the page took it. */
    key(target, key, more = {}) {
      const event = { target, key, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, ...more, preventDefault() { this.defaultPrevented = true; } };
      send('host', 'keydown', event); send('doc', 'keydown', event);
      return event.defaultPrevented;
    },
    ofCase: { matches: (sel) => /data-tk|^input/u.test(sel) }, notOfCase: { matches: (sel) => /^input/u.test(sel) }, aList: { matches: (sel) => sel === '[data-tk]' }, body,
  };
}

{
  assert.deepEqual(UNDO_ACTIONS.map((a) => [a.act, a.label, a.disabled]), [['undo', 'Undo', true], ['redo', 'Redo', true]]);
  assert.deepEqual([{ tagName: 'INPUT', type: 'number' }, { tagName: 'INPUT', type: 'text' }, { tagName: 'SELECT', type: 'select-one' }, { tagName: 'INPUT', type: 'checkbox' }].map(typedIn), [true, true, false, false]);
  const page = fakePage();
  let state = { wall: 9, S: 1 };
  let shown = 0;
  const undo = mountUndo(page.host, { attr: 'data-tk', start: state, show: (c) => { state = c; shown += 1; } });
  const put = (next, key) => { state = next; undo.record(state, key); };
  const off = () => [page.buttons.undo.disabled, page.buttons.redo.disabled];
  assert.deepEqual(off(), [true, true], 'F1 nothing to undo at first');
  put({ wall: 1, S: 1 }, 'wall'); put({ wall: 12, S: 1 }, 'wall'); page.leave();
  put({ wall: 12, S: 5 }, null); put({ wall: 12, S: 6 }, null);
  assert.deepEqual(off(), [false, true]);
  page.press('undo'); assert.deepEqual(state, { wall: 12, S: 5 }, 'F1 each choice in a list is a step');
  page.press('undo'); assert.deepEqual(state, { wall: 12, S: 1 });
  page.press('undo'); assert.deepEqual(state, { wall: 9, S: 1 }, 'F1 the typing in one box is one step');
  assert.deepEqual(off(), [true, false]); page.press('undo'); assert.equal(shown, 3, 'F1 nothing further back');
  page.press('redo'); assert.deepEqual(state, { wall: 12, S: 1 });
  put({ wall: 13, S: 1 }, 'wall'); page.leave(); put({ wall: 14, S: 1 }, 'wall');
  assert.deepEqual(off(), [false, true], 'F1 a new edit drops what could be redone');
  page.press('undo'); assert.equal(state.wall, 13, 'F1 the same box again, after leaving it, is a new step');
  // The keys: in a box of the case, in a list, on the page itself; not in another box, not with Alt.
  for (const at of [page.ofCase, page.aList, page.body]) {
    assert.equal(page.key(at, 'z'), true); assert.equal(state.wall, 12, 'F1 Ctrl+Z takes one step back, once');
    assert.equal(page.key(at, 'y'), true); assert.equal(state.wall, 13);
    page.key(at, 'z', { ctrlKey: false, metaKey: true }); assert.equal(state.wall, 12); page.key(at, 'Z', { shiftKey: true }); assert.equal(state.wall, 13);
  }
  assert.equal(page.key(page.notOfCase, 'z'), false, 'F1 a box that is no part of the case keeps its own undo'); assert.equal(page.key(page.ofCase, 'z', { altKey: true }), false);
  assert.equal(page.key(page.ofCase, 'a'), false); assert.equal(page.key(page.ofCase, 'z', { ctrlKey: false }), false); assert.equal(state.wall, 13);
  page.gone(); assert.doesNotThrow(() => page.press('undo')); assert.equal(state.wall, 13, 'F1 a tab taken off the page is left alone');
  // A case sent back from the modeller: one Undo puts the tab back as it was.
  const back = fakePage(); let now = { a: 2 };
  mountUndo(back.host, { attr: 'data-tk', start: now, before: { a: 1 }, show: (c) => { now = c; } });
  back.press('undo'); assert.deepEqual(now, { a: 1 }); back.press('redo'); assert.deepEqual(now, { a: 2 });
  ok('F1 the buttons and the keys take whole cases back and forth');
}

const paths = (fields) => (Array.isArray(fields) ? fields : Object.values(fields).flat()).map(asField);
const TABS = [
  ['trunnion', TRUNNION_FIELDS, normalizeTrunnionCase, withTrunnionInput], ['barepipe', BARE_PIPE_FIELDS, normalizeBarePipeCase, withBarePipeInput], ['branch', BRANCH_FIELDS, normalizeBranchCase, withBranchInput],
  ['skirt', SKIRT_FIELDS, normalizeSkirtCase, withSkirtInput], ['extpressure', EXT_PRESSURE_FIELDS, normalizeExtPressureCase, withExtPressureInput],
];
let seed = 20261227;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const any = (list) => list[Math.floor(random() * list.length)];
{
  let steps = 0; let filled = 0;
  for (const [tab, fields, normalize, withInput] of TABS) {
    const page = fakePage(); let state = normalize({}); const seen = [clone(state)];
    const undo = mountUndo(page.host, { attr: 'data-tk', start: state, show: (c) => { state = c; } });
    for (let i = 0; i < 60; i += 1) {
      const f = any(paths(fields)); const was = clone(state);
      const options = f.options.flatMap((o) => o.options ?? [o]).map((o) => o.value);
      const value = f.kind === 'select' ? (options.length ? any(options) : '') : any(['', 0, 7.5, 12, 150, 323.85]);
      state = withInput(state, f.path, value); undo.record(state, null);
      if (JSON.stringify(state) === JSON.stringify(was)) continue;
      const alone = clone(was); setPath(alone, f.path, value); if (JSON.stringify(alone) !== JSON.stringify(state)) filled += 1;
      seen.push(clone(state)); steps += 1;
    }
    for (const c of seen.slice(0, -1).reverse()) { page.press('undo'); assert.deepEqual(state, c, `F1 ${tab}: back to the case as it was`); }
    assert.equal(page.buttons.undo.disabled, true);
    for (const c of seen.slice(1)) { page.press('redo'); assert.deepEqual(state, c, `F1 ${tab}: and forth`); }
    // The screen: the two buttons, and no way to change the case that is not a step.
    const panel = fs.readFileSync(`src/app/${tab}/${tab}-panel.js`, 'utf8');
    assert.match(panel, /actions: \[\.\.\.UNDO_ACTIONS, /u, `F1 ${tab}: the buttons`); assert.match(panel, /undo = mountUndo\(host, \{ attr: CONTROLS\.attr, start: state, (?:before: [^}]+, )?show \}\);/u);
    assert.equal(panel.match(/\bstate = /gu).length, 2, `F1 ${tab}: the case is set where it is loaded and in show(), nowhere else`); assert.equal(panel.match(/\bshow\(/gu).length, 2, `F1 ${tab}: and show() is called by commit() alone`);
    assert.match(panel, /act === 'reset'\) commit\(/u); assert.match(panel, /setCase\(c\) \{ commit\(/u); assert.match(panel, /typedIn\(el\) \? el\.dataset\.\w+ : null\);/u);
  }
  assert.ok(steps > 200 && filled > 20, `F1 ${steps} edits, ${filled} of them filling other inputs`);
  ok(`F1 ${steps} edits over the five tabs taken back and put again, ${filled} of which filled other inputs too`);
}

{
  const choice = { table: 'weld', cls: 'CS', nps: 10, pad: true, pressure: 19.6, tempC: 200 };
  const std = standardShoe(choice); const start = normalizeShoeCase(DEFAULT_SHOE_CASE); const keep = { keepLoads: true };
  const table = applyStandardShoe(start, std);
  assert.equal(ownLoadCases(start), false); assert.deepEqual(applyStandardShoe(start, std, keep), table, 'F2 the example\'s loads are nobody\'s: replaced as before'); assert.equal(table.cases.length, 5);
  const other = standardShoe({ ...choice, nps: 12 });
  assert.equal(ownLoadCases(table), false); assert.deepEqual(applyStandardShoe(table, other, keep), applyStandardShoe(table, other), 'F2 so are a table\'s own');
  for (const change of [(c) => { c.cases[1].WL = 7; }, (c) => { c.cases.pop(); }, (c) => { c.cases[0].name = 'Mine'; }, (c) => { c.cases[2].kind = 'BLAST'; }, (c) => { c.cases[0].pressure = 3; }]) {
    for (const from of [start, table]) {
      const mine = clone(from); change(mine); const filled = applyStandardShoe(mine, std, keep);
      assert.equal(ownLoadCases(mine), true); assert.deepEqual(filled.cases, normalizeShoeCase(mine).cases, 'F2 the typed loads stay');
      assert.deepEqual({ ...filled, cases: 0, source: 0 }, { ...table, cases: 0, source: 0 }, 'F2 everything else is the database\'s');
      assert.deepEqual(sourceChanges(filled), [], 'F2 and no kept load reads as a change'); assert.match(filled.source.sources.cases, /^Your own/u); assert.ok(!Object.keys(filled.source.values).some((k) => k.startsWith('cases')));
      assert.deepEqual(applyStandardShoe(filled, other, keep).cases, filled.cases, 'F2 nor does the next shoe take them'); assert.deepEqual(applyStandardShoe(mine, std).cases, table.cases, 'F2 unless the box is unticked');
    }
  }
  const byGrade = applyAllowables(start, allowablesFrom({ grade: 'A106 Gr.B', tempC: 200, shoeGrade: 'A283 Gr.C' }), 'Allowables');
  assert.equal(ownLoadCases(byGrade), false, 'F2 allowables alone leave the example\'s loads'); assert.equal(ownLoadCases({ ...byGrade, cases: byGrade.cases.slice(1) }), true);
  // Every standard size: a row checks what filling that size by hand checks, with either loads.
  const mine = clone(start); mine.cases = [{ name: 'Mine', kind: 'SUSTAINED', W: 11, WL: 3, WC: 2, pressure: '' }];
  const sizes = standardSizes(choice, { ownLoads: true }).sizes; const plain = standardSizes(choice).sizes;
  assert.equal(sizes.length, plain.length); assert.ok(sizes.every((s) => !('W' in s) && !('WL' in s) && !('WC' in s))); assert.ok(plain.every((s) => Number.isFinite(s.W)));
  const kept = { ...applyStandardShoe(mine, std, keep), sizes };
  for (const [i, nps] of [[0, sizes[0].label], [sizes.length - 1, sizes.at(-1).label]]) {
    const hand = applyStandardShoe(mine, standardShoe({ ...choice, nps: Number(nps.slice(4)) }), keep);
    assert.deepEqual(runShoeCase(caseForSize(kept, sizes[i])).worst, runShoeCase(hand).worst, `F2 ${nps}: the row and the shoe filled by hand`);
  }
  // A standard size opened from the sizes table brings the table's loads: still nobody's.
  const opened = caseForSize({ ...table, sizes: plain }, plain.at(-1)); assert.notDeepEqual(opened.cases, table.cases); assert.equal(ownLoadCases(opened), false);
  assert.equal(ownLoadCases({ ...opened, sizes: [] }), true, 'F2 without the sizes nothing says where they came from');
  const bare = (nps) => standardShoe({ ...choice, table: 'localStress', nps }).notes.some((n) => /taken as 0/u.test(n)); const noLoads = [0.5, 0.75, 1, 2, 24, 26, 28, 30, 32, 34, 36].find(bare);
  if (noLoads) { const s = standardShoe({ ...choice, table: 'localStress', nps: noLoads }); assert.ok(applyStandardShoe(mine, s).source.notes.some((n) => /taken as 0/u.test(n))); assert.ok(!applyStandardShoe(mine, s, keep).source.notes.some((n) => /taken as 0/u.test(n)), 'F2 a table without loads is no news when they are not used'); }
  ok('F2 a standard shoe keeps the load cases that were typed, and only those');
}

{
  const at = (normalize, values, base = {}) => { const c = normalize(base); for (const [path, v] of Object.entries(values)) setPath(c, path, v); return c; };
  const T = (values) => feWaitsFor(at(normalizeTrunnionCase, values)).join(' ');
  assert.equal(T({}), ''); assert.equal(T({ 'loads.FA': '', 'loads.MT': '', 'design.Sh': '' }), '', 'F3 a blank load or allowable stops nothing: the FE needs neither');
  for (const f of paths([...TRUNNION_FIELDS.pipe, ...TRUNNION_FIELDS.trunnion, ...TRUNNION_FIELDS.pad]).filter((x) => x.required)) assert.equal(T({ [f.path]: '' }), `Input required: ${f.label}.`, `F3 trunnion ${f.path}`);
  assert.equal(T({ 'pad.on': false, 'pad.width': '' }), '', 'F3 the pad only with a pad');
  assert.match(T({ 'pipe.wall': 150 }), /the wall less than half the diameter/u); assert.match(T({ 'trunnion.arm': 0 }), /more than 0/u); assert.match(T({ 'trunnion.outsideDiameter': 400 }), /too large for this model/u);
  assert.match(T({ 'pad.width': 0 }), /pad width and thickness must be more than 0/u, 'F3 not taken for no pad'); assert.match(T({ 'trunnion.wall': -5 }), /trunnion wall must be 0/u, 'F3 not taken for a solid one'); assert.match(T({ 'pad.width': 3000 }), /pad reaches too far round the pipe/u);
  const J = (values) => trunnionJointProblems(at(normalizeTrunnionCase, { 'weld.leg': 6, ...values })).join(' ');
  assert.equal(J({}), ''); assert.equal(J({ 'weld.leg': '' }), 'Input required: Fillet weld leg.'); assert.match(J({ 'pad.width': 0 }), /pad width/u, 'F3 the comparison waits for the same');

  const S = (values) => { const c = at(normalizeSkirtCase, values); return skirtFeWaitsFor(c, runSkirtCase(c)).join(' '); };
  assert.equal(S({}), ''); for (const f of paths(SKIRT_FIELDS).filter((x) => x.required && x.kind !== 'select')) assert.equal(S({ [f.path]: '' }), `Input required: ${f.label}.`, `F3 skirt ${f.path}`);
  assert.equal(S({ 'design.S': '' }), ''); assert.match(S({ 'vessel.shellWall': 1500 }), /not less than the vessel's inside radius/u); assert.match(S({ 'design.topC': 20 }), /hotter than ambient/u);
  assert.match(S({ 'material.alpha': -0.00001 }), /expansion coefficient must be above zero/u, 'F3 what only the hand check refuses');

  const X = (values) => { const r = runExtPressureCase(at(normalizeExtPressureCase, values)); assert.equal(r.ok, !r.problems.length); return r.problems.join(' '); };
  assert.equal(X({}), ''); for (const f of paths(EXT_PRESSURE_FIELDS).filter((x) => x.required && x.kind !== 'select')) assert.equal(X({ [f.path]: '' }), `Input required: ${f.label}.`, `F3 external pressure ${f.path}`);
  assert.match(X({ 'pipe.wall': 350 }), /the wall less than half the diameter/u);

  // The button itself: off while it waits or runs, the reason under it, and nothing when there is none.
  const button = { disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } }; const line = { id: 'needs', hidden: true, textContent: '' };
  showRunNeeds(button, line, { running: false, problems: ['Input required: Wall.'] }); assert.deepEqual([button.disabled, line.hidden, line.textContent, button.attrs['aria-describedby']], [true, false, 'The run waits for its inputs. Input required: Wall.', 'needs']);
  showRunNeeds(button, line, { running: false, problems: [] }); assert.deepEqual([button.disabled, line.hidden, line.textContent, button.attrs], [false, true, '', {}]);
  showRunNeeds(button, line, { running: true, problems: [] }); assert.deepEqual([button.disabled, line.hidden], [true, true]); assert.match(runNeedsHtml('needs'), /id="needs"[^>]* hidden>/u);
  for (const [tab, needs] of [['trunnion', 'feWaitsFor(state)'], ['skirt', 'skirtFeWaitsFor(state, result)'], ['extpressure', 'result.ok ? [] : result.problems']]) {
    const panel = fs.readFileSync(`src/app/${tab}/${tab}-panel.js`, 'utf8');
    assert.ok(panel.includes(`showRunNeeds($('[data-act="feRun"]'), $('[data-role="${tab}-fe-needs"]'), { running, problems: ${needs} });`), `F3 ${tab}: the button waits`); assert.ok(panel.includes(`\${runNeedsHtml('${tab}-fe-needs')}`));
  }
  assert.match(fs.readFileSync('src/app/trunnion/trunnion-joint-panel.js', 'utf8'), /^ {2}waits: true,$/mu); assert.doesNotMatch(fs.readFileSync('src/app/branch/branch-joint-panel.js', 'utf8'), /waits: true/u);
  assert.equal(getPath(normalizeTrunnionCase({}), 'weld.leg'), '', 'F3 the example has no weld leg: its comparison waits from the start');
  ok('F3 the run buttons wait for blank and impossible inputs, by name, and for nothing else');
}
console.log('wrc-tabs-last-four: 4 checks passed');
