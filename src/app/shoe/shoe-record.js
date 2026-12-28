/**
 * Pipe shoe, the per-case validation record (roadmap R5.3, docs/SHOE-RECORD.md criterion S10): a self-contained HTML
 * page to print or save as PDF. In order: the inputs with where each came from, the load cases and the sketch; for
 * each load case every calculation step with its equation, its numbers and its source; the verdict; WRC 537 as a
 * second opinion; the benchmark cases, each expected value against the app's; the limits; the sign-off. The full
 * calculation report stays in shoe-report.js. The same case and date give the same page, byte for byte. Pure: no DOM
 * (the page look is the WRC report's).
 */
import { REPORT_STYLE, generatedLine, limitationsHtml, reportDocument } from '../wrc/wrc-report.js';
import { CASE_KINDS, KELLOGG_TOTAL_LIMIT_MPA, isCustomShoe, normalizeShoeCase, runShoeCase, shoePlates } from './shoe-case.js';
import { FIELDS } from './shoe-fields.js';
import { chosenWords, shoeFieldStates } from './shoe-inputs.js';
import { padOutline } from './shoe-kellogg.js';
import { shoeSketchSvg } from './shoe-sketch.js';
import { runShoeSuite } from './shoe-suite.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const GROUP_TITLES = Object.freeze({ pipe: 'Pipe', pad: 'Pad', design: 'Pressure and allowables', shoe: 'Shoe' });
const KELLOGG = 'Kellogg 3810';

/** Where each source is cited, so every step can name its own. */
export const SHOE_RECORD_SOURCES = Object.freeze({
  WALL: `${KELLOGG} p. 1 ¶2 and pp. 1, 2, 13: t bends (pipe + pad at the shoe, pipe alone at the pad's edge), T carries the pressure; the mill tolerance is also taken off, on the safe side`,
  OUTLINE: `${KELLOGG} pp. 3 and 4, Figs III to V: the attachment as lines, I in length × distance²; Blodgett, Design of Welded Structures 7.4`,
  LINE_LOADS: `${KELLOGG} p. 4 ¶13: f = M·c / I, fA = W / length; the moments are WL × h and WC × h`,
  SL: `${KELLOGG} p. 1 ¶2 and Table A: SL = 1.17 (fL + 1.5 fA) √R / t^1.5 + P R / 2T`,
  SC: `${KELLOGG} Table A: SC = 1.17 (√(fL² + (k fC)²) + 1.5 fA) √R / t^1.5 + P R / T, k = 1.5 (1 for thermal expansion); fL and fC always combined (K3, on the safe side)`,
  ALLOWABLE: `The case's criteria: a × Sc + b × Sh, at most the set's limit (${KELLOGG} Table B note 1: 30,000 psi = ${KELLOGG_TOTAL_LIMIT_MPA} MPa)`,
  WELD: 'Blodgett 7.4, the weld as a line all round the plates: Z = (leg / √2) I / c, A = (leg / √2) × length; S = M / Z + W / A against the shoe material\'s allowable',
  SECTION: 'The shoe\'s own section (the plates\' footprint as an area): S = M / Z + W / A',
  WRC: 'WRC 537, the footprint as one stiff block: a second opinion, never the verdict',
});

const blank = (v) => v === '' || v == null;

function fieldRows(c) {
  const states = shoeFieldStates(c);
  const groups = Object.entries(FIELDS).filter(([g]) => g !== 'pad' || c.pad.on);
  return groups.flatMap(([g, fields]) => [`<tr><th colspan="4">${esc(GROUP_TITLES[g])}</th></tr>`,
    ...fields.filter(([path]) => !(path === 'materials.Sps' && blank(c.materials.Sps)) && !(isCustomShoe(c.shoe) && ['shoe.webLength', 'shoe.gussetLength', 'shoe.plateThickness'].includes(path)))
      .map(([path, label, unit]) => {
        const v = get(c, path);
        const u = unit.startsWith('unit:') ? get(c, unit.slice(5)) : unit;
        return `<tr><td>${esc(label)}</td><td class="n">${blank(v) ? '<span class="fail">Input required</span>' : esc(v)}</td><td>${esc(u)}</td><td>${esc(states[path].text)}</td></tr>`;
      })]);
}

function inputsHtml(c) {
  let plates = [];
  try { plates = shoePlates(c.shoe); } catch { plates = []; }
  const loads = c.cases.map((lc) => `<tr><td>${esc(lc.name)}</td><td>${esc(CASE_KINDS[lc.kind])}</td>${['W', 'WL', 'WC'].map((k) => `<td class="n">${blank(lc[k]) ? '<span class="fail">Input required</span>' : esc(lc[k])}</td>`).join('')}<td class="n">${lc.pressure === '' ? 'design' : esc(lc.pressure)}</td></tr>`);
  return `<h2>1. Inputs</h2>
<table data-role="record-inputs"><tr><th>Input</th><th>Value</th><th>Unit</th><th>Source</th></tr>
${fieldRows(c).join('\n')}
</table>
${chosenWords(c).length ? `<p class="muted" data-role="record-chosen">Chosen from the database: ${chosenWords(c).map(([k, v]) => `${esc(k.toLowerCase())} ${esc(v)}`).join('; ')}.</p>` : ''}
<p class="muted">Pad: ${c.pad.on ? 'yes' : 'none'}. Shoe: ${isCustomShoe(c.shoe) ? 'its own plates' : `arrangement ${esc(c.shoe.type)}`}, ${plates.length} plate${plates.length === 1 ? '' : 's'}. Criteria: ${esc(c.criteria.label)}${c.criteria.example ? ' (an example, not a design basis)' : ''}.</p>
<table data-role="record-loads"><tr><th>Load case</th><th>Kind</th><th>W, kN</th><th>WL, kN</th><th>WC, kN</th><th>Pressure, bar g</th></tr>
${loads.join('\n')}
</table>
<div data-role="record-sketch">${shoeSketchSvg(c)}</div>`;
}

const step = (n, what, equation, numbers, source) => `<tr><td>${n}</td><td>${esc(what)}</td><td>${esc(equation)}</td><td>${numbers}</td><td>${esc(source)}</td></tr>`;
const placeWords = (p) => (p.id === 'SHOE' ? 'at the shoe' : 'at the pad\'s edge');

function outlineStep(n, run) {
  const o = run.outline;
  const pad = run.input.pad.on ? padOutline({ length: Number(run.input.pad.length), width: Number(run.input.pad.width) }) : null;
  const words = (x) => `I_L ${fmt(x.IL, 0)}, I_C ${fmt(x.IC, 0)} mm³, c_L ${fmt(x.cL, 1)}, c_C ${fmt(x.cC, 1)} mm, length ${fmt(x.length, 1)} mm`;
  return step(n, 'Weld outlines as lines', 'I = Σ ∫ u² ds, c = largest distance', `shoe: ${words(o)}${pad ? `; pad: ${words(pad)}` : ''}`, SHOE_RECORD_SOURCES.OUTLINE);
}

function caseSteps(i, x, run) {
  const n = (k) => `2.${i + 1}.${k}`;
  const k = x.kellogg;
  const head = `<tr><th colspan="5">Load case ${i + 1}: ${esc(x.name)} (${esc(CASE_KINDS[x.kind])}), pressure ${esc(x.pressure)} bar g</th></tr>`;
  if (!k.ok) return [head, step(n(1), 'Kellogg', '', `<span class="fail">not calculated: ${k.reasons.map(esc).join(' ')}</span>`, KELLOGG)];
  const places = k.places;
  const w = x.weld;
  return [head,
    step(n(1), 'Walls', 'T = wall − mill − corrosion; t = T + pad − pad mill', places.map((p) => `${placeWords(p)}: t ${fmt(p.t, 3)}, T ${fmt(p.T, 3)} mm`).join('; '), SHOE_RECORD_SOURCES.WALL),
    step(n(2), 'Moments at the pipe', 'ML = WL × h, MC = WC × h', `ML ${fmt(k.moments.ML / 1e6, 3)}, MC ${fmt(k.moments.MC / 1e6, 3)} kN·m`, SHOE_RECORD_SOURCES.LINE_LOADS),
    outlineStep(n(3), run),
    step(n(4), 'Line loads', 'fL = ML c_L / I_L, fC = MC c_C / I_C, fA = W / length', places.map((p) => `${placeWords(p)}: fL ${fmt(p.lineLoads.fL, 3)}, fC ${fmt(p.lineLoads.fC, 3)}, fA ${fmt(p.lineLoads.fA, 3)} N/mm`).join('; '), SHOE_RECORD_SOURCES.LINE_LOADS),
    step(n(5), 'Stress along the pipe', 'SL', places.map((p) => `${placeWords(p)}: ${fmt(p.SL, 2)} MPa, ratio ${fmt(p.ratioSL, 3)}`).join('; '), SHOE_RECORD_SOURCES.SL),
    step(n(6), 'Stress around the pipe', x.kind === 'THERMAL' ? 'SC, k = 1 (thermal)' : 'SC, k = 1.5', places.map((p) => `${placeWords(p)}: ${fmt(p.SC, 2)} MPa, ratio ${fmt(p.ratioSC, 3)}`).join('; '), SHOE_RECORD_SOURCES.SC),
    step(n(7), 'Allowable', 'a × Sc + b × Sh, at most the limit', `${fmt(x.allowable, 2)} MPa`, SHOE_RECORD_SOURCES.ALLOWABLE),
    step(n(8), 'Weld', 'S = M / Z + W / A', `Z_L ${fmt(w.weld.Z_L, 0)}, Z_C ${fmt(w.weld.Z_C, 0)} mm³, A ${fmt(w.weld.A, 0)} mm²: along ${fmt(w.weld.longitudinal, 2)}, around ${fmt(w.weld.circumferential, 2)} MPa`, SHOE_RECORD_SOURCES.WELD),
    step(n(9), 'Shoe section', 'S = M / Z + W / A', `along ${fmt(w.section.longitudinal, 2)}, around ${fmt(w.section.circumferential, 2)} MPa`, SHOE_RECORD_SOURCES.SECTION),
  ];
}

function stepsHtml(run) {
  if (!run.ok) return `<h2>2. Calculation</h2><p data-role="record-not-calculated"><strong>Not calculated:</strong> ${run.problems.map(esc).join(' ')}</p>`;
  return `<h2>2. Calculation</h2>
<table data-role="record-steps"><tr><th>Step</th><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>
${run.cases.flatMap((x, i) => caseSteps(i, x, run)).join('\n')}
</table>`;
}

function verdictHtml(run) {
  if (run.status === 'INPUT_REQUIRED') return `<h2>3. Result</h2><p data-role="record-verdict" class="fail">Input required: ${run.missing.map(esc).join(', ')}.</p>`;
  if (!run.ok) return '<h2>3. Result</h2><p data-role="record-verdict" class="fail">Not calculated.</p>';
  const w = run.worst;
  return `<h2>3. Result</h2><p data-role="record-verdict" class="${run.pass ? 'pass' : 'fail'}"><strong>${run.pass ? 'Passes' : 'Fails'}</strong>: the highest ratio is ${fmt(w.ratio, 3)}, ${esc(w.where)}, in load case ${esc(w.caseName)} (Kellogg, the weld and the shoe section).</p>`;
}

function wrcHtml(run) {
  if (!run.ok) return '';
  const rows = run.cases.map((x) => `<li>${esc(x.name)}: ${x.wrc?.ok ? `stress intensity ${fmt(x.wrc.governing.stressIntensity, 1)} MPa at ${esc(x.wrc.governing.location)}` : 'WRC 537 does not cover this shoe'}</li>`);
  return `<h2>4. WRC 537 for the same shoe</h2><p class="muted" data-role="record-wrc">${esc(SHOE_RECORD_SOURCES.WRC)}.</p><ul>${rows.join('')}</ul>`;
}

function suiteHtml(suite) {
  const rows = suite.flatMap((c) => [`<tr><th colspan="6">${esc(c.id)}: ${esc(c.label)}<br><span class="muted">${esc(c.source)}</span></th></tr>`,
    ...c.checks.map((k) => `<tr><td>${esc(k.label)}</td><td class="n">${k.expected}</td><td class="n">${Number.isFinite(k.actual) ? k.actual.toPrecision(10) : '—'}</td><td class="n">${Number.isFinite(k.diff) ? k.diff.toExponential(2) : '—'}</td><td class="n">${k.tolerance}${k.relative ? ' (relative)' : ''} ${esc(k.unit)}</td><td class="${k.pass ? 'pass' : 'fail'}">${k.pass ? 'pass' : 'MISS'}</td></tr>`)]);
  return `<h2>5. Benchmark cases</h2><p data-role="record-suite-summary">${suite.filter((c) => c.pass).length} of ${suite.length} cases pass. Expected values are the sources' own; the owner's private shoe workbook is not among them. Where the CRF workbook differs from Kellogg 3810 is in docs/SHOE-RECORD.md (X1 to X5).</p>
<table data-role="record-suite"><tr><th>Check</th><th>Expected (source)</th><th>This app</th><th>Difference</th><th>Tolerance</th><th></th></tr>
${rows.join('\n')}
</table>`;
}

export const SHOE_RECORD_LIMITS = Object.freeze([
  'Kellogg\'s line-load method is an empirical screening check of the pipe wall; the shell FE on the tab is a cross-check and never changes a number here.',
  'No published worked example of a pipe shoe with a stress result has been found: the benchmark cases check the arithmetic of the published equations and one public workbook.',
  'Kellogg takes off corrosion only; the app also takes off the mill tolerance, on the safe side.',
]);

/** The record for a case. Options: generatedAt (a Date; fixed for a repeatable page), appVersion. */
export function buildShoeRecordHtml(raw, { generatedAt = new Date(), appVersion = '' } = {}) {
  const c = normalizeShoeCase(raw);
  const run = runShoeCase(c);
  const body = [
    `<h1>Pipe shoe: validation record</h1><div class="muted">${esc(c.title)}</div>${generatedLine(generatedAt, appVersion)}`,
    inputsHtml(c), stepsHtml(run), verdictHtml(run), wrcHtml(run), suiteHtml(runShoeSuite()),
    limitationsHtml(SHOE_RECORD_LIMITS.map(esc)),
    '<div class="sign"><div>Prepared by / date</div><div>Checked by / date</div></div>',
  ];
  return reportDocument(`Pipe shoe record: ${c.title}`, body.join('\n'), REPORT_STYLE);
}
