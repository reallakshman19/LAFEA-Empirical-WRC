/**
 * The results of a branch shell FE run in the modeller (branch-link-fe.js's view) as HTML, with the Branch connection
 * tab's own verdicts and convergence plots (src/app/convergence). Loaded on the first run. No DOM.
 */
import '../convergence/convergence.css';
import { convergenceHtml, judgedOf } from '../convergence/convergence-view.js';
import { verdictCell } from '../convergence/verdict-chip.js';
import { esc, fixed } from '../ui-kit/fields.js';

const reinforcementHtml = (r) => {
  if (!r.ok) return `<p data-role="branch-link-area"><strong>Reinforcement for internal pressure (B31.3 304.3.3): not calculated.</strong> ${r.reasons.map(esc).join(' ')}</p>`;
  return `<p data-role="branch-link-area"><strong>Reinforcement for internal pressure (B31.3 304.3.3): ${r.adequate ? 'adequate' : 'not adequate'}.</strong>
    Required ${fixed(r.required, 1)} mm² ÷ available ${fixed(r.available, 1)} mm² = <span class="trunnion-fe__bar ${r.adequate ? '' : 'is-over'}"><span style="width:${Math.min(100, r.available > 0 ? 100 * r.ratio : 100).toFixed(1)}%"></span></span> ${r.available > 0 ? fixed(r.ratio) : 'over 1'}.${r.inRange ? '' : ` Outside B31.3 304.3.1: ${r.applicability.map(esc).join(' ')}`}</p>`;
};

/** `limits`: the FE's own limits. `judging`: finer meshes are still to come. */
export function html(view, { limits, padFromTab, judging }) {
  const { study } = view;
  return `<h3>Branch shell FE (the Branch connection tab's own)</h3>${reinforcementHtml(view.reinforcement)}
    <p>Pressure, allowables, factors, mill tolerance and corrosion: the Branch connection tab's case. The FE uses no load from this model: it gives the flexibility k and the stress index C for a moment on the branch.${padFromTab ? ' The pad is the tab\'s: it cannot be drawn here.' : ''}</p>
    <div class="trunnion-fe__scroll"><table data-role="branch-link-table"><thead><tr><th>Moment on the branch</th><th>k, shell FE</th><th>k convergence</th><th>k, EPRI eq.</th><th>C, shell FE</th><th>C convergence</th><th>i ≈ C/2</th><th>i, EPRI eq.</th><th>i, B31.3 D300</th><th>Peak at</th></tr></thead><tbody>
    ${view.rows.map((r) => `<tr><td>${esc(r.label)}</td><td data-fe>${fixed(r.k)}</td>${verdictCell(judgedOf(study, `k-${r.key}`), { judging })}<td>${fixed(r.epriK)}</td><td data-fe>${fixed(r.C)}</td>${verdictCell(judgedOf(study, `C-${r.key}`), { judging })}<td data-fe>${fixed(r.i)}</td><td>${fixed(r.epriI)}</td><td>${fixed(r.d300I)}</td><td>${esc(r.where.side)} side, ${esc(r.where.surface)}</td></tr>`).join('')}
    </tbody></table></div>
    <p>EPRI: TR-110996, for a branch without a pad.${view.epri && !view.epri.inRange ? ` Outside its equations' FE range: ${view.epri.outside.map(esc).join('; ')}.` : ''} The FE is a cross-check: it does not pass or fail the branch.</p>
    ${study.meshes.length < 3 && !judging ? '<p>Convergence is not judged: it needs all three meshes. Run it again.</p>' : convergenceHtml(study, { judging })}
    <details><summary>Limits of the shell FE</summary><ol>${limits.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
}
