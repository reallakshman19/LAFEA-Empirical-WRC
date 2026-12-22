/**
 * Pipe trunnion, the sketch: the pipe seen from its side, the trunnion standing on it (with the pad, when there is
 * one), the length to the load and the three forces at the trunnion's end, each dimension labelled with the case's
 * own value. Not to scale: the shapes keep fixed proportions so the labels stay readable at any size.
 * Used on the tab and in the record (trunnion-record.js). Returns an SVG string. Pure: no DOM.
 */

const esc = (s) => String(s ?? '').replace(/[&<>"']/gu, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const show = (v, unit) => (v === '' || v == null || !Number.isFinite(Number(v)) ? `— ${unit}` : `${Number(v)} ${unit}`);

const W = 460;
const H = 300;
const PIPE = Object.freeze({ x0: 30, x1: 430, top: 190, bottom: 260 });
const TRUN = Object.freeze({ x0: 190, x1: 270, top: 70 });

function arrow(x1, y1, x2, y2, label, role, anchor = 'start') {
  const tx = x2 + (anchor === 'end' ? -6 : 6);
  return `<g data-role="${role}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="2" marker-end="url(#trn-arrow)"/>`
    + `<text x="${tx}" y="${y2 - 4}" font-size="12" text-anchor="${anchor}">${esc(label)}</text></g>`;
}

function dimension(x, y1, y2, label, role) {
  return `<g data-role="${role}"><line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="currentColor" stroke-dasharray="3 3"/>`
    + `<text x="${x + 6}" y="${(y1 + y2) / 2}" font-size="12">${esc(label)}</text></g>`;
}

function padShape(c) {
  if (!c.pad?.on) return '';
  const y = PIPE.top - 10;
  return `<g data-role="sketch-pad"><rect x="${TRUN.x0 - 50}" y="${y}" width="${TRUN.x1 - TRUN.x0 + 100}" height="10" fill="none" stroke="currentColor"/>`
    + `<text x="${TRUN.x1 + 54}" y="${y + 9}" font-size="12">pad ${esc(show(c.pad.width, 'mm'))} wide beyond, ${esc(show(c.pad.thickness, 'mm'))} thick</text></g>`;
}

function shapes(c) {
  const base = c.pad?.on ? PIPE.top - 10 : PIPE.top;
  return `<g data-role="sketch-pipe"><rect x="${PIPE.x0}" y="${PIPE.top}" width="${PIPE.x1 - PIPE.x0}" height="${PIPE.bottom - PIPE.top}" fill="none" stroke="currentColor"/>`
    + `<line x1="${PIPE.x0}" y1="${(PIPE.top + PIPE.bottom) / 2}" x2="${PIPE.x1}" y2="${(PIPE.top + PIPE.bottom) / 2}" stroke="currentColor" stroke-dasharray="8 4 2 4"/>`
    + `<text x="${PIPE.x0 + 4}" y="${PIPE.bottom + 16}" font-size="12">pipe OD ${esc(show(c.pipe.outsideDiameter, 'mm'))}, wall ${esc(show(c.pipe.wall, 'mm'))}</text></g>`
    + `<g data-role="sketch-trunnion"><rect x="${TRUN.x0}" y="${TRUN.top}" width="${TRUN.x1 - TRUN.x0}" height="${base - TRUN.top}" fill="none" stroke="currentColor"/>`
    + `<text x="${TRUN.x0 - 6}" y="${TRUN.top + 30}" font-size="12" text-anchor="end">trunnion OD ${esc(show(c.trunnion.outsideDiameter, 'mm'))}</text>`
    + `<text x="${TRUN.x0 - 6}" y="${TRUN.top + 46}" font-size="12" text-anchor="end">wall ${esc(show(c.trunnion.wall, 'mm'))}</text></g>`
    + padShape(c);
}

function loads(c) {
  const mid = (TRUN.x0 + TRUN.x1) / 2;
  const y = TRUN.top;
  return arrow(mid, y, mid, y - 45, `FA ${show(c.loads.FA, 'N')}`, 'sketch-FA')
    + arrow(mid, y, mid + 110, y, `FL ${show(c.loads.FL, 'N')} (along the pipe)`, 'sketch-FL')
    + `<g data-role="sketch-FC"><circle cx="${mid}" cy="${y}" r="7" fill="none" stroke="currentColor"/><circle cx="${mid}" cy="${y}" r="2" fill="currentColor"/>`
    + `<text x="${mid - 12}" y="${y - 10}" font-size="12" text-anchor="end">FC ${esc(show(c.loads.FC, 'N'))} (around the pipe)</text></g>`;
}

/** The sketch of a trunnion case (normalised, see trunnion-case.js). */
export function trunnionSketchSvg(c) {
  const base = c.pad?.on ? PIPE.top - 10 : PIPE.top;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Sketch of the trunnion on the pipe" data-role="trunnion-sketch">`
    + '<defs><marker id="trn-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>'
    + shapes(c)
    + dimension(TRUN.x1 + 20, TRUN.top, base, `length to the load ${show(c.trunnion.arm, 'mm')}`, 'sketch-arm')
    + loads(c)
    + `<text x="${W - 6}" y="${H - 6}" font-size="11" text-anchor="end">Not to scale</text></svg>`;
}
