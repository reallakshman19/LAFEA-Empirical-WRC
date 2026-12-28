/**
 * Pipe trunnion, the per-case validation record (roadmap R5.1, docs/TRUNNION-RECORD.md criterion T10): a
 * self-contained HTML page to print or save as PDF. In order: the inputs with where each came from and the sketch;
 * each calculation step with its equation, its numbers and its source; the results and the verdict; the weld at the
 * pipe; WRC 537 for the same trunnion; the benchmark cases, each expected value against the app's, with the
 * difference and verdict; the comparison of two weld joints, when one was run; the limits; the sign-off. The same case and date give the same page, byte for byte.
 * Pure: no DOM (the page look is the WRC report's).
 */
import { REPORT_STYLE, generatedLine, limitationsHtml, reportDocument } from '../wrc/wrc-report.js';
import { activeTrunnionFields, normalizeTrunnionCase, runTrunnionCase, trunnionScheduleOptions } from './trunnion-case.js';
import { KELLOGG_ALLOWABLE_CAP, TRUNNION_HAND_LIMITS } from './trunnion-kellogg.js';
import { asField, esc, getPath, isBlank, shownValue } from '../ui-kit/fields.js';
import { trunnionSketchSvg } from './trunnion-sketch.js';
import { runTrunnionSuite } from './trunnion-suite.js';
import { trunnionJointRecord } from './trunnion-joint-view.js';

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const GROUP_TITLES = Object.freeze({ pipe: 'Pipe', trunnion: 'Trunnion', pad: 'Pad', design: 'Pressure and allowable', loads: 'Loads at the trunnion\'s end', weld: 'Weld at the pipe' });

/** Where each source is cited, so every step can name its own. */
export const RECORD_SOURCES = Object.freeze({
  KELLOGG: 'Kellogg, Design Manual, Piping Mechanical, Subject 3810 (Feb 1996), pp. 1 to 7, as checked in docs/PIPE-SHOE-PLAN.md §9',
  KELLOGG_TABLE_B: 'Kellogg 3810 p. 8 Table B, note 1: total allowable at most 30,000 psi',
  WORKBOOK: 'Owner\'s CRF trunnion workbook "Pipe Trunnion Calculation, Rev A": trunnion bending plus axial against Sh, allowable factor 1.5',
  WELD: 'Owner\'s TRN-001 hand calcs VR-01 to VR-03, sections 4 to 7: thin elastic ring on the fillet throat',
  WRC: 'WRC Bulletin 537 through this app\'s WRC calculator (γ 5 row as printed; between γ rows blended linearly, the app\'s rule)',
});

function inputsHtml(c, states) {
  const schedules = trunnionScheduleOptions(c);
  const words = (raw) => {
    const f = asField(raw);
    const v = getPath(c, f.path);
    return isBlank(v) ? '—' : shownValue({ ...f, options: schedules[f.path] ?? f.options }, v);
  };
  const groups = Object.entries(activeTrunnionFields(c));
  const rows = groups.flatMap(([g, fields]) => [`<tr><th colspan="4">${esc(GROUP_TITLES[g])}</th></tr>`,
    ...fields.filter(([path]) => path !== 'design.Sps' || !isBlank(c.design.Sps)).map((f) => `<tr><td>${esc(f[1])}</td><td class="n">${esc(words(f))}</td><td>${esc(f[2])}</td><td>${esc(states[f[0]].text)}</td></tr>`)]);
  return `<h2>1. Inputs</h2>
<table data-role="record-inputs"><tr><th>Input</th><th>Value</th><th>Unit</th><th>Source</th></tr>
${rows.join('\n')}
</table>
<p class="muted">Pad: ${c.pad.on ? 'yes' : 'none'}. Allowable cap at Kellogg's ${KELLOGG_ALLOWABLE_CAP} MPa: ${c.design.cap ? 'on' : 'off'}. Thermal load case: ${c.design.thermal ? 'yes' : 'no'}.</p>
<div data-role="record-sketch">${trunnionSketchSvg(c)}</div>`;
}

function step(n, what, equation, numbers, source) {
  return `<tr><td>${n}</td><td>${esc(what)}</td><td>${esc(equation)}</td><td>${numbers}</td><td>${esc(source)}</td></tr>`;
}

function placeSteps(p, i, k) {
  const f = p.lineLoads;
  return [
    step(`2.${i}a`, `Line loads, ${p.label}`, 'fL = ML/(π r²), fC = MC/(π r²), fA = FA/(2π r)', `r ${fmt(p.r)} mm: fL ${fmt(f.fL, 3)}, fC ${fmt(f.fC, 3)}, fA ${fmt(f.fA, 3)} N/mm`, RECORD_SOURCES.KELLOGG),
    step(`2.${i}b`, `Walls, ${p.label}`, 't = bending wall, T = pressure wall', `t ${fmt(p.t, 3)} mm, T ${fmt(p.T, 3)} mm, R ${fmt(k.R, 3)} mm`, RECORD_SOURCES.KELLOGG),
    step(`2.${i}c`, `Stress along the pipe, ${p.label}`, 'SL = 1.17 (fL + 1.5 fA) √R / t^1.5 + P R / 2T', `${fmt(p.SL)} MPa, ratio ${fmt(p.ratioSL, 3)}`, RECORD_SOURCES.KELLOGG),
    step(`2.${i}d`, `Stress around the pipe, ${p.label}`, 'SC = 1.17 (√(fL² + (1.5 fC)²) + 1.5 fA) √R / t^1.5 + P R / T', `${fmt(p.SC)} MPa, ratio ${fmt(p.ratioSC, 3)}`, RECORD_SOURCES.KELLOGG),
  ];
}

function stepsHtml(run) {
  const { kellogg: k, allowable } = run;
  if (!k.ok) return `<h2>2. Calculation</h2><p data-role="record-not-calculated"><strong>Not calculated:</strong> ${k.reasons.map(esc).join(' ')}</p>`;
  const rows = [
    step('2.0', 'Moments at the pipe surface', 'ML = FL × length + ML typed; MC = FC × length + MC typed', `ML ${fmt(k.moments.ML / 1000, 1)} N·m, MC ${fmt(k.moments.MC / 1000, 1)} N·m, FA ${fmt(k.moments.FA, 1)} N`, RECORD_SOURCES.KELLOGG),
    step('2.1', 'Pipe allowable', `factor × Sh${allowable.capped ? ', held to 206.84 MPa' : ''}`, `${fmt(allowable.raw)} MPa → ${fmt(allowable.value)} MPa`, allowable.capped ? RECORD_SOURCES.KELLOGG_TABLE_B : RECORD_SOURCES.WORKBOOK),
    ...k.places.flatMap((p, i) => placeSteps(p, i + 2, k)),
    step('2.9', 'The trunnion at the pipe', 'S = √(ML² + MC²)/Z + |FA|/A', `Z ${fmt(k.trunnion.Z, 1)} mm³, A ${fmt(k.trunnion.A, 1)} mm²: S ${fmt(k.trunnion.S)} MPa, ratio ${fmt(k.trunnion.ratio, 3)}`, RECORD_SOURCES.WORKBOOK),
  ];
  return `<h2>2. Calculation</h2>
<table data-role="record-steps"><tr><th>Step</th><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>
${rows.join('\n')}
</table>${k.notes.map((n) => `<p class="muted">${esc(n)}</p>`).join('')}`;
}

function verdictHtml(run) {
  const k = run.kellogg;
  if (run.status === 'INPUT_REQUIRED') return `<h2>3. Result</h2><p data-role="record-verdict" class="fail">Input required: ${run.missing.map(esc).join(', ')}.</p>`;
  if (!k.ok) return '<h2>3. Result</h2><p data-role="record-verdict" class="fail">Not calculated.</p>';
  const where = k.worst.place === 'TRUNNION' ? 'the trunnion' : k.places.find((p) => p.id === k.worst.place)?.label;
  return `<h2>3. Result</h2><p data-role="record-verdict" class="${k.pass ? 'pass' : 'fail'}"><strong>${k.pass ? 'Passes' : 'Fails'}</strong> Kellogg and the trunnion check: worst ratio ${fmt(k.worst.ratio, 3)} (${esc(where)}, ${esc(k.worst.stress)}).</p>`;
}

function weldHtml(w) {
  if (!w.asked) return `<h2>4. Weld at the pipe</h2><p class="muted" data-role="record-weld">Not checked: ${w.legOnly ? 'no weld stress limits were' : 'no weld leg was'} entered.</p>`;
  if (!w.ok) return `<h2>4. Weld at the pipe</h2><p class="fail" data-role="record-weld">${w.missing.length ? `Input required: ${w.missing.map(esc).join(', ')}.` : (w.reasons ?? []).map(esc).join(' ')}</p>`;
  const r = w.ring;
  return `<h2>4. Weld at the pipe</h2>
<table data-role="record-weld"><tr><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>
<tr><td>Ring section</td><td>a = s/√2, A = π Dw a, I = π a r³, Z = I/r, J = 2I</td><td>a ${fmt(r.a, 3)} mm, A ${fmt(r.A, 1)} mm², Z ${fmt(r.Z, 1)} mm³</td><td>${esc(RECORD_SOURCES.WELD)}</td></tr>
<tr><td>Stresses</td><td>σ = M/Z + |FA|/A; τ = V/A + |MT| r/J; σeq = √(σ² + 3τ²)</td><td>M ${fmt(w.M / 1000, 1)} N·m, V ${fmt(w.V, 1)} N: σ ${fmt(w.stresses.normal)}, τ ${fmt(w.stresses.shear)}, σeq ${fmt(w.stresses.equivalent)} MPa</td><td>${esc(RECORD_SOURCES.WELD)}</td></tr>
<tr><td>Ratios</td><td>each stress ÷ its typed limit</td><td class="${w.pass ? 'pass' : 'fail'}">σ ${fmt(w.ratios.normal, 3)}, τ ${fmt(w.ratios.shear, 3)}, σeq ${fmt(w.ratios.equivalent, 3)}: ${w.pass ? 'pass' : 'FAIL'}</td><td>Typed limits</td></tr>
</table>`;
}

function wrcHtml(wrc) {
  if (!wrc.ok) return `<h2>5. WRC 537 for the same trunnion</h2><p class="muted" data-role="record-wrc">Does not apply: ${(wrc.reasons ?? []).map((r) => esc(r.text)).join(' ')} Method: ${esc(RECORD_SOURCES.WRC)}.</p>`;
  const g = wrc.governing;
  return `<h2>5. WRC 537 for the same trunnion</h2><p data-role="record-wrc">Governing stress intensity ${fmt(g.stressIntensity, 1)} MPa at ${esc(g.location)}. ${esc(RECORD_SOURCES.WRC)}.</p>`;
}

function suiteHtml(suite) {
  const rows = suite.flatMap((c) => [`<tr><th colspan="6">${esc(c.id)}: ${esc(c.label)}<br><span class="muted">${esc(c.source)}</span></th></tr>`,
    ...c.checks.map((k) => `<tr><td>${esc(k.label)}</td><td class="n">${k.expected}</td><td class="n">${fmt(k.actual, 9)}</td><td class="n">${k.diff.toExponential(2)}</td><td class="n">${k.tolerance}${k.relative ? ' (relative)' : ''} ${esc(k.unit)}</td><td class="${k.pass ? 'pass' : 'fail'}">${k.pass ? 'pass' : 'MISS'}</td></tr>`)]);
  const passed = suite.filter((c) => c.pass).length;
  return `<h2>6. Benchmark cases</h2><p data-role="record-suite-summary">${passed} of ${suite.length} cases pass. Expected values are the sources' own, at their printed precision.</p>
<table data-role="record-suite"><tr><th>Check</th><th>Expected (source)</th><th>This app</th><th>Difference</th><th>Tolerance</th><th></th></tr>
${rows.join('\n')}
</table>`;
}

/** The record for a case. Options: generatedAt (a Date; fixed for a repeatable page), appVersion, joint (the finished comparison of two joints, if any). */
export function buildTrunnionRecordHtml(raw, { generatedAt = new Date(), appVersion = '', joint = null } = {}) {
  const c = normalizeTrunnionCase(raw);
  const run = runTrunnionCase(c);
  const body = [
    `<h1>Pipe trunnion: validation record</h1><div class="muted">${esc(c.title)}</div>${generatedLine(generatedAt, appVersion)}`,
    inputsHtml(c, run.states), stepsHtml(run), verdictHtml(run), weldHtml(run.weld), wrcHtml(run.wrc), suiteHtml(runTrunnionSuite()),
    ...(joint && run.kellogg.ok ? [trunnionJointRecord(joint, c, '7. Shell FE: how much the weld matters')] : []),
    limitationsHtml(TRUNNION_HAND_LIMITS.map(esc)),
    '<div class="sign"><div>Prepared by / date</div><div>Checked by / date</div></div>',
  ];
  return reportDocument(`Pipe trunnion record: ${c.title}`, body.join('\n'), REPORT_STYLE);
}
