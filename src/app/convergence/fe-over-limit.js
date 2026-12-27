/**
 * The warning beside a tab's verdict when the hand check passes and the FE it was run beside is over its own limit
 * (docs/TABS-2-TO-7-REVIEW.md). The FE stays a cross-check: the verdict, its ratio and its colour do not change. Before this, a
 * thermal trunnion read "Passes" at the top of the page with the FE over the range limit only further down.
 *
 * findings: [{ what, value, limit, ratio, judged, unit, digits, under }], each an FE number past its limit; judged is its
 * convergence verdict (undefined: none yet), under true where the limit is a least value. Pure: HTML strings, no DOM.
 */
import { esc } from '../ui-kit/fields.js';

/** The stress categories (stress-categories/*) over their limit, as findings; verdictOf(item) gives the convergence verdict. */
export function categoriesOver(categories, verdictOf = () => undefined, name = '') {
  if (categories?.status !== 'CALCULATED') return [];
  return categories.items.filter((i) => !i.pass).map((i) => ({ what: `${name}${i.words}`, value: i.value, limit: i.limit, ratio: i.ratio, judged: i.sectionId ? verdictOf(i) : { verdict: 'PASS' } }));
}

const settledWords = (f, judging) => {
  if (f.judged?.verdict === 'PASS') return 'this number has settled as the mesh got finer';
  if (judging) return 'whether this number has settled is still being worked out';
  return f.judged && f.judged.verdict !== 'NOT_JUDGED' ? 'this number has not settled: it still changes as the mesh gets finer' : 'whether this number has settled was not judged';
};

/** The warning, or '' when there is nothing to warn about. check: the hand check's name ('the hand check'); passes: whether it passes. */
export function feOverLimitHtml({ role, check, passes, findings, judging = false }) {
  if (!passes || !findings.length) return '';
  const line = (f) => {
    const n = (v) => `${v.toFixed(f.digits ?? 1)} ${f.unit ?? 'MPa'}`;
    return `${esc(f.what)}: ${n(f.value)} against ${f.under ? 'the least allowed, ' : ''}${n(f.limit)} (${f.ratio.toFixed(2)}); ${settledWords(f, judging)}.`;
  };
  return `<div class="shoe__verdict shoe__verdict--bad" data-role="${esc(role)}-fe-over"><strong>${esc(check.charAt(0).toUpperCase() + check.slice(1))} passes, but the FE is over its limit.</strong> ${findings.map(line).join(' ')} The result of ${esc(check)} is not changed. Settle the difference before relying on the pass.</div>`;
}
