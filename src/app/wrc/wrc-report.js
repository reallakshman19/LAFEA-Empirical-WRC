/**
 * Printable, self-contained HTML calculation report for a WRC 537 run.
 * Accepts a load-case batch (calculateWrc537Cases), one attachment result (calculateWrcAttachment)
 * or a single-location result (calculateWrc537). With a reinforcing pad, every case is reported
 * at both shell locations: at the attachment (shell + pad) and at the pad edge.
 */
import {
  WRC_BENDING_CLASS, WRC_FE_MODE, WRC_PRESSURE_METHODS, WRC_LOCATION_TEXT, WRC_PAD_METHOD_TEXT, WRC_SHELL_TYPES, WRC_SPHERE_LOAD_NAMES, WRC_TRUNNION_CONSTRUCTION,
  curveEndMode, deriveWrcGeometry, fmt, isHeadShell, isSphereShell, isTrunnion, wrcTierText,
} from './wrc-calc.js';
import { WRC_HEAD_TEXT, WRC_SPHERE_METHOD_TEXT, headRadiusFromInput } from './wrc-sphere-calc.js';
import { ATTACHMENT_SIDE_TITLE, attachmentSideNotes } from './wrc-attachment-side.js';
import { NOZZLE_WALL_TITLE, attachmentExceptions, uncorrodedText, wallNotes } from './wrc-nozzle-wall.js';
import { shearCheckOn, shearFactor } from './wrc-shear-check.js';
import { WRC_MAXIMUM_CURVES_TEXT, maximumCurvesMode } from './wrc-maximum-curves.js';
import { WRC_LOAD_DIRECTIONS_FE_TEXT, WRC_LOAD_DIRECTIONS_TEXT, loadDirectionsMode, turnedLoads } from './wrc-directions.js';

/** With the worst of every direction: the loads that govern each case at each location, and what they were picked by. */
function directionsTable(batch, loadName, S, u, padded) {
  const rows = batch.cases.flatMap((c) => (c.result.locations ?? []).filter((l) => l.result.directions).map((l) => {
    const d = l.result.directions;
    const loads = turnedLoads(c.result.input.loads, d.signs);
    const by = d.criterion === 'RATIO' ? 'code-check ratio' : 'stress intensity';
    return `<tr><td>${esc(c.name)}</td>${padded ? `<td>${esc(l.label)}</td>` : ''}${LOAD_KEYS.map((k) => `<td class="n">${d.reversed.includes(k) ? '<b>' : ''}${esc(roundSig(Number(loads[k] ?? 0), 10))}${d.reversed.includes(k) ? '</b>' : ''}</td>`).join('')}<td>${by}</td><td class="n">${S(d.highest, 3)}</td></tr>`;
  }));
  if (!rows.length) return '';
  return `<h3>Directions that govern</h3>
<table data-role="report-governing-directions"><tr><th>Case</th>${padded ? '<th>Location</th>' : ''}${LOAD_KEYS.map((k) => `<th class="n">${loadName(k)}</th>`).join('')}<th>Worst by</th><th class="n">Highest SI of any direction (${u.stress})</th></tr>
${rows.join('\n')}
</table>
<div class="muted">Loads in bold are reversed from the ones entered. The stresses below are those of these loads.</div>
`;
}

/** The row saying an ellipsoidal head's radius is ASME VIII-2 4.3.7.1's L, when the radius helper set it. */
function headRadiusRow(i, L, u) {
  const hr = headRadiusFromInput(i);
  if (!hr?.used) return '';
  return `<tr data-role="report-head-radius"><td>Worked out from the head (ASME VIII-2 4.3.7.1, L = D·(0.44·k + 0.02), k = D/(2h)): inside diameter / inside depth / k</td><td>D / h / k</td><td class="n">${L(hr.D, 2)} / ${L(hr.h, 2)} / ${hr.k.toFixed(3)}</td><td>${u.length}</td></tr>\n`;
}
import { scfMethod } from './wrc-scf.js';
import { WRC_LOAD_TYPES, WRC_LOAD_TYPE_TEXT, WRC_PAD_EDGE_CAUTION, WRC_PAD_EDGE_TEXT, occasionalFactor, occasionalFactorNote } from './wrc-load-types.js';
import {
  FE_CONTOUR_CAPTION, FE_LUG_METHOD_NOTE, FE_ROUND_METHOD_NOTE, buildFeContourHtml, feEdgePeakText, feOnlyReasonText,
} from './fe-contour.js';
import { inputSourcesHtml } from './wrc-inputs.js';
import { feFieldIn, lengthText, roundSig, stressText, unitSystem } from './wrc-units.js';
import { buildVesselSketchHtml } from './vessel-sketch.js';
import { CHECKED_TEXT, CONVERSION_TEXT, GLOBAL_KEYS, FORCE_KEYS, axesText, cleanAxes, cosineText, frameAt } from './vessel-axes.js';
import { reportConvergenceNote, verdictWords } from '../convergence/verdict-chip.js';

/** Canvas A5: the loads as entered in global axes, the axes, and how they were converted. */
function globalLoadsSection(global, i, name) {
  const f = frameAt(global.axes, global.angle);
  const rows = global.cases.map((c) => `<tr><td>${esc(c.name)}</td>${c.global
    ? GLOBAL_KEYS.map((k) => `<td class="n">${esc(roundSig(Number(c.global[k] ?? 0), 10))}</td>`).join('')
    : `<td colspan="6">entered in WRC 537 axes</td>`}</tr>`).join('');
  return `<h3>Loads as entered, in global axes</h3>
<table data-role="report-global">
<tr><th>Case</th>${GLOBAL_KEYS.map((k) => `<th class="n">${k} (${esc(FORCE_KEYS.includes(k) ? i.forceUnit : i.momentUnit)})</th>`).join('')}</tr>
${rows}
</table>
<div class="muted" data-role="report-axes">Global axes: ${esc(axesText(cleanAxes(global.axes)))}. Direction cosines: shell axis ${cosineText(f.L)}, ${esc(name || 'attachment')} ${cosineText(f.n)}. Converted to the WRC 537 loads above by ${esc(CONVERSION_TEXT)}. ${esc(CHECKED_TEXT)}</div>`;
}

// The report is written in the case's display units (SI or US customary; wrc-units.js). Results are in
// mm and MPa; L() and S() convert and format them. `u` is set at the start of buildWrcReportHtml.
let u = unitSystem(null);
const L = (mm, digits) => lengthText(mm, digits, u);
const S = (mpa, digits) => stressText(mpa, digits, u);

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const LOAD_KEYS = ['P', 'Vc', 'Vl', 'Mc', 'Ml', 'Mt'];
const passText = (item) => `<span class="${item.pass ? 'pass' : 'fail'}">${fmt(item.ratio, 3)} ${item.pass ? 'pass' : 'FAIL'}</span>`;

/** Wrap a single-location calculateWrc537 result in the calculateWrcAttachment shape. */
function asAttachment(result) {
  if (result.locations) return result;
  return {
    input: result.input,
    padded: false,
    pad: null,
    locations: [{ id: 'ATTACHMENT', label: WRC_LOCATION_TEXT.ATTACHMENT, result }],
    ok: result.ok,
    tier: result.tier,
    reasons: result.reasons,
    warnings: result.warnings,
    governing: result.ok ? { locationId: 'ATTACHMENT', label: WRC_LOCATION_TEXT.ATTACHMENT, ...result.governing } : null,
    codeCheck: result.codeCheck ? { pass: result.codeCheck.pass, worst: result.codeCheck.worst } : null,
  };
}

/**
 * `fe` (optional): a shell-FE cross-check run on the current inputs,
 * { caseName, reference: WRC result without pressure or Kn/Kb, result: crossCheckWrc537 output, categories: the
 * stress category section as HTML, if any (stress-categories/nozzle-view.js; not imported here, to keep the first load small) }.
 */
function feSection(fe, number, { heading = null, contour = true } = {}) {
  const r = fe.result;
  const ref = fe.reference;
  const feOnly = ref.feMode === WRC_FE_MODE.FE_ONLY;
  const wrcGov = feOnly ? null : ref.governing;
  const head = feOnly
    ? `FE only: WRC 537 has no result for this attachment (${esc(feOnlyReasonText(ref.reasons))}), so these are the only stresses for this case.`
    : '';
  const rows = r.rows.map((row, index) => {
    const gov = row.location === r.feGoverning.location ? ' class="gov"' : '';
    const parts = `<td class="n">${S(row.feCircumferential, 3)}</td><td class="n">${S(row.feLongitudinal, 3)}</td><td class="n">${S(row.feShear, 3)}</td>`;
    const verdict = `<td>${esc(verdictWords(r.convergence?.items.find((item) => item.id === `point-${row.location}`)?.judged))}</td>`;
    if (feOnly) return `<tr${gov}><td>${row.location}</td><td class="n">${S(row.fe, 3)}</td>${verdict}${parts}</tr>`;
    const w = ref.rows[index].stressIntensity;
    return `<tr${gov}><td>${row.location}</td><td class="n">${S(w, 3)}</td><td class="n">${S(row.fe, 3)}</td>${verdict}<td class="n">${w > 0.05 * wrcGov.stressIntensity ? fmt(row.fe / w, 2) : '—'}</td>${parts}</tr>`;
  }).join('');
  return `<h2>${number}. ${heading ?? `Shell FE ${feOnly ? 'result' : 'cross-check'} (LAFEA shell solver)`}</h2>
<div class="muted">${head ? `${head} ` : ''}Case "${esc(fe.caseName)}": all six loads, without pressure or K<sub>n</sub>/K<sub>b</sub>.${ref.feLocation?.id === 'PAD_EDGE' ? ' Compared at the pad edge: the pad is the rigid attachment on the bare shell; the check at the attachment (shell + pad) is not cross-checked.' : ''} Mesh ${r.mesh.nodeCount} nodes, ${r.mesh.dofs} DOF.${r.lengthAssumed ? ` No cylinder length was given, so L = ${L(r.geometry.length, 0)} ${u.length} (8·R<sub>m</sub>) was assumed.` : ''}${u.id === 'SI' ? '' : ` Stresses in ${u.stress}.`}</div>
<table>
<tr><th>Point</th>${feOnly ? '' : '<th class="n">WRC 537 SI</th>'}<th class="n">Shell FE SI</th><th>Convergence</th>${feOnly ? '' : '<th class="n">FE / WRC</th>'}<th class="n">FE σ<sub>φ</sub></th><th class="n">FE σ<sub>x</sub></th><th class="n">FE τ</th></tr>
${rows}
</table>
<p><b>${feOnly
    ? `Highest of the 8 points: FE ${S(r.feGoverning.fe, 3)} ${u.stress} at ${r.feGoverning.location}.`
    : `Governing: WRC ${S(wrcGov.stressIntensity, 3)} ${u.stress} at ${wrcGov.location}; FE ${S(r.feGoverning.fe, 3)} ${u.stress} at ${r.feGoverning.location} (FE / WRC = ${fmt(r.feGoverning.fe / wrcGov.stressIntensity, 2)}).`}</b></p>
<p class="muted" data-role="fe-convergence-note">${esc(reportConvergenceNote(r.convergence))}</p>
${fe.categories ?? ''}
${r.edgePeak ? `<p>${esc(feEdgePeakText(r, wrcGov?.stressIntensity ?? null, u))}${r.convergence ? ` Convergence: ${esc(verdictWords(r.convergence.items.find((item) => item.id === 'edge-peak')?.judged))}.` : ''}</p>` : ''}
${contour && r.field ? `<div class="contour">${buildFeContourHtml(feFieldIn(r.field, u), {
    caption: esc(FE_CONTOUR_CAPTION), unitsLabel: u.stress, lengthLabel: u.length, stressDigits: u.id === 'SI' ? 2 : 0,
  })}</div>` : ''}
<p class="muted">${esc(r.rectangular ? FE_LUG_METHOD_NOTE : FE_ROUND_METHOD_NOTE)}</p>`;
}

/**
 * Phase 6: the shell-FE cross-check section on its own, for the project report's FE part. `units`: the case's
 * input (or anything with `units`), so the section is written in the same display units. Phase 7.3: `heading`
 * replaces the section title (HTML), and `contour: false` leaves out the contour drawing.
 */
export function feChapterHtml(fe, number, units, options = {}) {
  u = unitSystem(units);
  return feSection(fe, number, options);
}

function locationTable(r, isGov) {
  // Step E1: on a sphere the two directions are radial (σx) and tangential (σy) to the attachment.
  const sphere = r.geometry?.sphere;
  const first = sphere
    ? '<th class="n">σ<sub>x</sub> radial</th><th class="n">σ<sub>y</sub> tangential</th>'
    : '<th class="n">σ<sub>φ</sub> circumferential</th><th class="n">σ<sub>x</sub> longitudinal</th>';
  const cells = (row) => (sphere
    ? `<td class="n">${S(row.radial, 3)}</td><td class="n">${S(row.tangential, 3)}</td>`
    : `<td class="n">${S(row.circumferential, 3)}</td><td class="n">${S(row.longitudinal, 3)}</td>`);
  return `<table>
<tr><th>Point</th>${first}<th class="n">τ shear</th><th class="n">P<sub>L</sub> membrane SI</th><th class="n">Total SI</th></tr>
${r.rows.map((row) => `<tr${isGov && row.location === r.governing.location ? ' class="gov"' : ''}><td>${row.location}</td>${cells(row)}<td class="n">${S(row.shear, 3)}</td><td class="n">${S(row.membraneIntensity, 3)}</td><td class="n">${S(row.stressIntensity, 3)}</td></tr>`).join('')}
</table>`;
}

/** The Table 7/8 interpolation spread of a rectangular attachment, when a factor was interpolated. */
function spreadLine(r) {
  if (r.sphereSpread) {
    const sp = r.sphereSpread;
    const corners = sp.corners.map((c) => `${esc(c.figure)} (γ ${c.gamma}, τ ${c.tau}): ${S(c.stressIntensity, 3)} ${u.stress} at ${c.location}`).join('; ');
    return `<p class="muted" data-role="report-sphere-spread">Between nozzle charts: governing stress ${S(sp.low, 3)}–${S(sp.high, 3)} ${u.stress} when read on each chart alone (${fmt(100 * sp.width, 1)}% of ${S(r.governing.stressIntensity, 3)} ${u.stress}). ${corners}. The charts show how much the judgement matters; they are not a proven bound.</p>`;
  }
  const sp = r.factorSpread;
  if (!sp) return '';
  if (!Number.isFinite(sp.low)) return '<p class="muted">Table 7/8 interpolation spread: not available, every corner run was outside the method.</p>';
  const corners = sp.corners.map((c) => `β1/β2 ${c.pick.ratio === 'lo' ? 'lower' : 'upper'} row, γ ${c.pick.gamma === 'lo' ? 'lower' : 'upper'} row: ${c.skipped ? `skipped (${esc(c.skipped)})` : `${S(c.stressIntensity, 3)} ${u.stress} at ${c.location}`}`).join('; ');
  return `<p${sp.wide ? ' class="fail"' : ' class="muted"'}>Table 7/8 interpolation spread: governing stress ${S(sp.low, 3)}–${S(sp.high, 3)} ${u.stress} with the nearest printed rows instead of the interpolated factors (${fmt(100 * sp.width, 1)}% of ${S(r.governing.stressIntensity, 3)} ${u.stress}${sp.wide ? '; wide, check it by FE or a benchmark' : ''}). Corner runs: ${corners}. The corners show how much the judgement matters; they are not a proven bound.</p>`;
}

/** Step E4: which limits a typed case used (nothing for a case with no type, so older reports are unchanged). */
function loadTypeLine(r) {
  const cc = r.locations[0]?.result.codeCheck;
  if (!cc?.loadType) return '';
  return ` Load type: ${esc(WRC_LOAD_TYPES[cc.loadType])}, ${esc(WRC_LOAD_TYPE_TEXT[cc.loadType])}${cc.loadType === 'OCCASIONAL' ? ` with k = ${fmt(cc.k, 2)}. ${esc(occasionalFactorNote(cc.loadType, cc.k))}` : '.'}${r.locations.some((l) => l.result.codeCheck?.byTable) ? ` ${esc(WRC_PAD_EDGE_TEXT)} <b>${esc(WRC_PAD_EDGE_CAUTION)}</b>` : ''}`;
}

/** Step E4: the load types used and the occasional factor, in the design data (only when a case has a type). */
function typedRows(batch, i) {
  const types = [...new Set(batch.cases.map((c) => c.loadType).filter(Boolean))];
  if (!types.length) return '';
  return `
<tr><td colspan="4">Load types: ${types.map((t) => `${esc(WRC_LOAD_TYPES[t])}, ${esc(WRC_LOAD_TYPE_TEXT[t])}`).join('; ')}.</td></tr>${types.includes('OCCASIONAL') ? `
<tr><td>Occasional factor on the sustained limits</td><td>k</td><td class="n">${fmt(occasionalFactor(i), 2)}</td><td>—</td></tr>` : ''}`;
}

/** Appendix B §B.4: the stress in the attachment at the weld fillet, for one load case (wrc-attachment-side.js). */
function attachmentSideSection(a, trunnion) {
  if (!a) return '';
  const noun = trunnion ? 'trunnion' : 'nozzle';
  const unit = esc(u.stress);
  const rows = a.status === 'RECTANGULAR' ? '' : `<table><tr><th>Item</th><th>Symbol</th><th class="n">Value</th><th>Unit</th></tr>
<tr><td>Factors from Figure B-2 at 2r/d = ${fmt(a.abscissa, 3)} (d = ${L(a.d, 2)} ${u.length})</td><td>K<sub>n</sub> / K<sub>b</sub></td><td class="n">${fmt(a.Kn, 3)} / ${fmt(a.Kb, 3)}</td><td>—</td></tr>${a.status === 'OK' ? `
<tr><td>Axial stress in the ${noun}</td><td>P/A</td><td class="n">${S(a.axial, 3)}</td><td>${unit}</td></tr>
<tr><td>Bending stress in the ${noun}, resultant of both moments</td><td>M/Z</td><td class="n">${S(a.bending, 3)}</td><td>${unit}</td></tr>
<tr><td><b>Peak stress at the fillet</b></td><td>K<sub>n</sub>·P/A + K<sub>b</sub>·M/Z</td><td class="n"><b>${S(a.peak, 3)}</b></td><td>${unit}</td></tr>` : ''}
</table>`;
  return `
<div data-role="report-attachment-side"><h4>${ATTACHMENT_SIDE_TITLE}</h4>
${rows}<p class="muted">${attachmentSideNotes(a, { fmt, noun }).map(esc).join(' ')}</p></div>`;
}

/** The check of the attachment's own wall, for one load case (wrc-nozzle-wall.js). */
function nozzleWallSection(w) {
  if (!w) return '';
  const row = (label, symbol, value) => `<tr><td>${label}</td><td>${symbol}</td><td class="n">${S(value, 3)}</td><td>${esc(u.stress)}</td></tr>`;
  const x = w.item;
  const table = w.status !== 'OK' ? '' : `<table><tr><th>Item</th><th>Symbol</th><th class="n">Value</th><th>Unit</th></tr>
<tr><td>${w.solid ? 'Outside diameter, solid' : 'Outside diameter / wall thickness'}</td><td>${w.solid ? 'd' : 'd / t'}</td><td class="n">${L(w.d, 2)}${w.solid ? '' : ` / ${L(w.t, 2)}`}</td><td>${u.length}</td></tr>${w.corrosion > 0 ? `
<tr data-role="report-nozzle-wall-corrosion"><td>Wall as built less its corrosion allowance</td><td>t<sub>n</sub> − c</td><td class="n">${L(w.nominal, 2)} − ${L(w.corrosion, 2)}</td><td>${u.length}</td></tr>` : ''}
${row('Axial force (+ tension)', '−P/A', w.axial)}
${row('Bending, resultant of both moments', 'M/Z', w.bending)}
${row('Highest shear of the section, resultant of both forces', 'τ<sub>V</sub>', w.shear)}
${row('Torsion', 'τ<sub>T</sub>', w.torsion)}${w.pressure.around ? `
${row('Pressure, around the wall', 'σ<sub>θ</sub>', w.pressure.around)}
${row('Pressure, its own end pull', 'σ<sub>p</sub>', w.pressure.pull)}` : ''}
${row('<b>Stress intensity (Tresca)</b>', 'S', x.value)}
${row(`Limit, ${esc(x.limitText)}`, '—', x.limit)}
</table>
<p>Own wall of the ${w.noun}: <b class="${x.pass ? 'pass' : 'fail'}">${x.pass ? 'PASS' : 'FAIL'}</b>, ratio ${fmt(x.ratio, 3)}. It counts in the code check of this case.</p>`;
  return `
<div data-role="report-nozzle-wall"><h4>${NOZZLE_WALL_TITLE} of the ${w.noun}</h4>
${table}${w.uncorroded ? `<p data-role="report-nozzle-wall-uncorroded"><b>${esc(uncorrodedText(w, (mm) => `${L(mm, 2)} ${u.length}`))}</b></p>` : ''}<p class="muted">${wallNotes(w).map(esc).join(' ')}</p></div>`;
}

/** The shear check's limit, when it is on (wrc-shear-check.js). */
export function shearRow(i) {
  if (!shearCheckOn(i) || !(Number(i.allowableS) > 0)) return '';
  return `
<tr data-role="report-shear-check"><td colspan="4">Shear stress checked on its own: the highest around the attachment against ${esc(String(shearFactor(i)))} S (times k for an occasional case; not for an operating case). Common practice, not a WRC 537 rule.</td></tr>`;
}

function checkTable(locations, padded, wall) {
  const rows = locations.flatMap((l) => l.result.codeCheck.items.map((x) => `<tr><td>${esc(x.label)}</td>${padded ? `<td>${esc(l.label)}</td>` : ''}<td>${esc(x.location)}</td><td class="n">${S(x.value, 3)}</td><td class="n">${S(x.limit, 2)}</td><td>${esc(x.limitText)}</td><td class="n">${passText(x)}</td></tr>`));
  if (wall) rows.push(`<tr><td>${esc(wall.label)}</td>${padded ? '<td>—</td>' : ''}<td>—</td><td class="n">${S(wall.value, 3)}</td><td class="n">${S(wall.limit, 2)}</td><td>${esc(wall.limitText)}</td><td class="n">${passText(wall)}</td></tr>`);
  return `<table><tr><th>Category</th>${padded ? '<th>Location</th>' : ''}<th>Point</th><th class="n">Stress${u.id === 'SI' ? '' : ` (${u.stress})`}</th><th class="n">Limit${u.id === 'SI' ? '' : ` (${u.stress})`}</th><th>Basis</th><th class="n">Ratio</th></tr>
${rows.join('')}
</table>`;
}

/** Step E1: the geometry rows of one location on a sphere or head. */
function sphereGeometryRows(l, padded) {
  const g = l.result.geometry;
  const label = padded ? `<tr><th colspan="4">${esc(l.label)}</th></tr>` : '';
  const hollow = g.kind === 'HOLLOW' && !g.rectangular;
  return `${label}
<tr><td>Thickness used (${l.id === 'JUNCTION' ? 't<sub>n</sub> − CA + t<sub>pad</sub>' : 't<sub>n</sub> − CA'})</td><td>T</td><td class="n">${L(g.T, 3)}</td><td>${u.length}</td></tr>
<tr><td>Mean radius of the shell at the attachment</td><td>R<sub>m</sub></td><td class="n">${L(g.Rm, 3)}</td><td>${u.length}</td></tr>
${g.rectangular
    ? `<tr><td>Square attachment half-width</td><td>c<sub>1</sub></td><td class="n">${L(g.c1, 3)}</td><td>${u.length}</td></tr>
<tr><td>U = 0.875·c<sub>1</sub>/√(R<sub>m</sub>·T) (eq. 3)</td><td>U</td><td class="n">${fmt(g.U, 4)}</td><td>—</td></tr>`
    : `<tr><td>${l.id === 'PAD_EDGE' ? 'Pad outside radius (the attachment here)' : 'Attachment outside radius'}</td><td>r<sub>0</sub></td><td class="n">${L(g.r0, 3)}</td><td>${u.length}</td></tr>
<tr><td>U = r<sub>0</sub>/√(R<sub>m</sub>·T)</td><td>U</td><td class="n">${fmt(g.U, 4)}</td><td>—</td></tr>`}
${hollow ? `<tr><td>Nozzle wall thickness / mean radius</td><td>t / r<sub>m</sub></td><td class="n">${L(g.t, 3)} / ${L(g.rm, 3)}</td><td>${u.length}</td></tr>
<tr><td>γ = r<sub>m</sub>/t, τ = T/t</td><td>γ / τ</td><td class="n">${fmt(g.nozzleGamma, 3)} / ${fmt(g.nozzleTau, 3)}</td><td>—</td></tr>` : `<tr><td colspan="4">${l.id === 'PAD_EDGE' ? 'Pad edge: rigid-attachment charts' : 'Rigid attachment'} (Figures SR-2, SR-3)</td></tr>`}
<tr><td>D<sub>m</sub>/T, d/D<sub>m</sub> (Figure A-1: 20 or more, 1/3 or less)</td><td>—</td><td class="n">${fmt(g.DmOverT, 1)} / ${fmt(g.diameterRatio, 3)}</td><td>—</td></tr>
${l.result.ok ? `<tr><td>Pressure membrane stress of a sphere, p·R<sub>m</sub>/2T (both directions)</td><td>σ<sub>p</sub></td><td class="n">${S(l.result.pressureStress.sphere, 3)}</td><td>${u.stress}</td></tr>${lameRow(l.result, S, u)}` : ''}`;
}

/**
 * Step E2: with the thick-wall choice, the Lamé stress added at each surface. Nothing (so the report is
 * unchanged) with the default thin-shell choice.
 */
function lameRow(result, S, u) {
  const ps = result.pressureStress;
  if (ps?.method !== 'LAME') return '';
  const sphere = ps.sphere !== undefined;
  return sphere
    ? `\n<tr><td>Thick-wall (Lamé) pressure stress added, outside points / inside points (both directions)</td><td>σ<sub>p</sub></td><td class="n">${S(ps.outside.circumferential, 3)} / ${S(ps.inside.circumferential, 3)}</td><td>${u.stress}</td></tr>`
    : `\n<tr><td>Thick-wall (Lamé) pressure stress added, hoop at the outside / inside points; longitudinal (closed ends)</td><td>σ<sub>p</sub></td><td class="n">${S(ps.outside.circumferential, 3)} / ${S(ps.inside.circumferential, 3)}; ${S(ps.outside.longitudinal, 3)}</td><td>${u.stress}</td></tr>`;
}

/**
 * Step E3: Kn and Kb from WRC 537 Appendix B, the fillet radius and, for each location, r/T and the two
 * factors. Only with the Appendix B choice, so a report with typed values is unchanged.
 */
function appendixBRows(i, ref, padded) {
  const r = Number(i.filletRadius);
  const rows = (ref.locations ?? []).filter((l) => l.result?.stressConcentration?.appendixB).map((l) => {
    const a = l.result.stressConcentration.appendixB;
    return `<tr><td>Stress concentration factors from WRC 537 Appendix B (eqs. B.54 and B.56, Figure B-2)${padded ? `, ${esc(l.label.toLowerCase())}` : ''}: T = ${L(a.T, 2)} ${u.length}, r/T = ${fmt(a.rOverT, 3)}</td><td>K<sub>n</sub> / K<sub>b</sub></td><td class="n">${fmt(a.Kn, 3)} / ${fmt(a.Kb, 3)}</td><td>—</td></tr>`;
  }).join('\n');
  return `<tr><td>Fillet radius between the attachment and the shell (WRC 537 Figure B-4)</td><td>r<sub>A</sub></td><td class="n">${Number.isFinite(r) ? L(r, 2) : '—'}</td><td>${u.length}</td></tr>
${rows}${rows ? '\n' : ''}<tr><td colspan="4">K<sub>n</sub> and K<sub>b</sub> multiply the membrane and bending load stresses in both directions (Appendix B §B.3.1 applies them to the stress perpendicular to the weld only, so this is conservative). WRC 537 §2 gives them for brittle materials and fatigue.</td></tr>
`;
}

/** Step E1: the chart values read for one location on a sphere or head. */
/** Step E5: the curves of a cylinder result read at their last plotted point. */
function heldLine(r) {
  if (!r.held?.length) return '';
  return ` <b>Held at the curve end (step E5, judgement):</b> ${r.held.map((h) => `${esc(h.name)} ${fmt(h.value, h.quantity === 'γ' ? 1 : 3)}, read at ${fmt(h.heldAt, h.quantity === 'γ' ? 0 : 2)}`).join('; ')}.`;
}

function sphereCurveSection(l, padded) {
  const r = l.result;
  const sel = r.selection;
  const rows = r.provenance.map((p) => `<tr><td>${p.load === 'P' ? 'Radial load P' : 'Moment M'}</td><td>${esc(p.component)}</td><td>${p.parts.map((x) => `${esc(x.figure)}${p.parts.length > 1 ? ` × ${fmt(x.weight, 3)}` : ''}`).join(' + ')}</td><td class="n">${fmt(p.value, 5)}</td><td>${p.parts.length > 1 ? `interpolated (${p.parts.map((x) => fmt(x.value, 5)).join(', ')})` : 'chart curve fit'}${p.parts.some((x) => x.heldAt !== undefined) ? `; held at U ${p.parts.filter((x) => x.heldAt !== undefined).map((x) => fmt(x.heldAt, 2)).join(', ')}` : ''}</td></tr>`).join('');
  const raised = (r.maximum?.raised ?? []).map((x) => `<tr data-role="report-raised"><td>${x.load === 'P' ? 'Radial load P' : 'Moment M'}</td><td>${esc(x.component)}(max)</td><td>${x.figures.map(esc).join(' + ')}</td><td class="n">${fmt(x.value, 5)}</td><td>maximum curve (§3.5.2), instead of ${fmt(x.regular, 5)} where it raises the stress</td></tr>`).join('');
  const unused = ['P', 'M'].filter((load) => !r.provenance.some((p) => p.load === load));
  return `${padded ? `<h3>${esc(l.label)}</h3>` : ''}
<div class="muted">U = ${fmt(r.geometry.U, 4)}. ${sel.kind === 'RIGID' ? 'Rigid attachment' : `Nozzle charts for γ = ${fmt(r.geometry.nozzleGamma, 3)}, τ = ${fmt(r.geometry.nozzleTau, 3)}`}. ${r.held ? `Each value is the printed curve fit; ${r.held.length > 1 ? `${r.held.length} curves past their plotted U range were` : 'one curve past its plotted U range was'} read at the last plotted point (step E5, judgement).` : 'Each value is the printed curve fit, read only inside the U range its curve is plotted over.'}${unused.length ? ` Not read (load 0): ${unused.map((x) => (x === 'P' ? 'P curves' : 'M curves')).join(', ')}.` : ''}</div>
<table data-role="report-sphere-curves"><tr><th>Load</th><th>Curve</th><th>Figure</th><th class="n">Value</th><th>Source</th></tr>${rows}${raised}</table>${spreadLine(r)}`;
}

/** Step E1: the limitations of a sphere or head report. */
function sphereLimitations(i, padded, trunnion, allowable, first) {
  const g = first.geometry ?? {};
  return [
    `Host ${isHeadShell(i) ? 'head' : 'spherical shell'} stress at the attachment juncture${padded ? ' and at the pad edge' : ''} only, at the eight points of WRC 537 Table 1. Stresses in the ${trunnion ? 'trunnion' : 'attachment or nozzle'}${padded ? ', pad or pad welds' : ' or its weld'} are not calculated (§3.5.1)${attachmentExceptions(first.attachmentSide, first.nozzleWall)}.`,
    padded ? 'The pad is checked with the two-location method (shell + pad at the attachment, shell alone at the pad edge, read on the rigid charts). WRC 537 has no pad rule; this is common practice.' : '',
    isHeadShell(i) ? esc(WRC_HEAD_TEXT[i.shellType]) : '',
    g.kind === 'HOLLOW' && !g.rectangular ? 'Nozzle charts exist only for γ 5, 15 and 50 and some τ values; between them the curve values are interpolated (engineering judgement, not a WRC rule). Outside the charts the case is not calculated.' : '',
    'Every curve is read only inside the U range it is plotted over in the bulletin; outside it the case is not calculated.',
    maximumCurvesMode(i) === 'MAXIMUM'
      ? 'The dashed "maximum" curves of §3.5.2 are used only over the U range they are drawn for. Past it a peak near the attachment can be higher than the stress given; the notes name the curves.'
      : 'The dashed "maximum" curves of §3.5.2 are not used: a stress that peaks slightly away from the attachment can be higher than the one given.',
    i.pressureStressMethod === 'LAME'
      ? 'Pressure adds the thick-wall (Lamé) stress of a sphere at each surface (not part of WRC 537; the radial stress is not added; PL and Pm use p·R<sub>m</sub>/2T). Check pressure at the opening with the code nozzle rules.'
      : 'Pressure adds the thin-shell sphere membrane stress p·R<sub>m</sub>/2T only (not part of WRC 537). Check pressure at the opening with the code nozzle rules.',
    'Only round and square attachments are covered (WRC 537 section 3). Loads in global axes, the shell FE cross-check, the layout drawings and the stress map are for cylinders only.',
    allowable ? 'The code check is a screening check with user-entered allowables and the ASME VIII-2 Part 5 stress categories. It is not a full code assessment.' : 'No code acceptance check has been made, because no allowable stress was entered.',
  ].filter(Boolean);
}

/**
 * One attachment's report in parts: `head` (title and dates), `body` (its sections, h2 and below) and
 * `limitations` (list items, HTML). `inVessel` leaves out what the vessel report says once for all.
 */
export function attachmentReportParts(run, { generatedAt = new Date(), appVersion = '', fe = null, vessel = null, inVessel = false } = {}) {
  const batch = run.cases
    ? { ...run, cases: run.cases.map((c) => ({ ...c, result: asAttachment(c.result) })) }
    : { cases: [{ name: 'Case 1', result: asAttachment(run) }], governing: null, codeCheck: null };
  const first = batch.cases[0].result;
  const ref = batch.cases.find((c) => c.result.ok)?.result ?? first; // geometry and curves are the same for every case
  const i = first.input;
  u = unitSystem(i);
  const g0 = deriveWrcGeometry(i); // the shell and attachment as entered
  const padded = first.padded;
  const trunnion = isTrunnion(i);
  const multi = batch.cases.length > 1;
  const allowable = Number(i.allowableS) > 0;
  const typed = batch.cases.some((c) => c.loadType); // step E4

  const caseSections = batch.cases.map((c, index) => {
    const r = c.result;
    const head = `<h3>${multi ? `Case ${index + 1}: ` : ''}${esc(c.name)}</h3>`;
    if (!r.ok) {
      return `${head}<p><b>Not calculated.</b></p><ul>${r.reasons.map((x) => `<li>${esc(x.text)}${x.fix ? ` <i>${esc(x.fix)}</i>` : ''}</li>`).join('')}</ul>`;
    }
    const tables = r.locations.map((l) => `${padded ? `<h4>${esc(l.label)}: ${S(l.result.governing.stressIntensity, 3)} ${u.stress} at ${l.result.governing.location}</h4>` : ''}
${locationTable(l.result, l.id === r.governing.locationId)}${spreadLine(l.result)}`).join('\n');
    const cc = r.codeCheck;
    return `${head}
${tables}
<p><b>Governing: ${r.governing.location}${padded ? `, ${esc(r.governing.label.toLowerCase())}` : ''}, stress intensity ${S(r.governing.stressIntensity, 3)} ${u.stress}.</b> This is the maximum over the eight WRC points${padded ? ' at each location' : ''} only, not a guaranteed shell maximum.</p>
${cc ? `${checkTable(r.locations, padded, cc.wall)}<p>Code check for this case: <b class="${cc.pass ? 'pass' : 'fail'}">${cc.pass ? 'PASS' : 'FAIL'}</b>.${loadTypeLine(r)}</p>` : ''}${nozzleWallSection(r.nozzleWall)}${attachmentSideSection(r.attachmentSide, trunnion)}`;
  }).join('\n');

  // The directions note of each case and location is the table under the loads, not a line in the notes.
  const warnings = [...new Set(batch.cases.flatMap((c) => c.result.warnings ?? []))].filter((w) => !w.includes(WRC_LOAD_DIRECTIONS_TEXT));

  const sphere = isSphereShell(i);
  const locationGeometry = ref.locations.map((l) => {
    const g = l.result.geometry;
    if (sphere) return sphereGeometryRows(l, padded);
    const label = padded ? `<tr><th colspan="4">${esc(l.label)}</th></tr>` : '';
    return `${label}
<tr><td>Thickness used (${l.id === 'JUNCTION' ? 't<sub>n</sub> − CA + t<sub>pad</sub>' : 't<sub>n</sub> − CA'})</td><td>T</td><td class="n">${L(g.T, 3)}</td><td>${u.length}</td></tr>
<tr><td>Mean radius of that wall</td><td>R<sub>m</sub></td><td class="n">${L(g.Rm, 3)}</td><td>${u.length}</td></tr>
${g.rectangular ? `<tr><td>${l.id === 'PAD_EDGE' ? 'Pad (the attachment here): half-width around / half-length along' : 'Attachment half-width around / half-length along the shell'}</td><td>c<sub>1</sub> / c<sub>2</sub></td><td class="n">${L(g.c1, 3)} / ${L(g.c2, 3)}</td><td>${u.length}</td></tr>
<tr><td>γ = R<sub>m</sub>/T</td><td>γ</td><td class="n">${fmt(g.gamma, 3)}</td><td>—</td></tr>
<tr><td>β<sub>1</sub> = c<sub>1</sub>/R<sub>m</sub>, β<sub>2</sub> = c<sub>2</sub>/R<sub>m</sub>, β<sub>1</sub>/β<sub>2</sub> (eq. 28)</td><td>β<sub>1</sub> / β<sub>2</sub></td><td class="n">${fmt(g.beta1, 4)} / ${fmt(g.beta2, 4)} / ${fmt(g.ratio, 3)}</td><td>—</td></tr>`
    : `<tr><td>${l.id === 'PAD_EDGE' ? 'Pad outside radius (the attachment here)' : 'Attachment outside radius'}</td><td>r<sub>0</sub></td><td class="n">${L(g.r0, 3)}</td><td>${u.length}</td></tr>
<tr><td>γ = R<sub>m</sub>/T</td><td>γ</td><td class="n">${fmt(g.gamma, 3)}</td><td>—</td></tr>
<tr><td>β = 0.875·r<sub>0</sub>/R<sub>m</sub></td><td>β</td><td class="n">${fmt(g.beta, 4)}</td><td>—</td></tr>`}
${l.result.ok ? `<tr><td>Pressure membrane stress, hoop p·R<sub>m</sub>/T / longitudinal p·R<sub>m</sub>/2T</td><td>σ<sub>p</sub></td><td class="n">${S(l.result.pressureStress.circumferential, 3)} / ${S(l.result.pressureStress.longitudinal, 3)}</td><td>${u.stress}</td></tr>${lameRow(l.result, S, u)}` : ''}`;
  }).join('');

  const curveSections = ref.ok ? ref.locations.map((l) => {
    const r = l.result;
    if (sphere) return sphereCurveSection(l, padded);
    const g = r.geometry;
    const rows = ['circ', 'long'].flatMap((family) => Object.entries(r.provenance[family]).map(([key, p]) => `
        <tr><td>${family === 'circ' ? 'Circumferential' : 'Longitudinal'}</td><td>${esc(key)}</td>
        <td>${esc(p.figure)}</td>${g.rectangular ? `<td class="n">${p.unused ? '—' : `${fmt(p.beta, 4)}${p.heldAt ? ` (read at ${fmt(p.heldAt, 2)})` : ''}`}</td><td class="n">${p.unused || !p.tableFactor ? '—' : `${p.tableFactor.kind} ${fmt(p.tableFactor.value, 3)}${p.factorApproximate ? ' (approx.)' : ''}`}</td>` : ''}<td class="n">${p.unused ? 'not used (load 0)' : fmt(Math.abs(p.y), 5)}</td><td>${p.unused ? '—' : `${p.interpolationUsed ? 'interpolated' : 'tabulated row'}${g.rectangular ? `; ${esc(p.basis)}` : ''}`}</td></tr>`)).join('');
    return `${padded ? `<h3>${esc(l.label)}</h3>` : ''}
<div class="muted">Original curves, γ = ${fmt(g.gamma, 3)}, ${g.rectangular ? 'β for each term from WRC 537 §4.2.2 (shown)' : `β = ${fmt(g.beta, 4)}`}. The M<sub>L</sub> bending curves are 1B/2B (eight-point axis values).${r.gammaClass?.tier === 'INTERPOLATED' ? ` Interpolated between γ = ${r.gammaClass.lower} and ${r.gammaClass.upper} (${r.coordinate === 'LINEAR_GAMMA' ? 'linear in γ' : 'log γ'}).` : ''}${heldLine(r)}</div>
<table><tr><th>Family</th><th>Term</th><th>Figure</th>${g.rectangular ? '<th class="n">β used</th><th class="n">Table factor</th>' : ''}<th class="n">|ordinate|</th><th>Source</th></tr>${rows}</table>`;
  }).join('\n') : '';

  const shellNoun = sphere ? (WRC_SHELL_TYPES[i.shellType] ?? 'spherical shell').toLowerCase() : 'cylindrical shell';
  const loadName = (k) => (sphere ? `${WRC_SPHERE_LOAD_NAMES[k]}` : k);
  const head = `<h1>WRC 537 local stress: ${esc(i.title || `Attachment on ${shellNoun}`)}</h1>
${generatedLine(generatedAt, appVersion)}
${unitsLine()}`;
  const body = `${vessel && vessel.count > 1 && !inVessel ? `<div class="muted">Attachment ${esc(vessel.name || '')}, one of ${vessel.count} on this shell. Each attachment is checked on its own; WRC 537 does not cover two attachments close together.</div>` : ''}
${vessel?.spacing ? `<div class="muted" data-role="report-spacing">${vessel.spacing}</div>` : ''}
<div class="tier" data-role="report-method"><b>Method:</b> ${sphere
    ? `WRC Bulletin 537 (2013), ${esc(shellNoun)}, section 3. ${esc(WRC_SPHERE_METHOD_TEXT)} ${esc([...new Set(ref.locations.map((l) => l.result.tierText).filter(Boolean))].join(' '))}${isHeadShell(i) ? `<br>${esc(WRC_HEAD_TEXT[i.shellType])}` : ''}`
    : `WRC Bulletin 537 (2013), cylindrical shell, ${g0.rectangular ? 'rectangular attachment (§4.2.2, equations 28–30 and 50–51, Tables 6–8) on the Table 5 curves' : `round attachment${trunnion ? ' (trunnion)' : ''}, Table 5`}. ${esc(wrcTierText(ref))}`}${padded ? `<br>${esc(WRC_PAD_METHOD_TEXT)}` : ''}</div>

<h2>1. Geometry and design data</h2>
<table>
<tr><th>Item</th><th>Symbol</th><th class="n">Value</th><th>Unit</th></tr>
${sphere ? `<tr><td>Shell</td><td>—</td><td class="n">${esc(WRC_SHELL_TYPES[i.shellType])}</td><td>—</td></tr>` : ''}
${sphere && isHeadShell(i)
    ? `<tr><td>Inside radius of curvature at the attachment</td><td>R<sub>i</sub></td><td class="n">${L(Number(i.headInsideRadius), 2)}</td><td>${u.length}</td></tr>
${headRadiusRow(i, L, u)}`
    : `<tr><td>Shell outside diameter</td><td>D<sub>o</sub></td><td class="n">${L(g0.OD, 2)}</td><td>${u.length}</td></tr>`}
<tr><td>Shell nominal thickness</td><td>t<sub>n</sub></td><td class="n">${L(g0.tn, 2)}</td><td>${u.length}</td></tr>
<tr><td>Corrosion allowance</td><td>CA</td><td class="n">${L(g0.ca, 2)}</td><td>${u.length}</td></tr>
${g0.rectangular
    ? `<tr><td>Attachment footprint, length along / width around the shell</td><td>2c<sub>2</sub> / 2c<sub>1</sub></td><td class="n">${L(2 * g0.c2, 2)} / ${L(2 * g0.c1, 2)}</td><td>${u.length}</td></tr>`
    : `<tr><td>${trunnion ? `Trunnion outside diameter (${esc((WRC_TRUNNION_CONSTRUCTION[i.trunnionConstruction] ?? WRC_TRUNNION_CONSTRUCTION.SOLID).toLowerCase())})` : 'Attachment outside diameter'}</td><td>d</td><td class="n">${L(2 * g0.r0, 2)}</td><td>${u.length}</td></tr>`}
${padded && first.pad && !first.pad.rectangular ? `<tr><td>Reinforcing pad outside diameter / thickness / width</td><td>d<sub>pad</sub> / t<sub>pad</sub> / w</td><td class="n">${L(first.pad.outsideDiameter, 2)} / ${L(first.pad.thickness, 2)} / ${L(first.pad.width, 2)}</td><td>${u.length}</td></tr>` : ''}
${padded && first.pad?.rectangular ? `<tr><td>Reinforcing pad length along / width around / thickness</td><td>—</td><td class="n">${L(first.pad.length, 2)} / ${L(first.pad.width, 2)} / ${L(first.pad.thickness, 2)}</td><td>${u.length}</td></tr>` : ''}
${locationGeometry}
${sphere ? '' : `<tr><td>Cylinder length / attachment position / nearest end</td><td>L / x / e</td><td class="n">${L(g0.L, 0)} / ${L(g0.x, 0)} / ${L(g0.endDistance, 0)}</td><td>${u.length}</td></tr>`}
<tr><td>Design pressure (internal +)</td><td>p</td><td class="n">${S(Number(i.designPressure) || 0, 3)}</td><td>${u.stress}</td></tr>
${i.pressureStressMethod === 'LAME' ? `<tr><td colspan="4">Pressure stress: ${esc(WRC_PRESSURE_METHODS.LAME)}, at each surface. The radial stress (−p at the inside surface) is not added to the stress intensity; PL and Pm use the thin-shell membrane stress.</td></tr>
` : ''}${scfMethod(i) === 'APPENDIX_B' ? appendixBRows(i, ref, padded) : `<tr><td>Stress concentration factors, membrane / bending</td><td>K<sub>n</sub> / K<sub>b</sub></td><td class="n">${fmt(Number(i.Kn ?? 1), 3)} / ${fmt(Number(i.Kb ?? 1), 3)}</td><td>—</td></tr>`}
${loadDirectionsMode(i) === 'WORST' ? `<tr><td colspan="4" data-role="report-load-directions">${esc(`${WRC_LOAD_DIRECTIONS_TEXT} ${WRC_LOAD_DIRECTIONS_FE_TEXT}`)}</td></tr>
` : ''}${sphere && maximumCurvesMode(i) === 'MAXIMUM' ? `<tr><td colspan="4" data-role="report-maximum-curves">${esc(WRC_MAXIMUM_CURVES_TEXT)}</td></tr>
` : ''}${curveEndMode(i) === 'HOLD' ? `<tr><td colspan="4" data-role="report-curve-end">Past the end of a curve: held at the last plotted point (judgement). A value past a curve's plotted range is read at its last plotted point; each such read is listed with the curves and in the notes (step E5).</td></tr>
` : ''}${allowable ? `<tr><td>Allowable stress / secondary limit</td><td>S / S<sub>PS</sub></td><td class="n">${S(Number(i.allowableS), 2)} / ${Number(i.allowableSps) > 0 ? S(Number(i.allowableSps), 2) : `${S(3 * Number(i.allowableS), 2)} (3S)`}</td><td>${u.stress}</td></tr>
<tr><td colspan="4">Load bending stress classified as: ${esc(WRC_BENDING_CLASS[i.bendingClass] ?? WRC_BENDING_CLASS.Q)}${typed ? ' (for load cases with no load type)' : ''}</td></tr>${typedRows(batch, i)}${shearRow(i)}` : ''}
</table>
${inputSourcesHtml(i)}
${sphere ? '' : `<div class="sketch">${buildVesselSketchHtml(i, { theme: 'print', others: vessel?.others ?? [] })}</div>`}

<h2>2. Load cases at the attachment (WRC 537 axes)</h2>
<table>
<tr><th>Case</th>${LOAD_KEYS.map((k) => `<th class="n">${loadName(k)} (${esc(['P', 'Vc', 'Vl'].includes(k) ? i.forceUnit : i.momentUnit)})</th>`).join('')}</tr>
${batch.cases.map((c) => `<tr><td>${esc(c.name)}</td>${LOAD_KEYS.map((k) => `<td class="n">${esc(roundSig(Number(c.result.input.loads?.[k] ?? 0), 10))}</td>`).join('')}</tr>`).join('')}
</table>
<div class="muted">${sphere
    ? 'WRC 537 section 3 loads (Figure 4): P radial (+ pushes the attachment into the shell), V1 and M1 about axis 1-1 (points C, D), V2 and M2 about axis 2-2 (points A, B), MT torsion. Signs from Table 1.'
    : 'Signs follow the WRC 537 Figure 2 convention. This is the same convention CAESAR II uses for WRC input, confirmed against a CAESAR II benchmark.'}${padded ? ' The same loads are applied at both locations.' : ''}</div>
${directionsTable(batch, loadName, S, u, padded)}${vessel?.global ? globalLoadsSection(vessel.global, i, vessel.name) : ''}

${multi ? `<h2>3. Envelope of load cases</h2>
<table><tr><th>Case</th>${typed ? '<th>Load type</th>' : ''}<th class="n">Governing SI (${u.stress})</th><th>Point</th>${padded ? '<th>Location</th>' : ''}${allowable ? '<th class="n">Worst ratio</th>' : ''}</tr>
${batch.cases.map((c) => `<tr${batch.governing && batch.governing.name === c.name ? ' class="gov"' : ''}><td>${esc(c.name)}</td>${typed ? `<td>${esc(WRC_LOAD_TYPES[c.loadType ?? ''])}</td>` : ''}<td class="n">${c.result.ok ? S(c.result.governing.stressIntensity, 3) : 'not calculated'}</td><td>${c.result.ok ? c.result.governing.location : '—'}</td>${padded ? `<td>${c.result.ok ? esc(c.result.governing.label) : '—'}</td>` : ''}${allowable ? `<td class="n">${c.result.codeCheck ? passText(c.result.codeCheck.worst) : '—'}</td>` : ''}</tr>`).join('')}
</table>
${batch.governing ? `<p><b>Envelope: ${esc(batch.governing.name)}, ${S(batch.governing.stressIntensity, 3)} ${u.stress} at ${batch.governing.location}${padded ? `, ${esc(String(batch.governing.label).toLowerCase())}` : ''}.</b>${batch.codeCheck ? ` Code check: <b class="${batch.codeCheck.pass ? 'pass' : 'fail'}">${batch.codeCheck.pass ? 'all cases pass' : 'FAIL'}</b> (worst case: ${esc(batch.codeCheck.worstCase)}).` : ''}</p>` : ''}` : ''}

<h2>${multi ? '4' : '3'}. Stresses at the eight WRC points (${u.stress})</h2>
<div class="muted">u = outside surface, l = inside surface. ${sphere ? 'A, B on axis 2-2; C, D on axis 1-1. σ<sub>x</sub> is radial to the attachment, σ<sub>y</sub> tangential.' : 'A, B on the longitudinal axis; C, D on the circumferential axis.'} P<sub>L</sub> membrane SI uses the membrane terms only (pressure, WRC membrane and shear).</div>
${caseSections}

${ref.ok ? `<h2>${multi ? '5' : '4'}. WRC curve values used</h2>
${curveSections}` : ''}

${fe?.result ? feSection(fe, ref.ok ? (multi ? '6' : '5') : (multi ? '5' : '4')) : ''}

${warnings.length ? `<h2>Notes</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}`;

  if (sphere) return { title: i.title, head, body, limitations: sphereLimitations(i, padded, trunnion, allowable, first), units: u };
  const limitations = [
    `Host cylindrical shell stress at the attachment juncture${padded ? ' and at the pad edge' : ''} only. Stresses in the ${trunnion ? 'trunnion' : 'attachment, nozzle'}${padded ? ', pad or pad welds' : ' or its weld'} are not calculated${attachmentExceptions(first.attachmentSide, first.nozzleWall)}.`,
    padded ? 'The pad is checked with the two-location method (shell + pad at the attachment, shell alone at the pad edge). WRC 537 has no pad rule; this is common practice, and it assumes the pad is fully welded and acts with the shell.' : '',
    g0.rectangular ? 'Rectangular attachment: WRC 537 gives no method for torsion M<sub>T</sub> (§4.3.4), so torsion is not accepted. Tables 6–8 hold approximately for 0.25 ≤ β<sub>1</sub>/β<sub>2</sub> ≤ 4; factors between the printed rows are interpolated (engineering judgement). Torsion and footprints outside that range can be run with the shell FE model alone, which models the footprint as a stiff plate; its corner values depend on the mesh. Stresses in the lug, its welds or its pad are not calculated.' : '',
    `${i.pressureStressMethod === 'LAME' ? 'Pressure adds the thick-wall (Lamé) stress at each surface (the radial stress is not added; PL and Pm use the thin-shell membrane stress).' : 'Pressure adds the thin-shell membrane stress only.'} ${trunnion ? 'A trunnion does not open the shell; the local stress from it restraining the shell\'s pressure growth is not included.' : 'The extra pressure stress at the edge of the opening is not included.'}`,
    trunnion ? 'Trunnion: WRC 537 §4.2.2 has no solid/hollow selector for cylindrical shells, so the shell stress depends only on the outside diameter. The attachment is treated as rigid at the shell.' : '',
    allowable ? 'The code check is a screening check with user-entered allowables and the ASME VIII-2 Part 5 stress categories. It is not a full code assessment (no fatigue, ratcheting or nozzle reinforcement check).' : 'No code acceptance check has been made, because no allowable stress was entered.',
    'Interpolated γ and the assumed β limit for γ above 5 are engineering judgement, not WRC rules.',
  ].filter(Boolean);
  return { title: i.title, head, body, limitations, units: u };
}

/** The report's look: black on white, for print. Shared by the attachment report and the vessel report. */
export const REPORT_STYLE = `
  :root{color-scheme:light} html{background:#fff}
  body{font:12px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;color:#111;background:#fff;margin:24px;max-width:900px}
  h1{font-size:18px;margin:0 0 4px} h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #999;padding-bottom:2px} h3{font-size:13px;margin:14px 0 4px} h4{font-size:12px;margin:10px 0 2px} h5{font-size:12px;margin:8px 0 2px;font-style:italic}
  table{border-collapse:collapse;width:100%;margin:4px 0} th,td{border:1px solid #bbb;padding:3px 6px;text-align:left}
  th{background:#eee} th.n,td.n{text-align:right;font-variant-numeric:tabular-nums}
  .tier{padding:6px 8px;border:1px solid #888;background:#f4f4f4;margin:8px 0}
  .gov{font-weight:700;background:#fff3c4} .muted{color:#555} ul{margin:4px 0 4px 18px;padding:0}
  .pass{color:#13703f;font-weight:600} .fail{color:#b3261e;font-weight:700}
  .sign{display:flex;gap:40px;margin-top:28px} .sign div{flex:1;border-top:1px solid #333;padding-top:4px}
  .contour{margin:8px 0;break-inside:avoid} .contour svg{max-width:100%;height:auto}
  .sketch{margin:8px 0;break-inside:avoid} .sketch figure{margin:0} .vsketch__views{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;color:#333}
  .vsketch__view{max-width:100%;height:auto} .vsketch__caption{color:#555;margin-top:4px}
  @media print{body{margin:10mm} h3,h4{break-after:avoid} table{break-inside:avoid}}
`;

/** A whole report page: `title` is plain text, `content` HTML. */
export function reportDocument(title, content, style = REPORT_STYLE) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>${style}</style></head><body>
${content}
</body></html>`;
}

/** The limitations list (each item HTML), and the signature lines. */
export function limitationsHtml(items) {
  return `<h2>Limitations</h2>\n<ul>\n${items.map((x) => `<li>${x}</li>`).join('\n')}\n</ul>`;
}
export const SIGN_HTML = '<div class="sign"><div>Prepared by / date</div><div>Checked by / date</div></div>';

export function generatedLine(generatedAt, appVersion) {
  return `<div class="muted">Generated ${esc(generatedAt.toISOString().replace('T', ' ').slice(0, 19))} UTC · LAFEA + Empirical/WRC ${esc(appVersion)}</div>`;
}
function unitsLine() {
  return u.id === 'SI' ? '' : `<div class="muted">Units: ${u.length} and ${u.stress}; loads in the units entered. Calculated in mm, N and MPa and converted for this report.</div>`;
}

/** The report for one attachment (its load cases), as a page. */
export function buildWrcReportHtml(run, options = {}) {
  const p = attachmentReportParts(run, options);
  return reportDocument(`WRC 537 local stress: ${p.title || 'calculation'}`, `${p.head}\n${p.body}\n\n${limitationsHtml(p.limitations)}\n${SIGN_HTML}`);
}
