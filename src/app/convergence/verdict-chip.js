/**
 * The convergence verdict beside an FE number (roadmap 1.1): a chip with a mark and a word, and the number's change on
 * the finest mesh. Small on purpose: the WRC 537 tab shows it from the first load. `judged` is judgeConvergence's
 * result (src/core/mesh-convergence). Pure: HTML strings; the panels import
 * convergence.css.
 */
const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const MARKS = Object.freeze({ PASS: '✓', NOT_CONVERGED: '!', SINGULAR: '∞', NOT_JUDGED: '–' });
const share = (x) => (x !== 0 && Math.abs(x) < 0.0005 ? 'under 0.1 %' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${(Math.abs(x) * 100).toFixed(1)} %`);

export function verdictChip(judged) {
  const j = judged ?? { verdict: 'NOT_JUDGED', word: 'Not judged', reason: 'Not judged on three meshes.' };
  return `<span class="cv-chip" data-verdict="${j.verdict}" title="${esc(j.reason)}"><i aria-hidden="true">${MARKS[j.verdict]}</i>${esc(j.word)}</span>`;
}

/**
 * What the change on the finest mesh was, in a few words, and why it does not pass where the change alone does not say:
 * "+3.0 % on mesh 3", "diverging, +2.4 % on mesh 3", "slow, 9.6 % left". Empty where nothing was judged.
 */
export function changeWords(judged) {
  if (!judged || judged.change === null || judged.change === undefined) return '';
  const n = judged.values.length;
  if (judged.trend === 'OSCILLATORY') return `oscillating, ${share(judged.swing).replace('+', '')} in all`;
  if (judged.trend === 'DIVERGENT' && judged.verdict === 'NOT_CONVERGED') return `diverging, ${share(judged.change)} on mesh ${n}`;
  if (judged.verdict === 'NOT_CONVERGED' && Math.abs(judged.change) <= judged.limit && judged.gci > judged.limit) return `slow, ${share(judged.gci).replace('+', '')} left`;
  return judged.change === 0 ? `no change on mesh ${n}` : `${share(judged.change)} on mesh ${n}`;
}

/** The verdict in plain words, for a printed report: "Pass (+1.2 % on mesh 3)". */
export function verdictWords(judged) {
  if (!judged) return 'Not judged';
  const words = changeWords(judged);
  return `${judged.word}${words ? ` (${words})` : ''}`;
}

/** What a report says over the verdicts: the meshes and the rule. */
export function reportConvergenceNote(convergence) {
  return convergence
    ? `Convergence: each number judged on three meshes of ${convergence.meshes.map((m) => m.count.toLocaleString('en')).join(', ')} unknowns; the numbers are the second mesh's. A pass needs a converging trend, and both the change on the finest mesh and the estimated error left (GCI) within 5 %; a number that goes up and down between meshes passes only when it swings by no more than 2 % in all.`
    : 'Convergence: not judged on three meshes.';
}

/** A table cell. `judging`: the finer meshes are still being solved. */
export function verdictCell(judged, { judging = false } = {}) {
  if (judging && (!judged || judged.verdict === 'NOT_JUDGED')) return '<td class="cv-cell"><small>Judging…</small></td>';
  const words = changeWords(judged);
  return `<td class="cv-cell">${verdictChip(judged)}${words ? `<small>${words}</small>` : ''}</td>`;
}
