/**
 * Pipe shoe, the sketch (roadmap R5.3, docs/SHOE-RECORD.md criterion S9): a plan of the plates on the pipe (along the
 * pipe across, around it up the page) with the pad, and an end view of the pipe on its shoe with the height and the
 * selected load case's loads, each labelled with the case's own values. The plan is to scale; the end view is not. Used
 * in the record (shoe-record.js). Returns an SVG string. Pure: no DOM.
 */
import { CASE_KINDS, shoePlates } from './shoe-case.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const show = (v, unit) => (v === '' || v == null || !Number.isFinite(Number(v)) ? `— ${unit}` : `${Number(v)} ${unit}`);
const text = (x, y, words, anchor = 'start', role = '') => `<text x="${x}" y="${y}" fill="currentColor" font-size="12" text-anchor="${anchor}"${role ? ` data-role="${role}"` : ''}>${esc(words)}</text>`;

const W = 560;
const H = 318;
const PLAN = Object.freeze({ x0: 20, y0: 40, w: 280, h: 200 });
const END = Object.freeze({ cx: 430, cy: 110, r: 60 });

/** The plates as rectangles in plan (x along, y around), or [] when a dimension is not a number. */
function rectangles(c) {
  let plates;
  try { plates = shoePlates(c.shoe); } catch { return []; }
  const ok = plates.every((p) => [p.x, p.y, p.length, p.thickness].every((v) => Number.isFinite(Number(v))));
  if (!ok) return [];
  return plates.map((p) => {
    const half = Number(p.length) / 2; const t = Number(p.thickness) / 2;
    return p.kind === 'gusset' ? { kind: p.kind, x0: p.x - t, x1: p.x + t, y0: p.y - half, y1: p.y + half } : { kind: p.kind, x0: p.x - half, x1: p.x + half, y0: p.y - t, y1: p.y + t };
  });
}

function plan(c) {
  const rects = rectangles(c);
  const pad = c.pad.on && Number(c.pad.length) > 0 && Number(c.pad.width) > 0 ? { L: Number(c.pad.length), B: Number(c.pad.width) } : null;
  const webs = rects.filter((r) => r.kind === 'web').length;
  const caption = text(PLAN.x0, PLAN.y0 - 14, `Plan: ${webs} web${webs === 1 ? '' : 's'}, ${rects.length - webs} gusset${rects.length - webs === 1 ? '' : 's'}`, 'start', 'sketch-plates');
  if (!rects.length) return `<g data-role="sketch-plan">${caption}${text(PLAN.x0, PLAN.y0 + 20, 'The plates cannot be drawn: a dimension is blank.')}</g>`;
  const xs = rects.flatMap((r) => [r.x0, r.x1]); const ys = rects.flatMap((r) => [r.y0, r.y1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2; const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const spanX = Math.max(Math.max(...xs) - Math.min(...xs), pad?.L ?? 0); const spanY = Math.max(Math.max(...ys) - Math.min(...ys), pad?.B ?? 0);
  const s = Math.min(PLAN.w / spanX, PLAN.h / spanY) * 0.9;
  const X = (x) => PLAN.x0 + PLAN.w / 2 + (x - mx) * s; const Y = (y) => PLAN.y0 + PLAN.h / 2 - (y - my) * s;
  const box = (x0, x1, y0, y1, extra) => `<rect x="${X(x0).toFixed(1)}" y="${Y(y1).toFixed(1)}" width="${((x1 - x0) * s).toFixed(1)}" height="${((y1 - y0) * s).toFixed(1)}" ${extra}/>`;
  const padBox = pad ? `<g data-role="sketch-pad">${box(mx - pad.L / 2, mx + pad.L / 2, my - pad.B / 2, my + pad.B / 2, 'fill="none" stroke="currentColor" stroke-dasharray="5 3"')}${text(PLAN.x0, PLAN.y0 + PLAN.h + 18, `Pad ${show(c.pad.length, 'mm')} along × ${show(c.pad.width, 'mm')} around × ${show(c.pad.thickness, 'mm')}`)}</g>` : '';
  return `<g data-role="sketch-plan">${caption}${padBox}${rects.map((r) => box(r.x0, r.x1, r.y0, r.y1, 'fill="currentColor" opacity="0.45"')).join('')}`
    + `${text(PLAN.x0 + PLAN.w / 2, PLAN.y0 + PLAN.h + 36, 'along the pipe →', 'middle')}</g>`;
}

function endView(c, selected) {
  const { cx, cy, r } = END;
  const lc = c.cases[selected] ?? c.cases[0];
  const top = cy + r; const base = top + 70;
  const loads = lc ? `${lc.name} (${CASE_KINDS[lc.kind]}): W ${show(lc.W, 'kN')}, WL ${show(lc.WL, 'kN')}, WC ${show(lc.WC, 'kN')}` : 'No load case';
  return `<g data-role="sketch-end"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor"/><circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="currentColor" stroke-dasharray="3 3"/>`
    + `${text(cx, cy - r - 10, `Pipe ${show(c.pipe.outsideDiameter, 'mm')} OD, wall ${show(c.pipe.wall, 'mm')}`, 'middle', 'sketch-pipe')}`
    + `<rect x="${cx - 6}" y="${top}" width="12" height="${base - top}" fill="currentColor" opacity="0.45"/><line x1="${cx - 40}" y1="${base}" x2="${cx + 40}" y2="${base}" stroke="currentColor" stroke-width="3"/>`
    + `${text(cx + 14, (top + base) / 2, `h ${show(c.shoe.height, 'mm')}`, 'start', 'sketch-height')}`
    + `<line x1="${cx + 70}" y1="${base}" x2="${cx + 44}" y2="${base}" stroke="currentColor" stroke-width="2" marker-end="url(#shoe-arrow)"/>`
    + `<line x1="${cx}" y1="${base + 30}" x2="${cx}" y2="${base + 6}" stroke="currentColor" stroke-width="2" marker-end="url(#shoe-arrow)"/>`
    + `${text(W - 6, base + 46, loads, 'end', 'sketch-loads')}</g>`;
}

/** The sketch of a pipe-shoe case (normalised, see shoe-case.js), with the loads of the load case selected (the first in the record). */
export function shoeSketchSvg(c, selected = 0) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="kit__svg" role="img" aria-label="Sketch of the pipe shoe" data-role="shoe-sketch">`
    + '<defs><marker id="shoe-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>'
    + plan(c) + endView(c, selected)
    + text(W - 6, H - 6, 'Plan to scale; end view not to scale', 'end') + '</svg>';
}
