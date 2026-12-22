/**
 * Phase 7, step 7.3: the shell-FE comparison for every attachment as a report chapter, for the vessel report and
 * the project report's FE part.
 *
 * FE track only. It reads the FE results the panel keeps (vessel-fe.js: a Map from run key to result) and reports
 * only those solved on the current inputs: a run whose key is not in the map is listed as not solved. It never
 * changes the vessel or a WRC 537 number, and the WRC 537 sections never read it.
 * The chapter: what the FE model is and is not (KI-10), how many runs are solved, a table of FE against WRC 537
 * (each load case's highest stress intensity of the 8 points), the FE field on the unrolled shell (7.2), and each
 * solved run's 8-point table.
 * Pure: no DOM.
 */
import { WRC_FE_MODE, fmt } from './wrc-calc.js';
import { checkVessel } from './vessel-model.js';
import { feComparison, vesselFeRuns } from './vessel-fe.js';
import { feCoverageText, feFields, feMapLegendHtml, feMapPaths, sharedScaleMax } from './vessel-fe-map.js';
import { buildUnrolledHtml, unrolledLayout } from './vessel-unrolled.js';
import { stressMap } from './vessel-stressmap.js';
import { feChapterHtml } from './wrc-report.js';
import { stressText, unitSystem } from './wrc-units.js';
import { verdictWords } from '../convergence/verdict-chip.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

/** What the FE model is and is not (KI-10 on the status page), stated on the report page. */
export const FE_MODEL_LIMITS = Object.freeze([
  'Each attachment has its own model (decision 14): a near-rigid round plug for a nozzle or trunnion, or a stiff plate the size of the footprint for a lug, on a full cylinder with clamped ends. Attachments close together do not affect each other in it.',
  'Pressure and Kn/Kb are not modelled, so the FE is compared with WRC 537 without them too. These are not the stresses of the WRC 537 sections.',
  'With a pad, the FE checks the pad edge only (the pad is the rigid attachment on the bare shell); the check at the attachment (shell + pad) is not compared.',
  'For a lug, a stiff rectangle carries much of its load at the corners: the corner value rises as the mesh is refined, and on a real lug the weld sets it.',
  'Known agreement: on the CAESAR II nozzle case FE / WRC is 0.95 (Ml) to 1.40 (Mc); on four lug shapes FE finds 0.50–0.89 of WRC 537 at the middle of the edges.',
  'So FE / WRC is a reason to look closer, not a pass or fail. No FE number is used in the WRC 537 results or the code check.',
]);

export const FE_REPORT_TITLE = 'Shell FE for every attachment (finite elements, a comparison)';

function nameOf(vessel, i) { return String(vessel.attachments[i]?.attachmentName ?? '').trim() || `Attachment ${i + 1}`; }

/**
 * The runs of `vessel` with their results from `results` (Map: run key → result), as the report uses them:
 * { solved: [{ index, caseIndex, run, result }], unsolved: [run], skipped: [{ …, reason }] }.
 */
export function vesselFeReportRuns(vessel, results) {
  const { runs, skipped } = vesselFeRuns(vessel);
  const solved = [];
  const unsolved = [];
  for (const run of runs) {
    const result = results?.get?.(run.key);
    if (result) solved.push({ index: run.index, caseIndex: run.caseIndex, run, result });
    else unsolved.push(run);
  }
  return { solved, unsolved, skipped };
}

/**
 * The chapter as HTML, or null when no run is solved on the current inputs. `number`: the chapter number ('5',
 * 'B.1'). `map`: the estimate (stressMap) the vessel report already drew, for the shared colours; left out, it is
 * worked out here. `categories` (roadmap 1.2): writes a run's stress categories (stress-categories/nozzle-view.js).
 */
export function vesselFeChapterHtml(vessel, results, { number = 'B.1', map, categories } = {}) {
  const { solved, unsolved, skipped } = vesselFeReportRuns(vessel, results);
  if (!solved.length) return null;
  const check = checkVessel(vessel);
  const cases = check.rows.map((r) => r.input);
  const u = unitSystem(cases[0]);
  const S = (mpa) => stressText(mpa, 2, u);
  const name = (i) => esc(nameOf(vessel, i));
  const total = solved.length + unsolved.length;

  const limits = `<div class="cover-note" data-role="fe-limits"><b>What this FE model is, and is not</b>
<ul>${FE_MODEL_LIMITS.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`;

  const coverage = `<p data-role="fe-coverage"><b>${solved.length} of ${total} FE run${total === 1 ? '' : 's'} solved on the current inputs.</b>`
    + `${unsolved.length ? ` Not solved in this session: ${unsolved.map((r) => `${name(r.index)} (${esc(r.caseName)})`).join(', ')}.` : ''}`
    + `${skipped.length ? ` Cannot be run: ${skipped.map((r) => `${name(r.index)} (${esc(r.caseName)}): ${esc(r.reason)}`).join('; ')}` : ''}</p>`;

  const rows = [
    ...solved.map(({ run, result }) => {
      const c = feComparison(run, result);
      return `<tr data-fe-run="${run.index}:${run.caseIndex}" data-fe-state="done"><td>${name(run.index)}</td><td>${esc(run.caseName)}</td>`
        + `<td class="n">${c.wrcSI === null ? '<small>FE only</small>' : `${S(c.wrcSI)} <small>${c.wrcLocation}</small>`}</td>`
        + `<td class="n">${S(c.feSI)} <small>${c.feLocation}</small></td><td class="n">${c.ratio === null ? '—' : fmt(c.ratio, 2)}</td>`
        + `<td>${esc(verdictWords(result.convergence?.items[0].judged))}</td><td><small>${result.mesh?.dofs ?? '?'} DOF</small></td></tr>`;
    }),
    ...unsolved.map((r) => `<tr data-fe-run="${r.index}:${r.caseIndex}" data-fe-state="none"><td>${name(r.index)}</td><td>${esc(r.caseName)}</td><td colspan="5" class="muted">not solved in this session</td></tr>`),
    ...skipped.map((r) => `<tr data-fe-run="${r.index}:${r.caseIndex}" data-fe-state="skipped"><td>${name(r.index)}</td><td>${esc(r.caseName)}</td><td colspan="5"><span class="warn">cannot be run: ${esc(r.reason)}</span></td></tr>`),
  ].join('\n');
  const table = `<table data-role="vessel-fe-report-table">
<tr><th>Attachment</th><th>Load case</th><th class="n">WRC 537 SI (${u.stress})</th><th class="n">Shell FE SI (${u.stress})</th><th class="n">FE / WRC</th><th>Convergence</th><th>Model</th></tr>
${rows}
</table>
<div class="muted">The highest stress intensity of the 8 WRC points in each load case, without pressure or K<sub>n</sub>/K<sub>b</sub>, at the pad edge where there is a pad. "FE only": WRC 537 has no result for this attachment, so the FE stands alone.</div>`;

  // The FE field on the unrolled shell (7.2), on the estimate's colours when there is an estimate.
  const counts = vessel.attachments.map((a) => a.loadCases.length);
  const fields = feFields(solved, counts);
  const plan = unrolledLayout(cases);
  const estimate = map === undefined ? stressMap(cases, check.rows.map((r) => r.batch), plan) : map;
  const max = sharedScaleMax(estimate, fields);
  const drawing = fields.length && plan.ok && max
    ? `<h3>${number}.1 The FE field on the unrolled shell</h3>
<div class="layout" data-role="fe-report-map">${buildUnrolledHtml(cases, -1, {
      layout: plan, interactive: false, fe: { paths: feMapPaths(fields, cases, plan, max) }, id: 'vunroll-fe',
      mapNote: `${feMapLegendHtml(max, fields, u)}<p class="vunroll__caption">${esc(feCoverageText(fields, counts, (i) => nameOf(vessel, i)))} `
        + `Each element shows the larger of its two surfaces over the load cases solved. The FE covers only a patch around each attachment.${estimate?.max > 0
          ? ' Same colours as the estimated stress map in the layout section, so a colour means the same stress in both.'
          : ' No attachment has an estimate, so the FE\'s own peak sets the colours.'}</p>`,
    })}</div>`
    : '';

  // Each solved run's 8 points, one level down.
  const detail = solved.map(({ run, result }, k) => {
    const feOnly = run.reference.feMode === WRC_FE_MODE.FE_ONLY;
    const html = feChapterHtml({
      caseName: run.caseName, reference: run.reference, result,
      categories: categories?.({ input: { ...cases[run.index], loadType: cases[run.index].loadCases[run.caseIndex].loadType }, reference: run.reference, result }),
    }, `${number}.${k + (drawing ? 2 : 1)}`, cases[0], {
      heading: `${name(run.index)}, ${esc(run.caseName)}: shell FE ${feOnly ? 'result' : 'against WRC 537'}`, contour: false,
    });
    return `<div data-fe-detail="${run.index}:${run.caseIndex}">${html.replace(/<(\/?)h([2-4])(?=[\s>])/gu, (_, slash, level) => `<${slash}h${Number(level) + 1}`)}</div>`;
  }).join('\n');

  return `<section class="fe-chapter" data-role="vessel-fe-chapter">
<h2>${number}. ${FE_REPORT_TITLE}</h2>
${limits}
${coverage}
${table}
${drawing}
${detail}
</section>`;
}
