/**
 * Values of a code that this app was not checked against, typed by the engineer from their own copy (docs/BRANCH.md section 7,
 * docs/STRESS-CATEGORIES.md). Criteria set before the run (2026-12-28):
 *  V1. With all of them blank the branch's moment check, its page and its record are the ones a case without them gives.
 *  V2. Each typed value moves its own number and no other, by hand on the review's case 5A.
 *  V3. The edition of ASME B31J chosen sets the verdict alone; the other stands beside it and is named when it ends the other way.
 *  V4. A value of 0 or less is refused by name; a typed SA needs no cold allowable.
 *  V5. The verdict, the bars and the record name what was typed, and only that.
 *  V6. S_PS typed on the trunnion, shoe and skirt tabs is the range limit there and nowhere else; blank, 3·S as before.
 *  V7. On all seven tabs a typed allowable (as for a grade that is not in the lists) reads "Typed" beside its box and in the print.
 */
import assert from 'node:assert/strict';
import { buildBarePipeRecordHtml } from '../src/app/barepipe/barepipe-record.js';
import { DEFAULT_BARE_PIPE_CASE } from '../src/app/barepipe/barepipe-case.js';
import { normalizeBranchCase, runBranchCase, withBranchInput } from '../src/app/branch/branch-case.js';
import { momentStates } from '../src/app/branch/branch-moment-inputs.js';
import { momentInputsHtml, momentSectionHtml, momentVerdict } from '../src/app/branch/branch-moment-view.js';
import { CODE_VALUES } from '../src/app/branch/branch-moments.js';
import { buildBranchRecordHtml } from '../src/app/branch/branch-record.js';
import { DEFAULT_EXT_PRESSURE_CASE } from '../src/app/extpressure/extpressure-case.js';
import { buildExtPressureRecordHtml } from '../src/app/extpressure/extpressure-record.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase } from '../src/app/shoe/shoe-case.js';
import { shoeFeRunKey } from '../src/app/shoe/shoe-fe-compare.js';
import { shoeFieldStates } from '../src/app/shoe/shoe-inputs.js';
import { buildShoeRecordHtml } from '../src/app/shoe/shoe-record.js';
import { buildShoeReportHtml } from '../src/app/shoe/shoe-report.js';
import { DEFAULT_SKIRT_CASE, runSkirtCase, screenWords, skirtFieldStates } from '../src/app/skirt/skirt-case.js';
import { buildSkirtRecordHtml } from '../src/app/skirt/skirt-record.js';
import { categoriesHtml } from '../src/app/stress-categories/category-view.js';
import { shoeCategories } from '../src/app/stress-categories/shoe-categories.js';
import { skirtCategories } from '../src/app/stress-categories/skirt-categories.js';
import { trunnionCategories } from '../src/app/stress-categories/trunnion-categories.js';
import { DEFAULT_TRUNNION_CASE, trunnionFieldStates } from '../src/app/trunnion/trunnion-case.js';
import { buildTrunnionRecordHtml } from '../src/app/trunnion/trunnion-record.js';
import { EXAMPLE_VESSELS, normalizeVessel } from '../src/app/wrc/vessel-model.js';
import { buildVesselReportHtml } from '../src/app/wrc/vessel-report.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.006, `${what}: ${a} vs ${b}`);
const at = { generatedAt: new Date(Date.UTC(2026, 11, 28)) };
/** The value and source cells of an input's row in a print. */
const cells = (html, label) => { const m = html.match(new RegExp(`<td>${label}</td><td class="n">([^<]*)</td><td>[^<]*</td><td>([^<]*)</td>`, 'u')); return m ? [m[1], m[2].replace(/^Source: /u, '')] : null; };

// The review's case 5A (docs/BRANCH.md): Sh 137.88, SA 206.845; sustained 139.913 by B31J-2017 and 129.888 by 2023.
const steps = (c, list) => list.reduce((now, [path, v]) => withBranchInput(now, path, v), c);
const row = (kind, [Mi, Mo, Mt, F = ''] = [5, 3, 2]) => Object.entries({ Mi, Mo, Mt, F }).map(([a, v]) => [`moments.branch.${kind}.${a}`, v]);
const A = steps(normalizeBranchCase({}), [['design.pressure', 2], ['design.angle', 90], ['design.temperature', 150], ['run.nps', '12'], ['run.schedule', 'B36.10M:9.53'], ['branch.nps', '6'], ['branch.schedule', 'B36.10M:7.11'], ['run.grade', 'A106 Gr.B'], ['pad.on', false],
  ...row('sustained'), ...row('occasional', [1, 1, 1]), ...row('displacement', [5, 3, 2, 30])]);
const code = (list) => steps(A, Object.entries(list).map(([k, v]) => [`moments.code.${k}`, v]));
const result = (c) => runBranchCase(c).moments;
const by = (m, kind, id = 'b31j-2017') => m.rows.find((r) => r.kind === kind).by[id];
const limit = (m, kind) => m.rows.find((r) => r.kind === kind).limit;

// V1.
{
  const old = structuredClone(A); delete old.moments.code;
  assert.deepEqual(runBranchCase(old), runBranchCase(A), 'a case saved before opens with blank ones and the same result');
  const [m, html] = [result(A), buildBranchRecordHtml(A, at)];
  assert.deepEqual([m.typed, m.edition], [[], '']);
  assert.ok(!/typed by|Typed by|edition you chose/u.test(html + momentSectionHtml(m) + momentVerdict(m).text), 'nothing says typed by you');
  for (const v of CODE_VALUES) assert.ok(!html.includes(`<td>${v.name}</td>`), `the record has no row for a blank ${v.name}`);
  assert.deepEqual([limit(m, 'sustained'), limit(m, 'occasional')].map((v) => Number(v.toFixed(3))), [137.88, 183.38]); near(limit(m, 'displacement'), 206.845, 'SA');
  assert.equal(normalizeBranchCase({ moments: { code: { SA: 'x', index: '1', edition: '2010' } } }).moments.code.SA, ''); assert.equal(normalizeBranchCase({ moments: { code: { edition: '2010' } } }).moments.code.edition, '');
  assert.equal(runBranchCase(steps(normalizeBranchCase({}), [['moments.code.occasional', 1.2]])).moments, null, 'a code value alone starts no check');
  ok('V1. blank, the moment check is as before');
}

// V2.
{
  const base = result(A);
  const stresses = (m) => m.rows.map((r) => Object.values(r.by).map((b) => b.S));
  const limits = (m) => m.rows.map((r) => r.limit);
  const only = (m, kind, value) => { for (const r of m.rows) near(r.limit, r.kind === kind ? value : limit(base, r.kind), `limit of ${r.kind}`); assert.deepEqual(stresses(m), stresses(base), 'no stress moves'); };
  only(result(code({ sustained: 0.9 })), 'sustained', 0.9 * 137.88);
  only(result(code({ occasional: 1.2 })), 'occasional', 1.2 * 137.88);
  only(result(code({ SA: 180 })), 'displacement', 180);
  // Index 1 on the sustained moments: Sb and St a third higher than at 0.75·i; torsion's i is 0.45·16.488^0.8·0.746^0.29·0.5129² = 1.0236, so its index was 1.
  const index = result(code({ index: 1 }));
  assert.deepEqual(limits(index), limits(base));
  near(by(index, 'sustained').Sb, 128.816 / 0.75, 'Sb at 1·i'); near(by(index, 'sustained').St, 7.182 * 1.0236, 'St at 1·i'); assert.equal(by(index, 'displacement').S, by(base, 'displacement').S, 'the range takes i itself');
  // Axial: the pressure's 10.357 MPa doubles; the range's 30 kN on 3,600.5 mm² at 1 in place of 6.45172.
  const ax = result(code({ axialSustained: 2 }));
  near(by(ax, 'sustained').Sa, 2 * 10.357, 'Sa at 2'); near(by(ax, 'occasional').SL, by(ax, 'sustained').S, 'and in the occasional row\'s SL'); assert.equal(by(ax, 'displacement').S, by(base, 'displacement').S);
  const ar = result(code({ axialRange: 1 }));
  near(by(base, 'displacement').Sa, (6.45172 * 30e3) / 3600.4565, 'Sa of the range'); near(by(ar, 'displacement').Sa, 30e3 / 3600.4565, 'Sa of the range at 1'); assert.equal(by(ar, 'sustained').S, by(base, 'sustained').S);
  ok('V2. each typed value moves its own number, by hand on case 5A');
}

// V3.
{
  const both = result(steps(A, [...row('occasional', ['', '', '']), ...row('displacement', ['', '', ''])]));
  assert.equal(both.status, 'EDITION');
  const one = (e) => result(steps(code({ edition: e }), [...row('occasional', ['', '', '']), ...row('displacement', ['', '', ''])]));
  const [old, late] = [one('2017'), one('2023')];
  assert.deepEqual([old.status, late.status], ['FAIL', 'PASS']); near(old.rows[0].stress, 139.913, '2017'); near(late.rows[0].stress, 129.888, '2023');
  assert.match(momentVerdict(late).text, /^B31\.3 with ASME B31J-2023 factors, the edition you chose\. Highest: Branch, sustained, 129\.9 MPa against 137\.9/u);
  assert.match(momentVerdict(late).beside, /139\.9 MPa by ASME B31J-2017 and 152\.9 MPa by EPRI TR-110996, which would fail/u); assert.match(momentVerdict(old).beside, /by ASME B31J-2023/u);
  assert.match(momentSectionHtml(late), /The verdict is by ASME B31J-2023, as you chose/u);
  const html = buildBranchRecordHtml(code({ edition: '2023' }), at);
  assert.deepEqual(cells(html, 'Edition of ASME B31J'), ['B31J-2023', 'Typed']); assert.match(html, /ASME B31J-2023, Table 1-1, Sketches/u); assert.ok(!html.includes('ASME B31J-2017 and B31J-2023, Table 1-1, Sketches'));
  ok('V3. the edition chosen sets the verdict alone, with the other beside it');
}

// V4.
{
  for (const v of CODE_VALUES) for (const bad of [0, -1]) assert.ok((result(code({ [v.key]: bad })).reasons ?? []).includes(`${v.name}: type more than 0, or leave it blank.`), `${v.name} ${bad}`);
  const noCold = steps(A, [['run.grade', ''], ['moments.Sc', '']]);
  assert.equal(result(noCold).ok, false); assert.equal(momentStates(noCold)['moments.Sc'].state, 'required');
  const typed = steps(noCold, [['moments.code.SA', 180]]);
  assert.equal(result(typed).ok, true); assert.equal(limit(result(typed), 'displacement'), 180); assert.equal(momentStates(typed)['moments.Sc'].state, 'empty');
  ok('V4. a value of 0 or less is refused by name, and a typed SA needs no cold allowable');
}

// V5.
{
  const c = code({ occasional: 1.2, SA: 180, index: 0.8 });
  const [m, html] = [result(c), buildBranchRecordHtml(c, at)];
  assert.match(momentVerdict(m).text, /Typed by you, in place of the app's own: occasional limit 1\.2 × Sh \(1\.33\); allowable displacement range SA 180 MPa \(f\(1\.25 Sc \+ 0\.25 Sh\)\); sustained index on moments 0\.8 × i/u);
  const page = momentSectionHtml(m);
  assert.match(page, /1\.2 × Sh, typed by you in place of 1\.33 Sh/u); assert.match(page, /take 0\.8·i, at least 1/u); assert.ok(!/Occasional loads: 1\.33 Sh\./u.test(page)); assert.match(page, /were not checked against the code here/u);
  assert.deepEqual(cells(html, 'Occasional limit'), ['1.2', 'Typed']); assert.deepEqual(cells(html, 'Allowable displacement range SA'), ['180', 'Typed']); assert.equal(cells(html, 'Sustained limit'), null, 'a blank one has no row');
  assert.match(html, /SA as typed, in place of f\(1\.25 Sc \+ 0\.25 Sh\)<\/td><td>SA 180\.00 MPa<\/td><td>Typed by the user/u); assert.match(html, /of the occasional loads ≤ 1\.2 Sh/u); assert.match(html, /I = max\(0\.8·i, 1\)/u);
  assert.match(html, /typed by the user: occasional limit 1\.2 × Sh, sustained index on moments 0\.8 × i/u);
  const rest = buildBranchRecordHtml(code({ sustained: 0.9, axialSustained: 2, axialRange: 1 }), at);
  assert.match(rest, /≤ 0\.9 Sh; Sb/u); assert.match(rest, /Sa = 2·F\/A with the pressure/u); assert.match(rest, /Sa = 1·F\/A; nominal/u);
  assert.equal(momentStates(c)['moments.code.occasional'].text, 'Source: Typed'); assert.equal(momentStates(c)['moments.code.sustained'].state, 'empty');
  const inputs = momentInputsHtml({ prefix: 'branch', attr: 'data-bk' });
  for (const v of CODE_VALUES) assert.ok(inputs.includes(`B31.3 ${v.paragraph}. Blank takes`) && inputs.includes(`data-bk="moments.code.${v.key}"`), v.name);
  ok('V5. the verdict, the bars and the record name what was typed');
}

// V6.
{
  const point = (place, location) => ({ place, location, stressIntensity: 1, section: { circumferential: 1, longitudinal: 1, shear: 0 } });
  const fe = { geometry: { Rm: 100, T: 20, Tpad: 20 }, cases: Object.fromEntries(['FA', 'FL', 'FC', 'ML', 'MC', 'MT'].map((k) => [k, { points: ['A', 'B', 'C', 'D'].flatMap((p) => [point('WELD', `${p}u`), point('WELD', `${p}l`)]) }])) };
  const T = (design) => trunnionCategories({ ...DEFAULT_TRUNNION_CASE, design: { ...DEFAULT_TRUNNION_CASE.design, Sh: 100, ...design } }, fe);
  const items = (c) => c.items.map((i) => [i.id, i.limit]);
  assert.deepEqual(items(T({})), [['PM', 100], ['PL', 150], ['PLPBQ', 300]]); assert.deepEqual(items(T({ Sps: 280 })), [['PM', 100], ['PL', 150], ['PLPBQ', 280]], 'the range limit only');
  assert.match(categoriesHtml(T({ Sps: 280 })), /S<sub>PS<\/sub> as entered/u); assert.deepEqual(T({ Sps: -1 }).missing, ['secondary limit S_PS above zero, or blank']);
  const record = (Sps) => buildTrunnionRecordHtml({ ...DEFAULT_TRUNNION_CASE, design: { ...DEFAULT_TRUNNION_CASE.design, Sps } }, at);
  assert.deepEqual(cells(record(280), 'Secondary limit S_PS'), ['280', 'Typed']); assert.equal(cells(record(''), 'Secondary limit S_PS'), null);
  const st = { place: 'shoe', plate: 0, edge: 'side', toe: [510, 40], T: 5, out: { section: { x: 1, h: 1, xh: 0 } }, in: { section: { x: 0, h: 0, xh: 0 } } };
  const shoeFe = { geometry: { Rm: 100, t: 5, L: 1000 }, cases: { W: { stations: [st] }, WL: { stations: [st] }, WC: { stations: [st] } } };
  const S = (Sps, kind) => shoeCategories({ ...DEFAULT_SHOE_CASE, materials: { ...DEFAULT_SHOE_CASE.materials, Sh: 100, Sps }, cases: [{ name: kind, kind, W: 10, WL: 0, WC: 0, pressure: '' }] }, shoeFe)[0];
  assert.deepEqual([items(S('', 'THERMAL')), items(S(280, 'THERMAL'))], [[['PLPBQ', 300]], [['PLPBQ', 280]]]); assert.deepEqual(items(S(280, 'SUSTAINED')), items(S('', 'SUSTAINED')), 'a sustained case has no range limit');
  assert.equal(S(0, 'THERMAL').status, 'INPUT_REQUIRED'); assert.equal(S(0, 'SUSTAINED').status, 'CALCULATED');
  assert.deepEqual(normalizeShoeCase({ materials: { Sc: 1, Sh: 2, shoeS: 3, Sps: '' } }).materials, { Sc: 1, Sh: 2, shoeS: 3 }, 'blank, it is not in the case');
  const key = (Sps) => shoeFeRunKey(normalizeShoeCase({ ...DEFAULT_SHOE_CASE, materials: { ...DEFAULT_SHOE_CASE.materials, Sps } }));
  assert.notEqual(key(280), key(''), 'an S_PS typed after the FE run marks the run as out of date'); assert.equal(key(''), shoeFeRunKey(DEFAULT_SHOE_CASE));
  const K = (design) => runSkirtCase({ ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, ...design } });
  near(K({ S: 138 }).rangeLimit, 414, '3·S'); assert.equal(K({ S: 138, Sps: 400 }).rangeLimit, 400); assert.equal(K({ Sps: 400 }).shell.screen.limit, 400, 'S_PS needs no S here'); assert.match(K({ Sps: 0 }).reasons.join(' '), /S_PS must be above zero, or blank/u);
  assert.deepEqual([K({ S: 138 }), K({ S: 138, Sps: 190 })].map(screenWords), ['0.09 × 3·S', '0.20 × S_PS, typed'], 'the summary and the table name the limit used');
  const sections = [0, 1].map(() => ({ membraneIntensity: 1, membranePlusBending: 2, axial: { membrane: 1, bending: 1 }, hoop: { membrane: 0, bending: 0 } }));
  const skirt = (...limits) => skirtCategories({ sections, geometry: { Rso: 10, Rsi: 5 } }, ...limits);
  assert.deepEqual([skirt(138).items[0].limit, skirt(138, 400).items[0].limit, skirt(null, 400).items[0].limit, skirt(null).status], [414, 400, 400, 'INPUT_REQUIRED']);
  const skirtRecord = (design) => buildSkirtRecordHtml({ ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, ...design } }, at);
  const typed = skirtRecord({ S: 138, Sps: 400 });
  assert.deepEqual(cells(typed, 'Secondary limit S_PS \\(optional\\)'), ['400', 'Typed']); assert.match(typed, /within S_PS, typed\. Add/u); assert.match(typed, /S_PS typed by the user/u);
  assert.ok(!/S_PS/u.test(skirtRecord({ S: 138 })), 'blank, the skirt\'s record has nothing of it'); assert.match(skirtRecord({ S: 138 }), /within 3·S\. Add/u);
  assert.equal(skirtFieldStates({ ...K({ Sps: 400 }).case })['design.Sps'].text, 'Source: Typed'); assert.equal(trunnionFieldStates({ ...DEFAULT_TRUNNION_CASE, design: { ...DEFAULT_TRUNNION_CASE.design, Sps: 280 } })['design.Sps'].text, 'Source: Typed');
  ok('V6. a typed S_PS is the range limit on the trunnion, shoe and skirt tabs; blank, 3·S');
}

// V7. 123.4 MPa stands for a grade that is not in the lists; it is no code's value.
{
  const S = 123.4;
  const v = normalizeVessel(Object.values(EXAMPLE_VESSELS)[0]); v.shell.allowableS = S; v.shell.allowableSps = 350;
  const wrc = buildVesselReportHtml(v, at);
  assert.match(wrc, /<td>Allowable stress S<\/td><td class="n">123\.4 MPa<\/td><td>Typed<\/td>/u); assert.match(wrc, /<td>SPS<\/td><td class="n">350 MPa<\/td><td>Typed<\/td>/u);
  assert.deepEqual(cells(buildTrunnionRecordHtml({ ...DEFAULT_TRUNNION_CASE, design: { ...DEFAULT_TRUNNION_CASE.design, Sh: S } }, at), 'Allowable Sh'), ['123.4', 'Typed']);
  assert.deepEqual(cells(buildBarePipeRecordHtml({ ...DEFAULT_BARE_PIPE_CASE, design: { ...DEFAULT_BARE_PIPE_CASE.design, Sh: S } }, at), 'Allowable Sh'), ['123.4', 'Typed']);
  assert.deepEqual(cells(buildBranchRecordHtml(steps(normalizeBranchCase({}), [['run.S', S]]), at), 'Allowable S'), ['123.4', 'Typed']);
  assert.deepEqual(cells(buildSkirtRecordHtml({ ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, S } }, at), 'Allowable stress S at temperature \\(optional\\)'), ['123.4', 'Typed']);
  assert.deepEqual(cells(buildExtPressureRecordHtml({ ...DEFAULT_EXT_PRESSURE_CASE, ug28: { chart: 'typed', temperature: 20, B: 50, designPressure: 0.1, headRo: '', headT: '', headB: '' } }, at), 'Pipe: factor B, typed'), ['50', 'Typed']);
  const shoe = normalizeShoeCase({ ...DEFAULT_SHOE_CASE, materials: { Sc: 138, Sh: S, shoeS: 111.1, Sps: 333 } });
  assert.deepEqual(cells(buildShoeRecordHtml(shoe, at), 'Sh, pipe hot allowable'), ['123.4', 'Typed']); assert.deepEqual(cells(buildShoeRecordHtml(shoe, at), 'Secondary limit S_PS of the pipe'), ['333', 'Typed']);
  assert.match(buildShoeReportHtml(shoe, at), /data-role="report-allowables">Where the allowables came from: Sc: Example; Sh: Typed; shoe material: Typed; S_PS: Typed\./u, 'the report says it as the record does');
  assert.ok(!/S_PS/u.test(buildShoeReportHtml(DEFAULT_SHOE_CASE, at) + buildShoeRecordHtml(DEFAULT_SHOE_CASE, at)), 'blank, neither has it'); assert.equal(shoeFieldStates(shoe)['materials.Sps'].text, 'Source: Typed'); assert.equal(shoeFieldStates(normalizeShoeCase({}))['materials.Sps'].state, 'empty', 'it is not asked for');
  ok('V7. a typed allowable reads "Typed" in every tab\'s print');
}
console.log(`${checks} checks passed`);
