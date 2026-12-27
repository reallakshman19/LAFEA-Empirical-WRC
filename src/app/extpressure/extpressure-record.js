/**
 * Pipe under external pressure, the calculation record: a self-contained HTML page to print or save. In order: the
 * inputs with where each came from and the sketch; the classical theory; the UG-28 check; the stayed plate and the cone
 * junction when they have been used (their inputs are not still the starting example's); the limits; the sign-off. Each
 * step has its equation, its numbers and its source. The shell FE is not in it. The same case and date give the same
 * page, byte for byte. Pure: no DOM (the page look is the WRC report's).
 */
import { REPORT_STYLE, generatedLine, limitationsHtml, reportDocument } from '../wrc/wrc-report.js';
import { asField, esc, getPath, isBlank, shownValue } from '../ui-kit/fields.js';
import { effectiveWall, extPressureScheduleOptions, normalizeExtPressureCase, runExtPressureCase } from './extpressure-case.js';
import { EXT_PRESSURE_FIELDS } from './extpressure-fields.js';
import { AS_TYPED, metresWarnings } from './metres-check.js';
import { extPressureSketchSvg } from './extpressure-sketch.js';
import { UG28_LIMIT_NOTES, runUg28Case, ug28Fields } from './ug28-case.js';
import { STAYS_DEFAULTS, STAYS_FIELDS, STAYS_LIMITS, runStayedPlate } from './stayed-plate-case.js';
import { CONE_DEFAULTS, CONE_FIELDS, CONE_LIMITS, runConeJunction } from './cone-junction-case.js';

const fmt = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const sci = (v) => (Number.isFinite(v) ? v.toExponential(3) : '—');
const whole = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString('en') : '—');

/** Where each step comes from. */
export const EXT_PRESSURE_RECORD_SOURCES = Object.freeze({
  WALL: 'Wall used: the nominal wall less the mill tolerance and the corrosion allowance',
  BRESSE: 'Bresse, long tube (ring theory); docs/EXTERNAL-PRESSURE.md',
  DONNELL: 'Donnell\'s equation, simply supported ends: Batdorf, NACA TN 1341, 1947',
  UG28: 'ASME VIII-1 UG-28(c)(1)',
  HEAD: 'ASME VIII-1 UG-28(d), UG-33',
  STAYS: 'ASME VIII-1 UG-47(a)',
  STAY: 'ASME VIII-1 UG-50',
  CONE: 'ASME VIII-1 Appendix 1-8',
});
const S = EXT_PRESSURE_RECORD_SOURCES;

const step = (n, what, equation, numbers, source) => `<tr><td>${n}</td><td>${esc(what)}</td><td>${esc(equation)}</td><td>${esc(numbers)}</td><td>${esc(source)}</td></tr>`;
const steps = (role, rows) => `<table data-role="${role}"><tr><th>Step</th><th>What</th><th>Equation</th><th>Numbers</th><th>Source</th></tr>
${rows.join('\n')}
</table>`;
const verdict = (role, ok, text) => `<p data-role="${role}" class="${ok ? 'pass' : 'fail'}">${esc(text)}</p>`;
const stopped = (role, problems) => `<p data-role="${role}" class="fail"><strong>Not calculated:</strong> ${esc(problems.join(' '))}</p>`;

/** The lengths of one part that look typed in metres (metres-check.js); `results` when the part shows any. */
const metres = (part, warnings, results) => (warnings.length ? `\n<p class="fail" data-role="record-${part}-metres"><strong>${warnings.map(esc).join('<br>')}</strong>${results ? ` ${AS_TYPED}` : ''}</p>` : '');

function inputTable(c, states, groups) {
  const schedules = extPressureScheduleOptions(c);
  const words = (raw) => {
    const f = asField(raw);
    const v = getPath(c, f.path);
    return isBlank(v) ? '—' : shownValue({ ...f, options: schedules[f.path] ?? f.options }, v);
  };
  const rows = groups.flatMap(([title, fields]) => [`<tr><th colspan="4">${esc(title)}</th></tr>`,
    ...fields.map((f) => `<tr><td>${esc(f[1])}</td><td class="n">${esc(words(f))}</td><td>${esc(f[2])}</td><td>${esc(states[f[0]].text)}</td></tr>`)]);
  return `<tr><th>Input</th><th>Value</th><th>Unit</th><th>Source</th></tr>\n${rows.join('\n')}`;
}

function inputsHtml(c, { states, warning, ok }) {
  return `<h2>1. Inputs</h2>
<table data-role="record-inputs">${inputTable(c, states, [['Pipe', EXT_PRESSURE_FIELDS.pipe], ['Rings and ends', EXT_PRESSURE_FIELDS.rings], ['Material', EXT_PRESSURE_FIELDS.material], ['UG-28 code check', ug28Fields(c)]])}
</table>${warning ? `\n<p class="fail" data-role="record-size-warning"><strong>${esc(warning)}</strong></p>` : ''}${metres('pipe', metresWarnings(c).pipe, ok)}
<p class="muted">${c.rings.endLoad ? 'Closed ends: the end thrust is carried along the pipe (hydrostatic).' : 'Pressure on the wall only (lateral).'}</p>
<div data-role="record-sketch">${extPressureSketchSvg(c)}</div>`;
}

function theoryHtml(run) {
  const head = '<h2>2. Classical buckling theory</h2>';
  if (!run.ok) return head + stopped('record-theory-stopped', run.problems);
  const { spec, bresse, donnell, case: c } = run;
  return `${head}<p class="muted">The pressure at which a perfect, elastic pipe buckles: not an allowable.</p>
${steps('record-theory', [
    step('2.1', 'Wall used', 't = T(1 − mill/100) − corrosion', `t ${fmt(effectiveWall(c))} mm; mean radius Rm = (OD − t)/2 = ${fmt(spec.Rm, 2)} mm`, S.WALL),
    step('2.2', 'Long tube', 'p = E t³ / [4(1 − ν²) Rm³]', `${fmt(bresse)} MPa, 2 lobes`, S.BRESSE),
    step('2.3', 'Between the rings', spec.endLoad ? 'p = [D(n² + λ²)² / Rm³ + E t λ⁴ / (Rm (n² + λ²)²)] / (n² + λ²/2), λ = π Rm / L, D = E t³ / 12(1 − ν²), the lowest over n' : 'p = [D(n² + λ²)² / Rm³ + E t λ⁴ / (Rm (n² + λ²)²)] / n², λ = π Rm / L, D = E t³ / 12(1 − ν²), the lowest over n', `${fmt(donnell.p)} MPa, ${donnell.n} lobes`, S.DONNELL),
  ])}`;
}

function ug28Part(part, what, P, n, warning = '', lengths = []) {
  const shell = what === 'shell';
  const title = `<h3>${shell ? 'The pipe between the rings' : 'The head or sphere'}</h3>${warning ? `<p class="fail" data-role="record-head-size-warning"><strong>${esc(warning)}</strong></p>` : ''}${metres(what, lengths, !part.error)}`;
  if (part.error) return title + stopped(`record-ug28-${what}-stopped`, [part.error]);
  const source = shell ? S.UG28 : S.HEAD;
  const ratio = shell ? fmt(part.doT, 2) : fmt(part.roT, 2);
  const rows = [
    step(`${n}.1`, 'Proportions', shell ? 'Do/t, L/Do' : 'Ro/t', shell ? `${ratio}, ${fmt(part.lOverDo)}${part.lOverDoUsed !== part.lOverDo ? ` (${fmt(part.lOverDoUsed)} used)` : ''}` : ratio, source),
    step(`${n}.2`, 'Factor A', shell ? 'A from Do/t and L/Do' : 'A = 0.125 / (Ro/t)', sci(part.A), shell ? part.source : source),
  ];
  if (part.needsB) return `${title}${steps(`record-ug28-${what}`, rows)}${stopped(`record-ug28-${what}-stopped`, [`Input required: factor B at A = ${sci(part.A)}.`])}`;
  rows.push(part.elastic
    ? step(`${n}.3`, 'Left of the material line', 'the elastic rule, B not used', `E ${whole(part.E)} MPa`, source)
    : step(`${n}.3`, 'Factor B', 'B from A and the temperature, or typed', `${fmt(part.B, 2)} MPa`, 'As the inputs say'));
  const equation = shell ? (part.elastic ? 'Pa = 2 A E / 3(Do/t)' : 'Pa = 4 B / 3(Do/t)') : (part.elastic ? 'Pa = 0.0625 E / (Ro/t)²' : 'Pa = B / (Ro/t)');
  rows.push(step(`${n}.4`, 'Allowable external pressure', equation, `${fmt(part.Pa, 4)} MPa`, source));
  const ok = part.Pa >= P;
  const notes = (part.notes ?? []).length ? `<p class="muted">${esc(part.notes.join(' '))}</p>` : '';
  return `${title}${steps(`record-ug28-${what}`, rows)}${notes}${P > 0
    ? verdict(`record-ug28-${what}-verdict`, ok, `Pa ${fmt(part.Pa, 4)} MPa ${ok ? 'is at least' : 'is below'} P ${fmt(P, 4)} MPa: ${ok ? 'acceptable' : 'not acceptable'} by UG-28.`)
    : stopped(`record-ug28-${what}-verdict`, ['Input required: design external pressure P.'])}`;
}

function ug28Html(c) {
  const u = runUg28Case(c);
  const head = '<h2>3. ASME VIII-1 UG-28, the chart method</h2>';
  if (!u.ok) return head + stopped('record-ug28-stopped', u.problems);
  return head + ug28Part(u.shell, 'shell', u.P, '3.1') + (u.head ? ug28Part(u.head, 'head', u.P, '3.2', u.headWarning, metresWarnings(c).head) : '');
}

/** A check with its own inputs belongs in the record once one of them is no longer the starting example's. */
const used = (values, defaults) => Object.keys(defaults).some((key) => String(values[key]) !== String(defaults[key]));
const notUsed = (role, title) => `<h2>${title}</h2><p class="muted" data-role="${role}">Not part of this record: its inputs are still the starting example's.</p>`;

function staysHtml(c, states) {
  const title = '4. Stayed flat plate';
  if (!used(c.stays, STAYS_DEFAULTS)) return notUsed('record-stays-unused', title);
  const r = runStayedPlate(c);
  const inputs = `<h2>${title}</h2><table data-role="record-stays-inputs">${inputTable(c, states, [['Stayed plate', STAYS_FIELDS]])}\n</table>${metres('stays', metresWarnings(c).stays, r.ok)}`;
  if (!r.ok) return inputs + stopped('record-stays-stopped', r.problems);
  return `${inputs}${steps('record-stays', [
    step('4.1', 'Plate wall needed', 't = p √(P / S C)', `${fmt(r.tRequired)} mm`, S.STAYS),
    step('4.2', 'Largest pitch for this plate', 'p = t √(S C / P)', `${fmt(r.pMax, 2)} mm`, S.STAYS),
    step('4.3', 'Load on one stay', 'P × h × v', `${whole(r.load)} N`, S.STAY),
    step('4.4', 'Stress in the stay', 'load / (π d² / 4)', `${fmt(r.stress, 2)} MPa`, S.STAY),
  ])}${verdict('record-stays-plate', r.plateOk, `Plate: ${fmt(r.t)} mm ${r.plateOk ? 'is at least' : 'is below'} the ${fmt(r.tRequired)} mm needed.`)}${verdict('record-stays-stay', r.stayOk, `Stay: ${fmt(r.stress, 2)} MPa ${r.stayOk ? 'is within' : 'is above'} its allowable ${fmt(r.Sstay, 2)} MPa.`)}`;
}

function coneEnd(e, n) {
  const large = e.end === 'large';
  const [R, arm, f, D, L] = large ? ['R_L', 'M', 'f₁', 'D_L', 'L_L'] : ['R_s', 'N', 'f₂', 'D_s', 'L_s'];
  const rows = [
    step(`${n}.1`, 'Axial line load', `Q = P ${R} / 2 + ${f}`, `${fmt(e.Q, 2)} N/mm`, S.CONE),
    ...(large ? [step(`${n}.2`, 'Δ at P / (S_s E₁)', 'Table 1-8.1, linear between rows', `${fmt(e.delta, 2)}° at ${fmt(e.ratio, 4)}`, `${S.CONE}, Table 1-8.1`)] : []),
    step(`${n}.3`, 'Area needed', large ? 'A_rL = (k Q R_L tan α / S_s E₁)[1 − ¼ ((P R_L − Q)/Q)(Δ/α)]; 0 when Δ ≥ α' : 'A_rs = k Q R_s tan α / S_s E₁', `${fmt(e.Ar, 2)} mm²`, S.CONE),
    step(`${n}.4`, `Arm ${arm}`, large ? 'M = −R_L tan α / 2 + L_L / 2 + (R_L² − R_s²) / (3 R_L tan α)' : 'N = R_s tan α / 2 + L_s / 2 + (R_L² − R_s²) / (6 R_s tan α)', `${fmt(e[arm], 2)} mm`, large ? S.CONE : 'Judgement: see the limits'),
    step(`${n}.5`, 'Line load and area', `F = P ${arm} + ${f} tan α; A_T = ${L} t_s / 2 + L_c t_c / 2 + A_s`, `F ${fmt(e.F, 2)} N/mm; A_T ${fmt(e.AT, 2)} mm²`, S.CONE),
    step(`${n}.6`, 'Factor B', `B = ¾ F ${D} / A_T`, `${fmt(e.B)} MPa`, S.CONE),
  ];
  if (!e.stopped) {
    rows.push(step(`${n}.7`, 'Factor A', 'from B and the temperature', sci(e.A), 'The material table chosen'));
    rows.push(step(`${n}.8`, 'Inertia needed', `I_s = A ${D}² A_T / 14 (ring alone); I′_s = A ${D}² A_T / 10.9 (ring with shell and cone)`, `${whole(e.Is)} mm⁴; ${whole(e.IsPrime)} mm⁴`, S.CONE));
  }
  const area = large && !e.needsArea
    ? verdict(`record-cone-${e.end}-area`, true, 'Area: Δ is at least α, so none is needed.')
    : e.areaKnown
      ? verdict(`record-cone-${e.end}-area`, e.areaOk, `Area: available ${fmt(e.Ae + e.As, 2)} mm² ${e.areaOk ? 'is at least' : 'is below'} the ${fmt(e.Ar, 2)} mm² needed.`)
      : `<p data-role="record-cone-${e.end}-area">Area: not checked; the required walls t and t_r are blank.</p>`;
  const inertia = e.stopped
    ? stopped(`record-cone-${e.end}-inertia`, [e.stopped])
    : [['I′', e.okIp, e.availIp, e.IsPrime], ['I', e.okI, e.availI, e.Is]].filter(([, ok]) => ok !== null)
      .map(([name, ok, have, need]) => verdict(`record-cone-${e.end}-inertia`, ok, `Line of support: available ${name} ${whole(have)} mm⁴ ${ok ? 'is at least' : 'is below'} the ${whole(need)} mm⁴ needed.`)).join('')
      || `<p data-role="record-cone-${e.end}-inertia">Line of support: not checked; the available I and I′ are blank.</p>`;
  return `<h3>${large ? 'Large end' : 'Small end'}</h3>${steps(`record-cone-${e.end}`, rows)}${area}${inertia}`;
}

function coneHtml(c, states) {
  const title = '5. Cone-to-cylinder junction';
  if (!used(c.cone, CONE_DEFAULTS)) return notUsed('record-cone-unused', title);
  const r = runConeJunction(c);
  const inputs = `<h2>${title}</h2><table data-role="record-cone-inputs">${inputTable(c, states, [['Cone and pressure', CONE_FIELDS.common], ['Large end', CONE_FIELDS.large], ['Small end', CONE_FIELDS.small]])}\n</table>${metres('cone', metresWarnings(c).cone, r.ok)}`;
  return inputs + (r.ok ? coneEnd(r.large, '5.1') + coneEnd(r.small, '5.2') : stopped('record-cone-stopped', r.problems));
}

/** The record for a case. Options: generatedAt (a Date; fixed for a repeatable page), appVersion, theoryLimits. */
export function buildExtPressureRecordHtml(raw, { generatedAt = new Date(), appVersion = '', theoryLimits = [] } = {}) {
  const c = normalizeExtPressureCase(raw);
  const run = runExtPressureCase(c);
  const limits = [...theoryLimits, ...UG28_LIMIT_NOTES, ...(used(c.stays, STAYS_DEFAULTS) ? STAYS_LIMITS : []), ...(used(c.cone, CONE_DEFAULTS) ? CONE_LIMITS : [])];
  const body = [
    `<h1>Pipe under external pressure: calculation record</h1><div class="muted">${esc(c.title)}</div>${generatedLine(generatedAt, appVersion)}`,
    inputsHtml(c, run), theoryHtml(run), ug28Html(c), staysHtml(c, run.states), coneHtml(c, run.states),
    '<p class="muted" data-role="record-no-fe">The shell FE is not part of this record.</p>',
    limitationsHtml(limits.map(esc)),
    '<div class="sign"><div>Prepared by / date</div><div>Checked by / date</div></div>',
  ];
  return reportDocument(`External pressure record: ${c.title}`, body.join('\n'), REPORT_STYLE);
}
