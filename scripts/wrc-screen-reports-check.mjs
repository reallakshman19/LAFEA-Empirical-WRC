/**
 * Appendix A step 2 (2026-12-20 handover), first pull request: the reports of the pipe trunnion, bare pipe, branch
 * connection and vessel skirt screens (src/app/<screen>/<screen>-report.js, src/app/report-parts/).
 *
 * For each screen, on its starting case and on one case of the other verdict (a failing one where the start passes):
 *  1. the verdict word follows the hand check's own pass or fail, and the report shows the screen's verdict box;
 *  2. the hand check's numbers, taken from the calculation itself (run<Screen>Case), are in the report's hand part,
 *     formatted as on the screen;
 *  3. every input shown on the screen has a row with its value and its source, in the source's own words;
 *  4. without an FE run the FE section says it was not run; with one (a real coarse mesh, scripts/lib/
 *     screen-report-fe.mjs) the FE numbers, taken from the comparison itself, are there and the "not run" line is not;
 *  5. the hand part is byte for byte the same with and without the FE;
 *  6. limits and what is judgement are listed, the title is escaped, and the screen draws its results from the
 *     same pieces as the report (so the report's numbers are the screen's).
 * Falsifiers: wrc-screen-reports-falsifiers.mjs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_TRUNNION_CASE, SOURCE_WORDS as T_WORDS, TRUNNION_FIELDS, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { trunnionFeComparison } from '../src/app/trunnion/trunnion-compare.js';
import { TRUNNION_HAND_LIMITS } from '../src/app/trunnion/trunnion-kellogg.js';
import { TRUNNION_JUDGEMENT, buildTrunnionReportHtml, trunnionVerdictHtml } from '../src/app/trunnion/trunnion-report.js';
import { BARE_PIPE_FIELDS, DEFAULT_BARE_PIPE_CASE, SOURCE_WORDS as B_WORDS, barePipeFeComparison, runBarePipeCase } from '../src/app/barepipe/barepipe-case.js';
import { BARE_PIPE_JUDGEMENT, barePipeVerdictHtml, buildBarePipeReportHtml } from '../src/app/barepipe/barepipe-report.js';
import { BRANCH_FIELDS, DEFAULT_BRANCH_CASE, SOURCE_WORDS as K_WORDS, runBranchCase } from '../src/app/branch/branch-case.js';
import { BRANCH_JUDGEMENT, branchVerdictHtml, buildBranchReportHtml } from '../src/app/branch/branch-report.js';
import { DEFAULT_SKIRT_CASE, SKIRT_FIELDS, SOURCE_WORDS as S_WORDS, runSkirtCase, skirtFeComparison } from '../src/app/skirt/skirt-case.js';
import { SKIRT_JUDGEMENT, buildSkirtReportHtml, skirtVerdictHtml } from '../src/app/skirt/skirt-report.js';
import { FE_NOT_RUN, esc } from '../src/app/report-parts/screen-report.js';
import { screenReportFeResults } from './lib/screen-report-fe.mjs';

const fx = (d) => (v) => v.toFixed(d);
const [f1, f2, f3] = [fx(1), fx(2), fx(3)];
const AT = new Date('2026-12-20T00:00:00Z');
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const section = (html, role) => {
  const start = html.indexOf(`<div data-role="${role}">`);
  assert.ok(start >= 0, `the report has no ${role} part`);
  const end = html.indexOf('\n</div>', start);
  return html.slice(start, end);
};
const verdictOf = (html) => html.slice(html.indexOf('data-role="report-verdict"'), html.indexOf('<h2>Inputs</h2>'));
let count = 0;

/** The checks every report shares. */
function common({ name, html, htmlFe, c, fields, words, sources, word, verdictHtml, numbers, feNumbers, judgement, limits }) {
  assert.ok(verdictOf(html).includes(`>${word}</span>`), `${name}: the verdict word is ${word}`);
  assert.ok(verdictOf(html).includes(verdictHtml), `${name}: the report shows the screen's verdict`);
  const hand = section(html, 'report-hand');
  for (const [what, text] of numbers) assert.ok(hand.includes(text), `${name}: ${what} ${text} is in the hand part`);
  const inputs = html.slice(html.indexOf('data-role="report-inputs"'), html.indexOf('</table>', html.indexOf('data-role="report-inputs"')));
  for (const [path, label, unit] of fields) {
    const v = get(c, path);
    const row = `<tr data-path="${path}"><td>${esc(label)}</td><td class="n">${esc(v === '' || v == null ? '—' : String(v))}</td><td>${esc(unit)}</td><td>${esc(words[sources[path]])}</td></tr>`;
    assert.ok(inputs.includes(row), `${name}: the input ${path} with its value and source`);
  }
  assert.ok(section(html, 'report-fe').includes(FE_NOT_RUN), `${name}: without an FE run the report says so`);
  for (const item of judgement) assert.ok(html.includes(esc(item)), `${name}: judgement listed`);
  for (const item of limits) assert.ok(html.includes(esc(item)), `${name}: limits listed`);
  if (htmlFe) {
    const fe = section(htmlFe, 'report-fe');
    assert.ok(!fe.includes(FE_NOT_RUN), `${name}: with an FE run, no "not run" line`);
    for (const [what, text] of feNumbers) assert.ok(fe.includes(text), `${name}: FE ${what} ${text}`);
    assert.equal(section(htmlFe, 'report-hand'), hand, `${name}: the hand part is the same with and without the FE`);
    assert.equal(verdictOf(htmlFe), verdictOf(html), `${name}: the verdict is the same with and without the FE`);
  }
  count += 1;
}

const fe = screenReportFeResults();

// Pipe trunnion: the workbook's example fails; a light case passes.
for (const [label, c] of [['example', DEFAULT_TRUNNION_CASE], ['light loads', { ...DEFAULT_TRUNNION_CASE, title: 'A <light> trunnion', design: { ...DEFAULT_TRUNNION_CASE.design, pressure: 10 }, loads: { FA: 2000, FL: 2000, FC: 2000, ML: 0, MC: 0, MT: 0 } }]]) {
  const r = runTrunnionCase(c);
  const k = r.kellogg;
  const withFe = label === 'example';
  const html = buildTrunnionReportHtml(c, { generatedAt: AT });
  const htmlFe = withFe ? buildTrunnionReportHtml(c, { generatedAt: AT, feResults: fe.trunnion }) : null;
  const cmp = withFe ? trunnionFeComparison(c, k, fe.trunnion) : null;
  common({
    name: `trunnion, ${label}`, html, htmlFe, c, sources: r.sources, words: T_WORDS,
    fields: [...TRUNNION_FIELDS.pipe, ...TRUNNION_FIELDS.trunnion, ...TRUNNION_FIELDS.pad, ...TRUNNION_FIELDS.design, ...TRUNNION_FIELDS.loads],
    word: k.pass ? 'PASS' : 'FAIL', verdictHtml: trunnionVerdictHtml(r),
    numbers: [
      ['worst ratio', f2(k.worst.ratio)], ['allowable', f1(r.allowable.value)],
      ...k.places.flatMap((p) => [['SL', f1(p.SL)], ['SC', f1(p.SC)], ['ratio', f2(Math.max(p.ratioSL, p.ratioSC))], ['fL', f1(p.lineLoads.fL)]]),
      ['trunnion stress', f1(k.trunnion.S)], ['trunnion ratio', f2(k.trunnion.ratio)],
    ],
    feNumbers: cmp ? [...cmp.rows.map((x) => ['hot spot', f1(x.fe)]), ['governing intensity', f1(cmp.governing.signed.stressIntensity)]] : [],
    judgement: TRUNNION_JUDGEMENT, limits: TRUNNION_HAND_LIMITS,
  });
  if (label === 'example') {
    assert.equal(k.pass, false, 'the trunnion example fails Kellogg (the workbook\'s case)');
    assert.ok(section(html, 'report-hand').includes('data-role="wrc-refused"'), 'trunnion: WRC 537\'s refusal (β above 0.5) is in the report');
  } else {
    assert.equal(k.pass, true, 'the light trunnion passes');
    assert.ok(html.includes('<h1>Pipe trunnion: A &lt;light&gt; trunnion</h1>'), 'the title is escaped');
  }
}

// Bare pipe: the workbook's example passes; 20 kN fails.
for (const [label, c] of [['example', DEFAULT_BARE_PIPE_CASE], ['20 kN', { ...DEFAULT_BARE_PIPE_CASE, load: { F: 20000 } }]]) {
  const r = runBarePipeCase(c);
  const h = r.hand;
  const withFe = label === 'example';
  const html = buildBarePipeReportHtml(c, { generatedAt: AT });
  const htmlFe = withFe ? buildBarePipeReportHtml(c, { generatedAt: AT, feResults: fe.barepipe }) : null;
  const cmp = withFe ? barePipeFeComparison(fe.barepipe, h, r.shell) : null;
  common({
    name: `bare pipe, ${label}`, html, htmlFe, c, sources: r.sources, words: B_WORDS,
    fields: [...BARE_PIPE_FIELDS.pipe, ...BARE_PIPE_FIELDS.bearing, ...BARE_PIPE_FIELDS.load, ...BARE_PIPE_FIELDS.design],
    word: h.pass ? 'PASS' : 'FAIL', verdictHtml: barePipeVerdictHtml(r),
    numbers: [['S', f2(h.S)], ['allowable', f2(h.allowable)], ['ratio', f2(h.ratio)], ['f', f3(h.f)], ['Kellogg S', f2(h.kellogg.S)], ...r.shell.rows.map((x) => ['shell theory', f1(x.intensity)])],
    feNumbers: cmp ? [['peak', f1(cmp.peak.intensity)], ['÷ workbook S', f2(cmp.overWorkbook)], ['÷ shell theory', f2(cmp.overSeries)]] : [],
    judgement: BARE_PIPE_JUDGEMENT, limits: [],
  });
  assert.equal(h.pass, label === 'example', `bare pipe, ${label}: the expected verdict`);
}

// Branch connection: the workbook's example is adequate; 3 MPa without a pad is not.
for (const [label, c] of [['example', DEFAULT_BRANCH_CASE], ['3 MPa, no pad', { ...DEFAULT_BRANCH_CASE, design: { pressure: 3, angle: 90 }, pad: { ...DEFAULT_BRANCH_CASE.pad, on: false } }]]) {
  const r = runBranchCase(c);
  const x = r.reinforcement;
  const withFe = label === 'example';
  const html = buildBranchReportHtml(c, { generatedAt: AT });
  const htmlFe = withFe ? buildBranchReportHtml(c, { generatedAt: AT, feResults: fe.branch }) : null;
  const last = fe.branch.at(-1);
  common({
    name: `branch, ${label}`, html, htmlFe, c, sources: r.sources, words: K_WORDS,
    fields: [...BRANCH_FIELDS.design, ...BRANCH_FIELDS.run, ...BRANCH_FIELDS.branch, ...(c.pad.on ? BRANCH_FIELDS.pad : [])],
    word: x.adequate ? 'PASS' : 'FAIL', verdictHtml: branchVerdictHtml(r),
    // The ratio is in the verdict, which the report shows as the screen does.
    numbers: [['A1', f2(x.areas.A1)], ['A2', f2(x.areas.A2)], ['A3', f2(x.areas.A3)], ['A4', f2(x.areas.A4)], ['available', f2(x.available)], ['th', f3(x.th)], ['tb', f3(x.tb)], ['D300 i in-plane', f2(r.d300.inPlane)], ['EPRI k in-plane', f2(r.epri.k.inPlane)]],
    feNumbers: withFe ? ['inPlane', 'outOfPlane', 'torsion'].flatMap((m) => [[`k ${m}`, f2(last.branch.k[m])], [`C ${m}`, f2(last.branch.C[m])]]) : [],
    judgement: BRANCH_JUDGEMENT, limits: [],
  });
  assert.equal(x.adequate, label === 'example', `branch, ${label}: the expected verdict`);
}

// Vessel skirt: the workbook's sample has no S (no screen: RESULT); S 5 MPa puts the thermal range over 3·S.
for (const [label, c] of [['sample', DEFAULT_SKIRT_CASE], ['S 5 MPa', { ...DEFAULT_SKIRT_CASE, design: { ...DEFAULT_SKIRT_CASE.design, S: 5 } }]]) {
  const r = runSkirtCase(c);
  const withFe = label === 'sample';
  const html = buildSkirtReportHtml(c, { generatedAt: AT });
  const htmlFe = withFe ? buildSkirtReportHtml(c, { generatedAt: AT, feResults: fe.skirt }) : null;
  const cmp = withFe ? skirtFeComparison(fe.skirt, r) : null;
  const scr = r.shell.screen;
  common({
    name: `skirt, ${label}`, html, htmlFe, c, sources: r.sources, words: S_WORDS,
    fields: [...SKIRT_FIELDS.design, ...SKIRT_FIELDS.skirt, ...SKIRT_FIELDS.material, ...SKIRT_FIELDS.vessel],
    word: scr ? (scr.pass ? 'WITHIN 3·S' : 'OVER 3·S') : 'RESULT', verdictHtml: skirtVerdictHtml(r),
    numbers: [['mean T\'', f2(r.workbook.meanC)], ['growth', f3(r.workbook.growthMm)], ['fin mean', f2(r.fin.meanC)], ['top bending', f1(r.shell.topBending)], ...(scr ? [['screen ratio', f2(scr.ratio)]] : [])],
    feNumbers: cmp ? [['top bending', f1(cmp.top.axialBending)], ['mean T\'', f2(cmp.meanC.fe)], ['growth', f3(cmp.growth.fe)]] : [],
    judgement: SKIRT_JUDGEMENT, limits: [],
  });
  assert.equal(Boolean(scr), label !== 'sample', `skirt, ${label}: a screen only with S`);
  if (scr) assert.equal(scr.pass, false, 'skirt: S 5 MPa is over 3·S');
  if (htmlFe) assert.equal((htmlFe.match(/data-role="skirt-profile"/gu) ?? []).length, 2, 'skirt: the plot in the hand part, and with the FE in the FE section');
}

// A blank input that stops the hand check: the report says so and is not a pass.
{
  const html = buildTrunnionReportHtml({ ...DEFAULT_TRUNNION_CASE, pipe: { ...DEFAULT_TRUNNION_CASE.pipe, outsideDiameter: '' } }, { generatedAt: AT, feResults: fe.trunnion });
  assert.ok(verdictOf(html).includes('>NOT CALCULATED</span>'), 'trunnion: a blank diameter is not calculated');
  assert.ok(section(html, 'report-fe').includes(FE_NOT_RUN), 'trunnion: no FE shown when the hand check cannot run');
  const sk = buildSkirtReportHtml({ ...DEFAULT_SKIRT_CASE, skirt: { ...DEFAULT_SKIRT_CASE.skirt, wall: '' } }, { generatedAt: AT });
  assert.ok(verdictOf(sk).includes('>NOT CALCULATED</span>') && verdictOf(sk).includes('class="fail"'), 'skirt: a blank wall is not calculated');
  count += 1;
}

// The screens draw their results from the same pieces as the reports.
for (const [file, pieces] of [
  ['src/app/trunnion/trunnion-panel.js', ['trunnionVerdictHtml(result)', 'trunnionHandHtml(result)', 'trunnionWrcHtml(result)', 'trunnionFeHtml(', 'buildTrunnionReportHtml(state']],
  ['src/app/barepipe/barepipe-panel.js', ['barePipeVerdictHtml(result)', 'barePipeHandHtml(result)', 'barePipeShellHtml(result)', 'barePipeFeHtml(run.state, run.results)', 'buildBarePipeReportHtml(state']],
  ['src/app/branch/branch-panel.js', ['branchVerdictHtml(result)', 'branchHandHtml(result)', 'branchSifHtml(result)', 'branchFeHtml(run.state, run.results)', 'buildBranchReportHtml(state']],
  ['src/app/skirt/skirt-panel.js', ['skirtVerdictHtml(result)', 'skirtHandHtml(result)', 'skirtShellHtml(result)', 'skirtFeHtml(run.state, run.results)', 'buildSkirtReportHtml(state']],
]) {
  const src = fs.readFileSync(file, 'utf8');
  for (const p of pieces) assert.ok(src.includes(p), `${file} uses ${p}`);
  assert.ok(src.includes("run.key === runKey() ? run.results : null"), `${file}: the report takes the FE only when it was run on these inputs`);
}

console.log(`wrc-screen-reports-check: ${count} report groups (4 screens, starting case and the other verdict, FE on and off) PASS`);
