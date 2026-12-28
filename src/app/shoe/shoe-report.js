/**
 * Decision 25, batch 6c: the pipe-shoe calculation report, a self-contained HTML page to print or save.
 *
 * It holds every number the calculator shows (SHOE-B6-AC2), each with its method label: the inputs, the criteria,
 * the load cases and their results, and for every load case the Kellogg local stresses, the weld and shoe-section
 * check and the WRC 537 second opinion; then the allowable loads, and the supports and sizes when the case has them.
 * PR 3 of the workbook's retirement: the title block (calculation no., revision, date, project, prepared, checked,
 * approved) at the top, and where the inputs came from when they were filled from the database, with what has
 * changed since; the sign-off carries the names given.
 * Numbers are formatted as on the screen. Pure: no DOM (the page look is the WRC report's, wrc-report.js).
 */
import { CASE_KINDS, PLATE_FACES, REPORT_FIELDS, allowableFor, isCapped, isCustomShoe, normalizeShoeCase, runShoeCase, shoePlates, sourceChanges } from './shoe-case.js';
import { showValue, sourceLabel } from './shoe-fields.js';
import { shoeFieldStates } from './shoe-inputs.js';
import { shoeLimits } from './shoe-limits.js';
import { SHOE_TYPES } from './shoe-model.js';
import { caseForSize, ignoredForSize, runSizes, sizeFactor, sizeLoads, sizeSettings } from './shoe-sizes.js';
import { runSupports } from './shoe-supports.js';
import { REPORT_STYLE, generatedLine, limitationsHtml, reportDocument } from '../wrc/wrc-report.js';
import { BENCHMARK_TEXT, KELLOGG_LABEL, LIMITS_LABEL, WELD_LABEL, WRC_LABEL } from './shoe-labels.js';

export { BENCHMARK_TEXT, KELLOGG_LABEL, LIMITS_LABEL, WELD_LABEL, WRC_LABEL };

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
/** A number as the screen shows it. */
export const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const verdict = (ratio) => `<span class="${ratio <= 1 ? 'pass' : 'fail'}">${fmt(ratio, 2)} ${ratio <= 1 ? 'pass' : 'FAIL'}</span>`;
const row = (cells) => `<tr>${cells.map((c) => `<td${typeof c === 'number' ? ' class="n"' : ''}>${typeof c === 'number' ? fmt(c, 2) : c}</td>`).join('')}</tr>`;
const inputRow = (label, value, unit) => `<tr><td>${esc(label)}</td><td class="n">${esc(value)}</td><td>${esc(unit)}</td></tr>`;
const blank = (v) => v === '' || v === null || v === undefined;
/** Where the allowables came from: the database, the example, or typed by the user. */
function allowablesHtml(c) {
  const states = shoeFieldStates(c);
  const said = [['Sc', 'Sc'], ['Sh', 'Sh'], ['shoeS', 'shoe material'], ['Sps', 'S_PS']].filter(([key]) => !blank(c.materials[key])).map(([key, words]) => `${words}: ${states[`materials.${key}`].text.replace(/^Source: /u, '')}`);
  return said.length ? `<p class="muted" data-role="report-allowables">Where the allowables came from: ${esc(said.join('; '))}.</p>` : '';
}
const millText = (m) => `${m.value} ${m.unit}`;

/** The title block: only the fields given. */
function titleBlockHtml(c) {
  const given = Object.entries(REPORT_FIELDS).filter(([k]) => c.report[k].trim() !== '');
  if (!given.length) return '';
  return `<table data-role="report-titleblock">${given.map(([k, l]) => `<tr><th>${esc(l)}</th><td>${esc(c.report[k])}</td></tr>`).join('')}</table>`;
}

/** The sign-off, with the names given in the title block. */
function signHtml(c) {
  const cell = (k, words) => `<div>${esc(words)}${c.report[k].trim() ? `: ${esc(c.report[k])}` : ''} / date</div>`;
  return `<div class="sign">${cell('preparedBy', 'Prepared by')}${cell('checkedBy', 'Checked by')}${c.report.approvedBy.trim() ? cell('approvedBy', 'Approved by') : ''}</div>`;
}

/** Where the inputs came from, when they were filled from the database, and what has changed since. */
function sourceHtml(c) {
  const src = c.source;
  if (!src) return '';
  const changes = sourceChanges(c);
  const isChanged = (path) => changes.some((x) => x.path === path || x.path.startsWith(`${path}.`));
  const rows = Object.entries(src.sources).filter(([path]) => path !== 'cases').map(([path, from]) => `<tr${isChanged(path) ? ' class="gov"' : ''}><td>${esc(sourceLabel(path))}</td><td>${esc(from)}</td><td>${isChanged(path) ? 'changed since' : 'as filled'}</td></tr>`);
  if (src.sources.cases) rows.push(`<tr><td>Load cases</td><td>${esc(src.sources.cases)}</td><td></td></tr>`);
  return `<h2>Where the inputs came from</h2><div class="muted" data-role="report-source">From the database: ${esc(src.label)}. ${changes.length ? `Changed since: ${changes.map((x) => `${esc(sourceLabel(x.path))} ${esc(showValue(x.was))} → ${esc(showValue(x.now))}`).join('; ')}.` : 'Nothing changed since.'}</div>
<table data-role="report-sources"><tr><th>Input</th><th>Source</th><th></th></tr>
${rows.join('\n')}
</table>${src.notes.length ? `<ul>${src.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
}

function inputsHtml(c) {
  const shoe = isCustomShoe(c.shoe)
    ? `${inputRow('Shoe', 'its own plates (edited on the plan view)', '')}`
    : `${inputRow('Arrangement', `${c.shoe.type}: ${SHOE_TYPES[c.shoe.type]}`, '')}
${inputRow('Web length L1 (along the pipe)', c.shoe.webLength, 'mm')}
${inputRow('Gusset length L2 (around the pipe)', c.shoe.gussetLength, 'mm')}
${inputRow('Plate thickness', c.shoe.plateThickness, 'mm')}`;
  const plates = shoePlates(c.shoe);
  return `<h2>Inputs</h2>
<table data-role="report-inputs"><tr><th>Item</th><th class="n">Value</th><th>Unit</th></tr>
${inputRow('Pipe outside diameter', c.pipe.outsideDiameter, 'mm')}
${inputRow('Pipe wall (nominal)', c.pipe.wall, 'mm')}
${inputRow('Corrosion allowance', c.pipe.corrosionAllowance, 'mm')}
${inputRow('Pipe mill tolerance', millText(c.pipe.millTolerance), '')}
${c.pad.on ? `${inputRow('Pad width (around the pipe)', c.pad.width, 'mm')}
${inputRow('Pad length (along the pipe)', c.pad.length, 'mm')}
${inputRow('Pad thickness (nominal)', c.pad.thickness, 'mm')}
${inputRow('Pad mill tolerance', millText(c.pad.millTolerance), '')}` : inputRow('Pad', 'none', '')}
${inputRow('Design pressure', c.pressure, 'bar g')}
${inputRow('Sc, pipe cold allowable', c.materials.Sc, 'MPa')}
${inputRow('Sh, pipe hot allowable', c.materials.Sh, 'MPa')}
${inputRow('Shoe material hot allowable', c.materials.shoeS, 'MPa')}${blank(c.materials.Sps) ? '' : `\n${inputRow('Secondary limit S_PS of the pipe', c.materials.Sps, 'MPa')}`}
${shoe}
${inputRow('Height to the load line', c.shoe.height, 'mm')}
${inputRow('Fillet weld leg', c.shoe.weldLeg, 'mm')}
</table>
${allowablesHtml(c)}
<h3>Plates</h3>
<table data-role="report-plates"><tr><th>Plate</th><th>Kind</th><th class="n">x, mm</th><th class="n">y, mm</th><th class="n">Length, mm</th><th class="n">Thickness, mm</th><th>Weld lines</th></tr>
${plates.map((p) => row([esc(p.id), p.kind === 'gusset' ? 'Gusset (around the pipe)' : 'Web (along the pipe)', p.x, p.y, p.length, p.thickness, esc(PLATE_FACES[p.faces] ?? PLATE_FACES.line)])).join('\n')}
</table>
<div class="muted">x is along the pipe and y around it, to each plate's centre.</div>`;
}

function criteriaHtml(c) {
  return `<h2>Criteria</h2>
<div${c.criteria.example ? ' class="fail"' : ''}>${esc(c.criteria.label)}${c.criteria.example ? ': these multipliers are an example, not a design basis.' : '.'} Allowable = a × Sc + b × Sh${Number(c.criteria.cap) > 0 ? `, at most ${fmt(Number(c.criteria.cap), 1)} MPa (Kellogg 3810, Table B note 1: no total allowable above 30,000 psi)` : ''}.</div>
<table data-role="report-criteria"><tr><th>Kind of load case</th><th class="n">a</th><th class="n">b</th><th class="n">Allowable, MPa</th></tr>
${Object.entries(CASE_KINDS).map(([kind, label]) => {
    const r = c.criteria.rules[kind];
    return row([esc(label), esc(r.a), esc(r.b), `${fmt(allowableFor(kind, c.criteria, c.materials), 1)}${isCapped(kind, c.criteria, c.materials) ? ' (the limit)' : ''}`]);
  }).join('\n')}
</table>`;
}

function loadCasesHtml(c) {
  return `<h2>Load cases at the shoe</h2>
<table data-role="report-loads"><tr><th>Load case</th><th>Kind</th><th class="n">W, kN</th><th class="n">WL, kN</th><th class="n">WC, kN</th><th class="n">Pressure, bar</th></tr>
${c.cases.map((lc) => row([esc(lc.name), esc(CASE_KINDS[lc.kind]), esc(lc.W), esc(lc.WL), esc(lc.WC), lc.pressure === '' ? `design (${esc(c.pressure)})` : esc(lc.pressure)])).join('\n')}
</table>
<div class="muted">W pushes the shoe into the pipe; WL is the axial (stop) load and WC the lateral (guide) load, both at the load line: their moments at the pipe are WL × height and WC × height.</div>`;
}

function summaryHtml(result) {
  return `<h2>Results</h2>
<table data-role="report-summary"><tr><th>Load case</th><th>Kind</th><th class="n">Allowable, MPa</th><th>Worst</th><th>Ratio</th><th>WRC 537</th></tr>
${result.cases.map((x) => `<tr${x === result.cases.find((y) => y.name === result.worst.caseName) ? ' class="gov"' : ''}><td>${esc(x.name)}</td><td>${esc(CASE_KINDS[x.kind])}</td><td class="n">${fmt(x.allowable, 1)}</td><td>${esc(x.worst.where)}</td><td>${verdict(x.worst.ratio)}</td><td>${x.wrc.ok ? `${fmt(x.wrc.governing.stressIntensity, 1)} MPa` : 'refused'}</td></tr>`).join('\n')}
</table>`;
}

function caseHtml(x, shoeS) {
  const k = x.kellogg;
  const kellogg = k.ok
    ? `<table data-role="report-kellogg"><tr><th>Place</th><th class="n">t, mm</th><th class="n">T, mm</th><th class="n">fL</th><th class="n">fC</th><th class="n">fA</th><th class="n">SL, MPa</th><th class="n">SC, MPa</th><th>SL ratio</th><th>SC ratio</th></tr>
${k.places.map((p) => `<tr><td>${esc(p.label)}</td><td class="n">${fmt(p.t, 2)}</td><td class="n">${fmt(p.T, 2)}</td><td class="n">${fmt(p.lineLoads.fL, 1)}</td><td class="n">${fmt(p.lineLoads.fC, 1)}</td><td class="n">${fmt(p.lineLoads.fA, 1)}</td><td class="n">${fmt(p.SL, 1)}</td><td class="n">${fmt(p.SC, 1)}</td><td>${verdict(p.ratioSL)}</td><td>${verdict(p.ratioSC)}</td></tr>`).join('\n')}
</table>
<div class="muted">Line loads in N/mm. ML = WL × height = ${fmt(k.moments.ML / 1e6, 2)} kN·m, MC = ${fmt(k.moments.MC / 1e6, 2)} kN·m. Allowable ${fmt(x.allowable, 1)} MPa${x.kind === 'THERMAL' ? '; thermal case: fL and fC combined without the 1.5' : ''}. SL = 1.17 (fL + 1.5 fA) √R / t^1.5 + PR / 2T; SC = 1.17 (√(fL² + (k fC)²) + 1.5 fA) √R / t^1.5 + PR / T, t the wall that bends and T the pipe's own wall (Kellogg 3810).</div>`
    : `<ul>${k.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
  const part = (name, p) => `<tr><td>${name}</td><td class="n">${fmt(p.Z_L, 0)}</td><td class="n">${fmt(p.Z_C, 0)}</td><td class="n">${fmt(p.A, 0)}</td><td class="n">${fmt(p.SL, 1)}</td><td class="n">${fmt(p.SC, 1)}</td><td class="n">${fmt(p.SA, 1)}</td><td>${verdict(p.longitudinal / shoeS)}</td><td>${verdict(p.circumferential / shoeS)}</td><td class="n">${fmt(p.maxWL / 1000, 1)}</td><td class="n">${fmt(p.maxWC / 1000, 1)}</td></tr>`;
  const wrc = x.wrc.ok
    ? `<p>Governing stress intensity ${fmt(x.wrc.governing.stressIntensity, 1)} MPa at ${esc(x.wrc.governing.location)}${x.wrc.codeCheck ? `; code check against Sh: ${verdict(x.wrc.codeCheck.worst.ratio)}` : ''}.</p>`
    : `<p>WRC 537 does not cover this shoe:</p><ul>${x.wrc.reasons.map((r) => `<li>${esc(r.text ?? r)}</li>`).join('')}</ul><p class="muted">Kellogg and the weld check above still apply.</p>`;
  return `<h3>Load case "${esc(x.name)}": ${esc(CASE_KINDS[x.kind])}, ${fmt(x.pressure, 1)} bar</h3>
<h4>Local stress in the pipe</h4><div class="muted">${esc(KELLOGG_LABEL)}</div>
${kellogg}
<h4>Weld and shoe section</h4><div class="muted">${esc(WELD_LABEL)}</div>
<table data-role="report-weld"><tr><th></th><th class="n">Z along, mm³</th><th class="n">Z around, mm³</th><th class="n">A, mm²</th><th class="n">SL</th><th class="n">SC</th><th class="n">SA</th><th>SL + SA</th><th>SC + SA</th><th class="n">Max WL, kN</th><th class="n">Max WC, kN</th></tr>
${part('Weld', x.weld.weld)}
${part('Shoe section', x.weld.section)}
</table>
<div class="muted">Stresses in MPa against the shoe material's allowable, ${fmt(shoeS, 1)} MPa. Max WL and WC keep this case's W and the other horizontal load.</div>
<h4>WRC 537</h4><div class="muted">${esc(WRC_LABEL)}</div>
${wrc}`;
}

function limitsHtml(c) {
  const limits = shoeLimits(c);
  if (!limits.ok) return '';
  const value = (l) => ({ OK: fmt(l.value, 1), NO_LIMIT: 'over 1 000 000', OTHERS_FAIL: 'fails anyway' }[l.status]);
  const factor = (x) => ({ OK: `× ${fmt(x.factor, 3)}`, NO_LIMIT: 'over × 1 000 000', NO_LOADS: 'no loads', PRESSURE_FAILS: 'the pressure alone fails' }[x.status]);
  return `<h2>Allowable loads</h2><div class="muted">${esc(LIMITS_LABEL)}. Factor: how many times the case's loads, all together, can be multiplied before the worst ratio reaches 1. Max W, WL, WC: the largest size of that load with the other two as they are.</div>
<table data-role="report-limits"><tr><th>Load case</th><th>Factor</th><th>Governs</th><th class="n">Max W, kN</th><th class="n">Max WL, kN</th><th class="n">Max WC, kN</th></tr>
${limits.cases.map((x) => `<tr><td>${esc(x.name)}</td><td>${factor(x)}</td><td>${esc(x.governing.where)}</td>${['W', 'WL', 'WC'].map((k) => `<td class="n">${value(x.limits[k])}</td>`).join('')}</tr>`).join('\n')}
</table>`;
}

const ratioCell = (x) => (x === null ? '<td></td>' : `<td>${verdict(x)}</td>`);

function supportsHtml(c) {
  if (!c.supports.length) return '';
  const r = runSupports(c);
  return `<h2>Supports</h2><div class="muted">Each support is this shoe with that support's load cases: Kellogg, the weld and the shoe section (not WRC 537). ${r.count} supports: ${r.passing} pass, ${r.failing} fail${r.blocked ? `, ${r.blocked} not checked` : ''}.</div>
<table data-role="report-supports"><tr><th>Support</th><th class="n">Cases</th><th>Kellogg</th><th>Weld</th><th>Section</th><th>Governs</th></tr>
${r.supports.map((x) => (x.ok
    ? `<tr${x.pass ? '' : ' class="gov"'}><td>${esc(x.tag)}</td><td class="n">${x.cases}</td>${ratioCell(x.byCheck.Kellogg)}${ratioCell(x.byCheck.Weld)}${ratioCell(x.byCheck['Shoe section'])}<td>${esc(x.worst.where)}, "${esc(x.worst.caseName)}"</td></tr>`
    : `<tr class="gov"><td>${esc(x.tag)}</td><td class="n">${x.cases}</td><td colspan="4">Not checked: ${esc(x.problems[0])}</td></tr>`)).join('\n')}
</table>
${c.supports.map((s) => `<h4>Support "${esc(s.tag)}": loads</h4><table data-role="report-support-loads"><tr><th>Load case</th><th>Kind</th><th class="n">W, kN</th><th class="n">WL, kN</th><th class="n">WC, kN</th><th class="n">Pressure, bar</th></tr>
${s.cases.map((lc) => row([esc(lc.name), esc(CASE_KINDS[lc.kind]), esc(lc.W), esc(lc.WL), esc(lc.WC), lc.pressure === '' ? 'design' : esc(lc.pressure)])).join('\n')}</table>`).join('\n')}`;
}

function sizesHtml(c, withFactor) {
  if (!c.sizes.length) return '';
  const r = runSizes(c);
  const ignored = [...new Set(c.sizes.flatMap((s) => ignoredForSize(c.shoe, s)))];
  const set = (s) => sizeSettings(s).map(([label, value]) => `${label} ${value}`).join(', ');
  const withLoads = c.sizes.some((s) => sizeLoads(s) !== '');
  return `<h2>Pipe sizes</h2><div class="muted">Each size is this shoe with the row's dimensions put in (a blank keeps the shoe's own), checked with the load cases above: Kellogg, the weld and the shoe section (not WRC 537). ${r.count} sizes: ${r.passing} pass, ${r.failing} fail${r.blocked ? `, ${r.blocked} not checked` : ''}.${ignored.length ? ` The shoe is its own plates, so the table's ${esc(ignored.join(', '))} do nothing.` : ''}</div>
<table data-role="report-sizes"><tr><th>Size</th><th class="n">OD, mm</th><th class="n">Wall, mm</th>${withLoads ? '<th>W / WL / WC, kN</th>' : ''}<th>Kellogg</th><th>Weld</th><th>Section</th><th>Governs</th>${withFactor ? '<th>Load factor</th>' : ''}<th>Dimensions set</th></tr>
${r.sizes.map((x) => {
    const sized = caseForSize(c, x.size);
    const dims = `<td class="n">${fmt(Number(sized.pipe.outsideDiameter), 2)}</td><td class="n">${fmt(Number(sized.pipe.wall), 2)}</td>${withLoads ? `<td>${sizeLoads(x.size) || 'the shoe\'s'}</td>` : ''}`;
    let factor = '';
    if (withFactor) {
      const f = sizeFactor(c, x.size);
      factor = `<td>${f.factor === null ? 'no loads' : (f.factor === Infinity ? 'no limit' : `× ${fmt(f.factor, 3)} ${esc(f.caseName)}`)}</td>`;
    }
    if (!x.ok) return `<tr class="gov"><td>${esc(x.label)}</td>${dims}<td colspan="4">Not checked: ${esc(x.problems[0])}</td>${factor}<td>${esc(set(x.size))}</td></tr>`;
    return `<tr${x.pass ? '' : ' class="gov"'}><td>${esc(x.label)}</td>${dims}${ratioCell(x.byCheck.Kellogg)}${ratioCell(x.byCheck.Weld)}${ratioCell(x.byCheck['Shoe section'])}<td>${esc(x.worst.where)}, "${esc(x.worst.caseName)}"</td>${factor}<td>${esc(set(x.size))}</td></tr>`;
  }).join('\n')}
</table>`;
}

const LIMITATIONS = [
  'Kellogg\'s line-load method: the shoe\'s welds are treated as lines on the pipe; the pipe\'s own stresses from the piping analysis are not added here.',
  'The weld and section check uses elastic section properties of the weld lines and the plates; it does not check plate buckling or the base plate.',
  'WRC 537 treats the shoe\'s footprint as one stiff rectangular block; it is shown as a second opinion and does not decide the verdict.',
  'Units are fixed: lengths in mm, loads in kN, pressure in bar (gauge), stresses in MPa.',
];

/**
 * The report page for a shoe case. Options: generatedAt, appVersion, sizeFactors (include each size's load factor,
 * as the screen does when asked). Returns the HTML, or a page that lists the input problems.
 */
export function buildShoeReportHtml(raw, { generatedAt = new Date(), appVersion = '', sizeFactors = false } = {}) {
  const c = normalizeShoeCase(raw);
  const result = runShoeCase(c);
  const title = `Pipe shoe: ${c.title || 'calculation'}`;
  if (!result.ok) {
    return reportDocument(title, `<h1>${esc(title)}</h1>${titleBlockHtml(c)}${generatedLine(generatedAt, appVersion)}
<div class="tier fail">Not checked: fix the inputs.</div><ul>${result.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`, REPORT_STYLE);
  }
  const w = result.worst;
  const content = `<h1>${esc(title)}</h1>
${titleBlockHtml(c)}
${generatedLine(generatedAt, appVersion)}
<div class="tier" data-role="report-verdict"><span class="${result.pass ? 'pass' : 'fail'}">${result.pass ? 'PASS' : 'FAIL'}</span>: worst ${fmt(w.ratio, 2)} of the allowable, ${esc(w.where)}, case "${esc(w.caseName)}". The verdict is Kellogg, the weld and the shoe section; WRC 537 is a second opinion.</div>
${sourceHtml(c)}
${inputsHtml(c)}
${criteriaHtml(c)}
${loadCasesHtml(c)}
${summaryHtml(result)}
${result.cases.map((x) => caseHtml(x, Number(c.materials.shoeS))).join('\n')}
${limitsHtml(c)}
${supportsHtml(c)}
${sizesHtml(c, sizeFactors)}
<h2>Methods and benchmarks</h2>
<ul><li>${esc(KELLOGG_LABEL)}.</li><li>${esc(WELD_LABEL)}.</li><li>${esc(WRC_LABEL)}.</li><li>${esc(BENCHMARK_TEXT)}</li></ul>
${limitationsHtml(LIMITATIONS.map(esc))}
${signHtml(c)}`;
  return reportDocument(title, content, REPORT_STYLE);
}
