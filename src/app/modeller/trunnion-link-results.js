/**
 * The results of a trunnion shell FE run in the modeller (trunnion-link-fe.js's view) as HTML, with the Pipe trunnion
 * tab's own verdicts and convergence plots (src/app/convergence). Loaded on the first run. No DOM.
 */
import '../convergence/convergence.css';
import { convergenceHtml, judgedOf } from '../convergence/convergence-view.js';
import { noGoverningWords } from '../trunnion/trunnion-compare.js';
import { verdictCell } from '../convergence/verdict-chip.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');

/** `limits`: the FE's own limits. `judging`: finer meshes are still to come. */
export function trunnionFeHtml(view, { limits, padFromTab, judging }) {
  const bar = (u) => `<span class="trunnion-fe__bar ${u > 1 ? 'is-over' : ''}"><span style="width:${Math.min(100, 100 * u).toFixed(1)}%"></span></span> ${f2(u)}`;
  const { study } = view;
  const wrc = view.wrc.ok
    ? `WRC 537 covers this trunnion: governing stress intensity ${f1(view.wrc.governing.stressIntensity)} MPa at ${esc(view.wrc.governing.location)}, with pressure, every load direction tried.`
    : `WRC 537 does not cover this trunnion: ${(view.wrc.reasons ?? []).map((r) => esc(r.text)).join(' ')}`;
  return `<h3>Trunnion shell FE (the Pipe trunnion tab's own)</h3><p data-role="trunnion-link-wrc"><strong>${wrc}</strong></p>
    <p>Loads, allowables, mill tolerance and corrosion: the Pipe trunnion tab's case, not a load typed in this model. The stresses are MPa.${padFromTab ? ' The pad is the tab\'s: it reaches the side of the pipe, so it is not drawn here.' : ''}</p>
    <div class="trunnion-fe__scroll"><table data-role="trunnion-link-table"><thead><tr><th>Where</th><th>Shell FE, no pressure</th><th>Convergence</th><th>Kellogg, no pressure</th><th>FE ÷ Kellogg</th><th>Kellogg with pressure ÷ allowable ${f1(view.allowable.value)}</th></tr></thead><tbody>
    ${view.rows.map((r, i) => `<tr><td>${esc(r.label)}</td><td data-fe>${f1(r.fe)}</td>${verdictCell(judgedOf(study, `row-${i}`), { judging })}<td>${f1(r.kellogg)}</td><td>${f2(r.ratio)}</td><td>${bar(r.utilisation)}</td></tr>`).join('')}
    </tbody></table></div>
    ${view.notes.map((n) => `<p data-role="trunnion-link-note-${n.id}"><strong>${esc(n.text)}</strong></p>`).join('')}
    <p data-role="trunnion-link-governing">With signs, at the weld, no pressure: ${view.governing ? `the largest FE stress intensity is ${f1(view.governing.signed.stressIntensity)} MPa at ${esc(view.governing.location)}` : `no largest FE stress intensity, ${noGoverningWords(view.notes)}`}. The FE is a cross-check: it does not pass or fail the trunnion.</p>
    ${study.meshes.length < 3 && !judging ? '<p>Convergence is not judged: it needs all three meshes. Run it again.</p>' : convergenceHtml(study, { judging })}
    <details><summary>Limits of the shell FE</summary><ol>${limits.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
}
