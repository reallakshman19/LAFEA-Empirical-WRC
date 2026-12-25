/**
 * Phase 6 (PL-10): one printable report for the whole project, in three independent parts.
 *  - Part A, empirical: the WRC 537 whole-vessel report (stage B1), exactly as on its own, with no FE in it.
 *  - Part B, FE: the shell-FE cross-check, if it was run on the current inputs. A comparison (a ratio), not a
 *    pass/fail, and never used in Part A.
 *  - Part C, LAFEA: the plate form's inputs, and its results if it was solved on those same inputs.
 * The parts are kept apart (owner, 2026-11-28: FE and empirical are separate tracks): no number moves between them.
 * Pure: no DOM; no import of the FE core (plate labels come from plate-labels.js).
 */
import { fmt } from '../wrc/wrc-calc.js';
import { REPORT_STYLE, SIGN_HTML, feChapterHtml, generatedLine, reportDocument } from '../wrc/wrc-report.js';
import { vesselReportContent } from '../wrc/vessel-report.js';
import { vesselFeChapterHtml } from '../wrc/vessel-fe-report.js';
import { lengthText, stressText, toDisplay, unitSystem } from '../wrc/wrc-units.js';
import { PLATE_EDGES, PLATE_FORMULATIONS, PLATE_PROBE_QUANTITIES, PLATE_SUPPORTS } from '../lafea/plate-labels.js';
import { samePlate } from './project-file.js';
import { plateMaterialStates } from '../lafea/plate-material.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export const PROJECT_REPORT_PARTS = Object.freeze({
  A: 'Part A. Empirical: WRC 537 local stress',
  B: 'Part B. Finite elements: shell-FE cross-check',
  C: 'Part C. Finite elements: LAFEA plate',
});

const PART_STYLE = `
.part{break-before:page;page-break-before:always;margin-top:1.5em}
.part>h1{border-bottom:2px solid #444;padding-bottom:.2em}
.cover-note{border:1px solid #bbb;padding:.6em .8em;margin:1em 0}
@media print{.part{margin-top:0}}`;

/**
 * The project report as a page. `vessel`: the WRC panel's vessel. `fe`: getCurrentFe() of the panel, or null.
 * `feResults` (Phase 7.3): the panel's kept FE results (getVesselFeResults()); when any run is solved on the
 * current inputs, Part B is the FE for every attachment, which includes the single cross-check's run.
 * `plate`: the plate inputs (or null if the plate form is not used). `plateResult`: { input, summary } of the last
 * plate solve, or null; it is reported only if it was solved on `plate`.
 */
export function buildProjectReportHtml({ vessel, fe = null, feResults = null, feCategories, plate = null, plateResult = null, generatedAt = new Date(), appVersion = '' }) {
  const empirical = vesselReportContent(vessel, { generatedAt, appVersion, fe: null });
  const title = String(vessel?.shell?.title ?? '').trim() || 'Project';
  const solvedHere = Boolean(plate && plateResult && samePlate(plate, plateResult.input));

  const partA = `<section class="part" data-project-part="A">
<h1>${PROJECT_REPORT_PARTS.A}</h1>
${demote(stripTitle(empirical.content))}
</section>`;

  const feAll = feResults ? vesselFeChapterHtml(vessel, feResults, { number: 'B.1', categories: feCategories }) : null;
  const partB = feAll
    ? `<section class="part" data-project-part="B">
<h1>${PROJECT_REPORT_PARTS.B}</h1>
<div class="cover-note">Shell finite-element models, one per attachment, run in this session on the current inputs. A
comparison with WRC 537: the ratio FE / WRC, not a pass/fail. None of these numbers is used in Part A.</div>
${feAll}
</section>`
    : fe
    ? `<section class="part" data-project-part="B">
<h1>${PROJECT_REPORT_PARTS.B}</h1>
<div class="cover-note">A shell finite-element model of one attachment, run in this session on the current inputs. It is a
comparison with WRC 537: the ratio FE / WRC at each point, not a pass/fail. None of these numbers is used in Part A.</div>
${demote(feChapterHtml(fe, 'B.1', vessel.shell))}
</section>`
    : '';

  const partC = plate
    ? `<section class="part" data-project-part="C">
<h1>${PROJECT_REPORT_PARTS.C}</h1>
${plateInputsHtml(plate)}
${solvedHere ? plateResultHtml(plateResult) : '<p data-role="plate-not-solved"><b>Not solved on these inputs in this session.</b> Open the LAFEA tab and run "Solve + convergence study" to include the results.</p>'}
</section>`
    : '';

  const contents = [
    `<li>${PROJECT_REPORT_PARTS.A}</li>`,
    feAll || fe ? `<li>${PROJECT_REPORT_PARTS.B}</li>` : '<li class="muted">Part B, the shell-FE cross-check: not run on the current inputs, so not included.</li>',
    plate ? `<li>${PROJECT_REPORT_PARTS.C}${solvedHere ? '' : ' (inputs only)'}</li>` : '<li class="muted">Part C, the LAFEA plate: the plate form is not used in this project.</li>',
  ].join('');

  const content = `<h1>Project report: ${esc(title)}</h1>
${generatedLine(generatedAt, appVersion)}
<div class="cover-note" data-role="project-separation">The parts are independent. Part A is the empirical WRC 537 calculation and
uses no finite-element result. Parts B and C are finite-element work, reported on their own.</div>
<h2>Contents</h2>
<ol data-role="project-contents">${contents}</ol>
${SIGN_HTML}
${partA}
${partB}
${partC}`;
  return reportDocument(`Project report: ${title}`, content, `${empirical.style}${PART_STYLE}`);
}

/** Drop the embedded report's own <h1> and generated line: the part heading and the cover replace them. */
function stripTitle(html) {
  return html.replace(/^<h1>[\s\S]*?<\/h1>\s*/u, '').replace(/^<div class="muted">Generated[\s\S]*?<\/div>\s*/u, '');
}

/** One heading level down (h1 → h2 … h4 → h5), so each part sits under its own h1. */
function demote(html) {
  return html.replace(/<(\/?)h([1-4])(?=[\s>])/gu, (_, slash, level) => `<${slash}h${Number(level) + 1}`);
}

function plateInputsHtml(p) {
  const u = unitSystem(p);
  const L = (mm) => lengthText(Number(mm), 2, u);
  const S = (mpa) => stressText(Number(mpa), 2, u);
  const hole = p.shape === 'HOLE';
  // Phase 8.3: a plate saved before plane strain existed has no formulation; it is plane stress.
  const strain = p.formulation === 'PLANE_STRAIN';
  const from = plateMaterialStates(p);
  const edges = PLATE_EDGES.map((id) => {
    const e = p.edges?.[id] ?? {};
    return `<tr><td>${id.toLowerCase()}</td><td>${esc(PLATE_SUPPORTS[e.support] ?? 'Free')}</td><td class="n">${S(e.normal ?? 0)}</td><td class="n">${S(e.shear ?? 0)}</td></tr>`;
  }).join('');
  const probe = p.probe
    ? `${esc(PLATE_PROBE_QUANTITIES[p.probe.quantityId]?.label ?? p.probe.quantityId)} at x = ${L(p.probe.x)}, y = ${L(p.probe.y)} ${u.length}`
    : 'automatic';
  return `<h2>C.1 Inputs</h2>
<table data-role="plate-inputs">
<tr><th>Item</th><th class="n">Value</th><th>Unit</th></tr>
<tr><td>Title</td><td class="n">${esc(p.title)}</td><td>—</td></tr>
<tr><td>Shape</td><td class="n">${hole ? 'rectangle with a central round hole' : 'rectangle'}</td><td>—</td></tr>
<tr><td>Analysis</td><td class="n" data-role="plate-formulation">${esc(PLATE_FORMULATIONS[strain ? 'PLANE_STRAIN' : 'PLANE_STRESS'])}</td><td>—</td></tr>
<tr><td>Length × height × thickness</td><td class="n">${L(p.length)} × ${L(p.height)} × ${L(p.thickness)}</td><td>${u.length}</td></tr>
${hole ? `<tr><td>Hole diameter</td><td class="n">${L(p.holeDiameter)}</td><td>${u.length}</td></tr>` : ''}
${p.material ? `<tr><td>Material, at its temperature</td><td class="n">${esc(p.material)}, ${fmt(toDisplay('temperature', p.temperature, u), 1)}</td><td>${u.temperature}</td></tr>` : ''}
<tr><td>Elastic modulus / Poisson's ratio</td><td class="n">${S(p.elasticModulus)} / ${fmt(Number(p.poissonRatio), 3)}</td><td>${u.stress} / —</td></tr>
<tr><td>Where they came from</td><td data-role="plate-material-source" colspan="2">E: ${esc(from.elasticModulus.text)}.<br>ν: ${esc(from.poissonRatio.text)}.</td></tr>
<tr><td>Mesh size h (the study also solves h/2 and h/4)</td><td class="n">${L(p.meshSize)}</td><td>${u.length}</td></tr>
<tr><td>Result point</td><td class="n">${probe}</td><td>—</td></tr>
</table>
<table data-role="plate-edges">
<tr><th>Edge</th><th>Support</th><th class="n">Normal traction (${u.stress}, + = tension)</th><th class="n">Shear traction (${u.stress})</th></tr>
${edges}
</table>
<div class="muted">${strain ? 'Plane strain' : 'Plane stress'}, quadratic triangles (T6), LAFEA continuum solver.</div>`;
}

function plateResultHtml({ input, summary }) {
  const u = unitSystem(input);
  const isStress = summary.units === 'MPa';
  const shownUnit = isStress ? u.stress : u.length;
  const value = (v) => (isStress ? stressText(v, 2, u) : lengthText(v, 5, u));
  const passed = summary.status === 'CURRENT_PASS';
  const quantity = PLATE_PROBE_QUANTITIES[summary.quantityId]?.label ?? summary.quantityId;
  const levels = summary.levels.map((l) => `<tr><td class="n">${lengthText(l.h, 2, u)}</td><td class="n">${value(l.value)}</td></tr>`).join('');
  const kt = Number.isFinite(summary.kt) && summary.kt !== null
    ? `<p data-role="plate-kt"><b>Kt = σmax / σnominal = ${stressText(summary.peak?.fine, 2, u)} / ${stressText(summary.nominalStress, 2, u)} ${u.stress} = ${fmt(summary.kt, 3)}</b>${summary.referenceKt
      ? `; reference ${fmt(summary.referenceKt, 3)} (finite-width plate in tension, gross section), so FE is ${fmt(Math.abs(summary.ktDifferencePercent), 1)}% ${summary.ktDifferencePercent >= 0 ? 'above' : 'below'}.`
      : '; no reference value: the loading is not uniaxial tension.'}</p>`
    : '';
  return `<h2>C.2 Results</h2>
<table data-role="plate-levels">
<tr><th class="n">Mesh size h (${u.length})</th><th class="n">${esc(quantity)} (${shownUnit})</th></tr>
${levels}
</table>
<p><b>Convergence ${passed ? 'passed' : 'not passed'}</b> (${esc(summary.classification ?? '—')}).
${summary.resultReady ? 'The results are publishable.' : 'The results are not publishable yet.'}</p>
${kt}${summary.sigmaZ ? `
<p data-role="plate-sigma-z"><b>σz = ν(σx + σy) = ${stressText(summary.sigmaZ.value, 2, u)} ${u.stress}</b> ${summary.sigmaZ.atPeak ? 'at the hole-edge peak point' : 'near the plate centre'}, on the finest mesh (plane strain).</p>` : ''}`;
}
