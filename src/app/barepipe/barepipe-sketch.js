/**
 * Bare pipe on a bearing, the sketch: the pipe's cross-section resting on the bearing, and a side view of the
 * bearing's length along the pipe, each dimension labelled with the case's own value. Not to scale. Used on the tab
 * and in the record (barepipe-record.js). Returns an SVG string. Pure: no DOM.
 */

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const show = (v, unit) => (v === '' || v == null || !Number.isFinite(Number(v)) ? `— ${unit}` : `${Number(v)} ${unit}`);
const text = (x, y, words, anchor = 'start', role = '') => `<text x="${x}" y="${y}" font-size="12" text-anchor="${anchor}"${role ? ` data-role="${role}"` : ''}>${esc(words)}</text>`;

const W = 480;
const H = 280;
const SEC = Object.freeze({ cx: 120, cy: 120, r: 70 });
const SIDE = Object.freeze({ x0: 260, x1: 460, top: 85, bottom: 155 });

function section(c) {
  const { cx, cy, r } = SEC;
  const pad = c.pad?.on ? `<g data-role="sketch-pad"><path d="M ${cx - 40} ${cy + 58} A ${r + 6} ${r + 6} 0 0 0 ${cx + 40} ${cy + 58}" fill="none" stroke="currentColor" stroke-width="4"/>${text(cx, cy + r + 46, `pad ${show(c.pad.thickness, 'mm')} thick`, 'middle')}</g>` : '';
  return `<g data-role="sketch-section"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor"/><circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="currentColor" stroke-dasharray="3 3"/>`
    + `<line x1="${cx}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="currentColor"/>${text(cx + 8, cy - 6, `R ${show(c.pipe.outsideRadius, 'mm')}`)}`
    + `${text(cx, cy - r - 8, `NPS ${show(c.pipe.nps, 'in')}, wall ${show(c.pipe.wall, 'mm')}`, 'middle')}</g>`
    + `<g data-role="sketch-bearing"><rect x="${cx - 12}" y="${cy + r}" width="24" height="10" fill="currentColor" opacity="0.35"/>${text(cx + 18, cy + r + 10, `W ${show(c.bearing.width, 'mm')} round the pipe`)}</g>`
    + pad;
}

function side(c) {
  const mid = (SIDE.x0 + SIDE.x1) / 2;
  return `<g data-role="sketch-side"><rect x="${SIDE.x0}" y="${SIDE.top}" width="${SIDE.x1 - SIDE.x0}" height="${SIDE.bottom - SIDE.top}" fill="none" stroke="currentColor"/>`
    + `<rect x="${mid - 40}" y="${SIDE.bottom}" width="80" height="10" fill="currentColor" opacity="0.35"/>${text(mid, SIDE.bottom + 26, `L ${show(c.bearing.length, 'mm')} along the pipe`, 'middle', 'sketch-L')}</g>`
    + `<g data-role="sketch-load"><line x1="${mid}" y1="${SIDE.bottom + 70}" x2="${mid}" y2="${SIDE.bottom + 14}" stroke="currentColor" stroke-width="2" marker-end="url(#bp-arrow)"/>${text(mid + 8, SIDE.bottom + 62, `F ${show(c.load.F, 'N')} from the support`)}</g>`;
}

/** The sketch of a bare pipe case (normalised, see barepipe-case.js). */
export function barePipeSketchSvg(c) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Sketch of the pipe on its bearing" data-role="barepipe-sketch">`
    + '<defs><marker id="bp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>'
    + section(c) + side(c)
    + text(W - 6, H - 6, 'Not to scale', 'end') + '</svg>';
}
