/**
 * The shared page kit (src/app/ui-kit, docs/UI-KIT.md) and its first tab, the branch connection. Criteria:
 *  U1. a database value without a standard, an edition or a table is refused; with them the source line names all three;
 *  U2. each input's state: database, override (with what the database gives), example, typed, blank required
 *      (INPUT_REQUIRED), blank optional; an input is required unless it says otherwise; a typed 0 is not blank;
 *  U3. a dropdown opens on "Choose…" with an empty value, and text in it is escaped;
 *  U4. a utilisation bar passes at 1 and fails just above it, never reads 100.0 % for a ratio that is not 1, needs its
 *      allowable's source, and calculates nothing without a positive allowable;
 *  U5. a record step without an equation, numbers or a source is refused; the same case and date give the same page;
 *  U6. the branch tab: every blank input (the pad's only with a pad) is named and stops the check, none is assumed;
 *      a quality or weld factor of 0 is refused, not read as 1; the workbook's example keeps its numbers;
 *  U7. the branch's sketch and record: the case's own values, every step with its source, a blank shown as required.
 */
import assert from 'node:assert/strict';
import { FIELD_STATES, INPUT_REQUIRED, asField, citation, fieldState, fieldStates, missingInputs } from '../src/app/ui-kit/fields.js';
import { fieldHtml, inputStatus } from '../src/app/ui-kit/field-view.js';
import { utilisation, utilisationHtml } from '../src/app/ui-kit/utilisation.js';
import { buildRecordHtml } from '../src/app/ui-kit/record.js';
import { DEFAULT_BRANCH_CASE, activeBranchFields, normalizeBranchCase, runBranchCase } from '../src/app/branch/branch-case.js';
import { branchFeProblems } from '../src/app/branch/branch-fe-spec.js';
import { branchSketchSvg } from '../src/app/branch/branch-sketch.js';
import { buildBranchRecordHtml } from '../src/app/branch/branch-record.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const S = FIELD_STATES;
// Made-up names and numbers: this check loads no engineering value.
const source = { standard: 'TEST STANDARD', edition: '1900', table: 'Table 0' };
const wall = ['pipe.wall', 'Pipe wall', 'mm', 'Help <b>', { group: 'Pipe' }];

for (const key of Object.keys(source)) {
  assert.throws(() => citation({ ...source, [key]: '' }), new RegExp(key, 'u'));
  assert.throws(() => fieldState(wall, { value: 7, database: { value: 7, source: { ...source, [key]: undefined } } }), TypeError);
}
assert.throws(() => citation(undefined), TypeError);
assert.equal(citation({ ...source, note: 'p. 3' }), 'TEST STANDARD, 1900, Table 0 (p. 3)');
ok('U1. no database value without its standard, edition and table');

{
  const database = { value: 7, source };
  const at = (options, field = wall) => fieldState(field, options);
  assert.deepEqual(at({ value: 7, database }), { state: S.DATABASE, text: 'Source: TEST STANDARD, 1900, Table 0' });
  assert.deepEqual(at({ value: 8, database }), { state: S.OVERRIDE, text: 'Override: TEST STANDARD, 1900, Table 0 gives 7 mm' });
  assert.equal(at({ value: 8, database, example: 8 }).state, S.OVERRIDE, 'an example that differs from the database is an override');
  assert.deepEqual(at({ value: 3, example: 3, exampleName: 'sheet' }), { state: S.EXAMPLE, text: 'Source: Example (sheet)' });
  assert.equal(at({ value: 4, example: 3 }).state, S.TYPED);
  assert.equal(at({ value: 0, example: 3 }).state, S.TYPED, 'a typed 0 is a value');
  for (const value of ['', ' ', null, undefined, NaN]) assert.deepEqual(at({ value, database }), { state: S.REQUIRED, text: INPUT_REQUIRED });
  const optional = [...wall.slice(0, 4), { required: false }];
  assert.equal(at({ value: '' }, optional).state, S.EMPTY);
  assert.equal(asField({ path: 'a', label: 'A' }).required, true);
  assert.deepEqual(missingInputs([wall, optional, ['pipe.od', 'Pipe OD', 'mm']], { pipe: { wall: '', od: 0 } }), ['Pipe: pipe wall']);
  const states = fieldStates([wall, ['pipe.od', 'Pipe OD', 'mm']], { pipe: { wall: 8, od: '' } }, { database: (p) => (p === 'pipe.wall' ? database : null) });
  assert.deepEqual(Object.values(states).map((s) => s.state), [S.OVERRIDE, S.REQUIRED]);
  assert.match(inputStatus(['Pipe OD'], states).text, /^INPUT_REQUIRED: Pipe OD\./u);
  assert.equal(inputStatus([], states).text, 'Every required input is given; 1 database value overridden.');
  ok('U2. each input says where its value came from; a blank required one is INPUT_REQUIRED');
}

{
  const html = fieldHtml(['p.nps', 'Size <x>', '', '', { kind: 'select', options: [{ value: '6"', label: 'NPS 6' }, { label: 'More', options: [{ value: '8' }] }] }], { prefix: 't', attr: 'data-t' });
  assert.ok(html.includes('<select id="t-p-nps" data-t="p.nps"'));
  assert.match(html, /<option value="">Choose…<\/option><option value="6&quot;">NPS 6<\/option><optgroup label="More"><option value="8">8<\/option>/u);
  assert.ok(!html.includes('selected') && !html.includes('<x>'));
  assert.ok(!fieldHtml(wall, { prefix: 't', attr: 'data-t' }).includes('<b>'));
  ok('U3. a dropdown opens on "Choose…", and labels are escaped');
}

{
  const u = (value, allowable, basis = 'a source') => utilisation({ label: 'x', value, allowable, unit: 'MPa', basis });
  assert.equal(u(100, 100).state, 'pass');
  assert.equal(u(100, 100).percent, '100.0 %');
  assert.equal(u(100.001, 100).state, 'fail');
  assert.equal(u(100.001, 100).percent, '> 100.0 %');
  assert.equal(u(99.999, 100).percent, '< 100.0 %');
  for (const [v, a] of [[1, 0], [1, NaN], [NaN, 1], [1, -5], [-1, 5]]) assert.equal(u(v, a).state, 'none', `${v} of ${a}`);
  assert.throws(() => u(1, 2, ''), TypeError);
  const html = utilisationHtml([{ label: 'a', value: 50, allowable: 100, unit: 'MPa', basis: 's' }, { label: 'b', value: 900, allowable: 100, unit: 'MPa', basis: 's' }]);
  assert.equal(html.match(/kit__limit" style="left:45\.45%"/gu)?.length, 2, 'one scale for all bars');
  assert.ok(html.includes('kit__fill" style="width:22.73%"') && html.includes('kit__fill" style="width:100.00%"'));
  ok('U4. utilisation: pass at 1, fail above, no false 100 %, the allowable\'s source required, one scale');
}

{
  const step = { what: 'w', equation: 'e', numbers: 'n', source: 's' };
  const build = (steps, more = {}) => buildRecordHtml({ title: 'T', caseTitle: '<c>', groups: [{ title: 'G', fields: [wall] }], values: { pipe: { wall: '' } }, states: fieldStates([wall], { pipe: { wall: '' } }), steps, verdict: { pass: false, text: 'v' }, limits: ['l'], generatedAt: new Date(0), ...more });
  for (const key of Object.keys(step)) assert.throws(() => build([{ ...step, [key]: '' }]), new RegExp(`its ${key}`, 'u'));
  assert.equal(build([step]), build([step]));
  assert.ok(build([step]).includes('<td class="fail">INPUT_REQUIRED</td>') && !build([step]).includes('<c>'));
  assert.ok(build([], { refused: 'why' }).includes('>why</p>'));
  ok('U5. a record step needs its equation, numbers and source; the page repeats');
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const blankAt = (path) => { const c = clone(DEFAULT_BRANCH_CASE); const [a, b] = path.split('.'); c[a][b] = ''; return c; };
{
  const fields = activeBranchFields(normalizeBranchCase()).map(asField);
  assert.equal(fields.length, 29);
  const optional = fields.filter((f) => !f.required).map((f) => f.path);
  assert.deepEqual(optional.sort(), ['branch.grade', 'branch.nps', 'branch.schedule', 'branch.seam', 'design.temperature', 'run.grade', 'run.nps', 'run.schedule', 'run.seam'], 'only the choices that fill other inputs, and the temperature they use');
  for (const f of fields.filter((x) => x.required)) {
    const run = runBranchCase(blankAt(f.path));
    assert.equal(run.status, INPUT_REQUIRED, f.path);
    assert.equal(run.reinforcement.ok, false, f.path);
    assert.equal(run.missing.length, 1, f.path);
    assert.ok(run.reinforcement.reasons.join().includes(run.missing[0]), f.path);
  }
  for (const path of ['run.corrosionAllowance', 'branch.corrosionAllowance', 'run.wall', 'pad.thickness']) {
    const run = runBranchCase(blankAt(path));
    assert.ok(run.d300 === null && run.epri === null, `${path}: no factor from a blank`);
  }
  const noPad = clone(DEFAULT_BRANCH_CASE);
  noPad.pad = { on: false, outsideDiameter: '', thickness: '' };
  assert.equal(runBranchCase(noPad).status, 'CALCULATED', 'the pad is not asked for without one');
  assert.ok(branchFeProblems(blankAt('pad.thickness')).some((t) => t.includes('Pad nominal thickness')), 'the FE does not drop a half-given pad');
  for (const [a, b] of [['run', 'E'], ['run', 'W'], ['branch', 'E'], ['branch', 'W']]) {
    const c = clone(DEFAULT_BRANCH_CASE);
    c[a][b] = 0;
    assert.equal(runBranchCase(c).reinforcement.ok, false, `${a}.${b} 0`);
  }
  const run = runBranchCase(DEFAULT_BRANCH_CASE);
  assert.ok(Math.abs(run.reinforcement.available - 690.6001135693675) < 1e-9 && Math.abs(run.reinforcement.required - 42.92740716066354) < 1e-9);
  ok('U6. the branch tab assumes nothing for a blank or a 0 factor, and the workbook\'s numbers stand');
}

{
  const svg = branchSketchSvg(normalizeBranchCase());
  for (const text of ['run ⌀ 168.3 mm × 3.4 mm wall', 'branch ⌀ 114.3 mm × 3.05 mm wall', 'β = 45°', 'pad ⌀ 228 mm, 3.4 mm thick', 'Diameters and angle to scale']) assert.ok(svg.includes(text), text);
  const blank = branchSketchSvg(normalizeBranchCase(blankAt('branch.outsideDiameter')));
  assert.ok(blank.includes('branch ⌀ ? mm') && blank.includes('Not to scale') && !/NaN|Infinity/u.test(blank));
  for (const c of [{ run: { outsideDiameter: 0 } }, { design: { angle: '' } }, { design: { angle: 5 } }, { pad: { outsideDiameter: 5000 } }, { pad: { on: false } }]) assert.ok(!/NaN|Infinity/u.test(branchSketchSvg(normalizeBranchCase(c))), JSON.stringify(c));
  assert.ok(!branchSketchSvg(normalizeBranchCase({ pad: { on: false } })).includes('sketch-pad'));
  const date = { generatedAt: new Date(0) };
  const html = buildBranchRecordHtml(DEFAULT_BRANCH_CASE, date);
  assert.equal(html, buildBranchRecordHtml(DEFAULT_BRANCH_CASE, date));
  for (const role of ['record-inputs', 'record-sketch', 'branch-sketch', 'record-steps', 'record-verdict', 'record-utilisation']) assert.ok(html.includes(`data-role="${role}"`), role);
  assert.equal(html.match(/<td>2\.\d+<\/td>/gu).length, 14);
  assert.ok(html.includes('690.60 mm²') && html.includes('42.93 mm²'));
  const refused = buildBranchRecordHtml(blankAt('run.S'), date);
  assert.ok(refused.includes('data-role="record-not-calculated"') && refused.includes('INPUT_REQUIRED') && !refused.includes('record-utilisation'));
  ok('U7. the sketch and the record show the case\'s own values, each step with its source');
}
console.log(`${checks} checks passed`);
