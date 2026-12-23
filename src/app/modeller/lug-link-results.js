/**
 * The results of a lug shell FE run in the modeller (lug-link-fe.js's view) as HTML, in the tab's units, with the WRC 537
 * tab's own edge note, stress categories (roadmap 1.2), stress picture, verdicts and convergence plots. Loaded on the first run. No DOM.
 */
import '../convergence/convergence.css';
import { convergenceHtml, judgedOf } from '../convergence/convergence-view.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { nozzleCategoriesHtml } from '../stress-categories/nozzle-view.js';
import { FE_CONTOUR_CAPTION, FE_LUG_METHOD_NOTE, buildFeContourHtml, feEdgePeakText, feOnlyReasonText } from '../wrc/fe-contour.js';
import { hasPad } from '../wrc/wrc-calc.js';
import { feFieldIn, lengthWithUnit, stressText, unitSystem } from '../wrc/wrc-units.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/** The FE's two size refusals in plain words; any other message as it is. */
export function feErrorText(message) {
  if (String(message).includes('PATCH_OUTSIDE_CYLINDER')) return 'the lug is too near the end of the shell for the FE\'s mesh. Move it away from the end, or give a longer shell.';
  if (String(message).includes('PATCH_WRAPS_CIRCUMFERENCE')) return 'the lug is too large around the shell for the FE\'s mesh.';
  return String(message);
}

/** `judging`: the coarser and the finer mesh are still to come. */
export function lugFeHtml(view, { plan, result, judging }) {
  const u = unitSystem(plan.case);
  const S = (mpa) => stressText(mpa, 2, u);
  const { convergence } = result;
  const verdict = (id) => verdictCell(convergence ? judgedOf(convergence, id) : undefined, { judging });
  const why = view.compared
    ? `WRC 537 also covers this lug: ${S(view.wrcGoverning.stressIntensity)} ${u.stress} at ${view.wrcGoverning.location}, without pressure or Kn/Kb.`
    : `WRC 537 has no result for this lug (${feOnlyReasonText(plan.reference.reasons)}): the shell FE stands alone.`;
  const g = result.geometry;
  return `<h3>Lug shell FE (the WRC 537 tab's own)</h3><p data-role="lug-link-wrc"><strong>${esc(why)}</strong></p>
    <p>All six loads of the WRC 537 tab's case "${esc(plan.caseName)}" on ${esc(plan.case.attachmentName)}, not a load typed in this model; without pressure or Kn/Kb. The wall is the tab's, less its corrosion.${hasPad(plan.case) ? ' The tab\'s pad is not drawn here: the FE checks its edge, the pad as the rigid attachment on the bare shell.' : ''}${result.lengthAssumed ? ` No shell length is given, so L = ${lengthWithUnit(g.length, 0, u)} (8·Rm) was assumed.` : ''}</p>
    <div class="trunnion-fe__scroll"><table data-role="lug-link-table"><thead><tr><th>Point</th><th>σφ around</th><th>σx along</th><th>τ shear</th><th>Shell FE stress intensity</th><th>Convergence</th>${view.compared ? '<th>WRC 537</th><th>FE ÷ WRC 537</th>' : ''}</tr></thead><tbody>
    ${view.rows.map((r) => `<tr><td>${r.location}</td><td>${S(r.feCircumferential)}</td><td>${S(r.feLongitudinal)}</td><td>${S(r.feShear)}</td><td data-fe>${S(r.fe)}</td>${verdict(`point-${r.location}`)}${view.compared ? `<td>${S(r.wrc)}</td><td>${r.ratio === null ? '—' : r.ratio.toFixed(2)}</td>` : ''}</tr>`).join('')}
    </tbody></table></div>
    <p>Stresses in ${u.stress}. Highest of the 8 points: ${S(view.governing.fe)} at ${view.governing.location}.</p>
    <p>${esc(feEdgePeakText(result, view.wrcGoverning?.stressIntensity ?? null, u))}</p>
    ${nozzleCategoriesHtml({ input: plan.case, reference: plan.reference, result, units: u, judging })}
    ${convergence ? convergenceHtml({ ...convergence, items: convergence.items.map((item) => ({ ...item, unit: u.stress, factor: 1 / u.mpaPer, digits: u.id === 'SI' ? 2 : 0 })) }, { judging }) : judging ? '' : `<p data-role="lug-link-not-judged">Convergence is not judged${result.convergenceError ? `: ${esc(feErrorText(result.convergenceError))}` : ''}.</p>`}
    <details><summary>Stress around the lug</summary>${buildFeContourHtml(feFieldIn(result.field, u), { caption: FE_CONTOUR_CAPTION, unitsLabel: u.stress, lengthLabel: u.length, stressDigits: u.id === 'SI' ? 2 : 0 })}</details>
    <details><summary>What this shell FE is</summary><p>${esc(FE_LUG_METHOD_NOTE)}</p></details>`;
}
