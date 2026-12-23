/**
 * Shared page kit, sketch parts (docs/UI-KIT.md): the SVG frame, a dimension line with arrowheads and a leader note.
 * Every mark is drawn in the text colour, so one sketch serves the dark tab and the white record. Pure: no DOM.
 */
import { esc, isBlank } from './fields.js';

/** A value with its unit; a blank reads "?", never a number nobody gave. */
export const shown = (v, unit) => `${isBlank(v) || !Number.isFinite(Number(v)) ? '?' : Number(Number(v).toFixed(3))}${unit === '°' ? '' : ' '}${unit}`;
const n = (v) => Number(v.toFixed(2));

export function sketchSvg({ width, height, label, role, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="kit__svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(label)}" data-role="${esc(role)}" font-size="12">`
    + `<defs><marker id="${esc(role)}-tip" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1.5 L10,5 L0,8.5 z" fill="currentColor"/></marker></defs>${body}</svg>`;
}

/** A dimension from (x1, y1) to (x2, y2); its label sits at the middle, moved by dx, dy. `sketch` is the SVG's role. */
export function dimension({ sketch, role, x1, y1, x2, y2, label, dx = 6, dy = 4, anchor = 'start' }) {
  return `<g data-role="${esc(role)}"><line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="currentColor" stroke-width="1" marker-start="url(#${esc(sketch)}-tip)" marker-end="url(#${esc(sketch)}-tip)"/>`
    + `<text x="${n((x1 + x2) / 2 + dx)}" y="${n((y1 + y2) / 2 + dy)}" text-anchor="${anchor}" fill="currentColor">${esc(label)}</text></g>`;
}

/** A thin line from a part to a note about it. */
export function leader({ role, x1, y1, x2, y2, label, anchor = 'start' }) {
  return `<g data-role="${esc(role)}"><line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="currentColor" stroke-width="0.8" opacity="0.7"/><circle cx="${n(x1)}" cy="${n(y1)}" r="2" fill="currentColor"/>`
    + `<text x="${n(x2 + (anchor === 'end' ? -5 : 5))}" y="${n(y2 + 4)}" text-anchor="${anchor}" fill="currentColor">${esc(label)}</text></g>`;
}
