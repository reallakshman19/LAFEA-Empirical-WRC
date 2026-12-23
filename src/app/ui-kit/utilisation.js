/**
 * Shared page kit, utilisation bars (docs/UI-KIT.md): a value against its allowable, on the tab and in the record.
 * It passes at 1.0 or less and fails above it; there is no "nearly" band, because no source sets one. All bars of a
 * list share one scale, so their allowable marks line up. Pure: no DOM.
 */
import { esc, fixed, isBlank } from './fields.js';

/** { label, value, allowable, unit, basis, digits }: `basis` says where the allowable comes from and must be given. */
export function utilisation(row) {
  if (isBlank(row.basis)) throw new TypeError(`The allowable of "${row.label}" needs its source.`);
  const { value, allowable } = row;
  if (!Number.isFinite(value) || !Number.isFinite(allowable) || !(allowable > 0) || value < 0) return { ...row, ratio: NaN, state: 'none', words: 'Not calculated', percent: '—' };
  const ratio = value / allowable;
  const rounded = fixed(ratio * 100, 1);
  // A ratio just over or under 1 never reads as exactly 100 %.
  const percent = `${rounded === '100.0' && ratio !== 1 ? (ratio > 1 ? '> ' : '< ') : ''}${rounded} %`;
  return { ...row, ratio, state: ratio <= 1 ? 'pass' : 'fail', words: ratio <= 1 ? 'Passes' : 'Fails', percent };
}

const MOST = 2; // The scale stops at twice the allowable; a longer bar runs to the edge and its number says how far.

export function utilisationHtml(rows, { role = 'utilisation' } = {}) {
  const all = rows.map(utilisation);
  const scale = 1.1 * Math.min(MOST, Math.max(1, ...all.map((u) => (Number.isFinite(u.ratio) ? u.ratio : 0))));
  const at = (r) => fixed(Math.min(100, (r / scale) * 100), 2);
  return `<ul class="kit__utils" data-role="${esc(role)}">${all.map((u) => {
    const numbers = `${fixed(u.value, u.digits ?? 1)} of ${fixed(u.allowable, u.digits ?? 1)} ${u.unit}`;
    return `<li class="kit__util" data-state="${u.state}">
      <span class="kit__utillabel">${esc(u.label)}</span><span class="kit__utilnum">${esc(numbers)}</span><strong class="kit__utilpct">${esc(u.percent)}</strong><span class="kit__utilword"><span aria-hidden="true">${{ pass: '✓', fail: '✗', none: '–' }[u.state]}</span> ${u.words}</span>
      <span class="kit__track" aria-hidden="true">${u.state === 'none' ? '' : `<span class="kit__fill" style="width:${at(u.ratio)}%"></span>`}<span class="kit__limit" style="left:${at(1)}%"></span></span>
      <small class="kit__utilbasis">Allowable: ${esc(u.basis)}</small>
    </li>`;
  }).join('')}</ul>`;
}

/** The bars' look in a printed record (dark ink on white; the fills are kept when printed). */
export const UTILISATION_PRINT_STYLE = `
  .kit__utils{list-style:none;margin:6px 0;padding:0} .kit__util{display:grid;grid-template-columns:1fr auto 70px 80px;gap:2px 12px;margin:0 0 10px;break-inside:avoid}
  .kit__utilnum,.kit__utilpct{text-align:right;font-variant-numeric:tabular-nums} .kit__track,.kit__utilbasis{grid-column:1/-1} .kit__utilbasis{color:#555}
  .kit__track{position:relative;height:8px;background:#e6e6e6;border-radius:2px;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  .kit__fill{position:absolute;inset:0 auto 0 0;background:#13703f;border-radius:0 2px 2px 0} .kit__util[data-state=fail] .kit__fill{background:#b3261e}
  .kit__limit{position:absolute;top:-3px;bottom:-3px;width:2px;background:#111} .kit__util[data-state=fail] .kit__utilword{color:#b3261e;font-weight:700}
`;
