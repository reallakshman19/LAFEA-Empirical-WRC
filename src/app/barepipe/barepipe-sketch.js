/**
 * Bare pipe on a bearing, the sketch: the pipe's cross-section resting on the bearing, and a side view of the
 * bearing's length along the pipe, each dimension with the case's own value ("?" when blank). Not to scale. Used on
 * the tab and in the record (barepipe-record.js). Returns an SVG string. Pure: no DOM.
 */
import { esc, isBlank } from '../ui-kit/fields.js';
import { dimension, leader, shown, sketchSvg } from '../ui-kit/sketch.js';

const W = 640;
const H = 300;
const ROLE = 'barepipe-sketch';
const SEC = Object.freeze({ cx: 150, cy: 124, r: 76 });
const SIDE = Object.freeze({ x0: 300, x1: 560, top: 70, bottom: 146 });

const text = (x, y, words, anchor = 'start') => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="currentColor">${esc(words)}</text>`;
const support = (x, y, width) => `<rect x="${x}" y="${y}" width="${width}" height="12" fill="currentColor" opacity="0.35"/>`;

function section(c) {
  const { cx, cy, r } = SEC;
  const foot = cy + r + (c.pad?.on ? 5 : 0);
  const pad = c.pad?.on ? `<g data-role="sketch-pad"><path d="M ${cx - 40} ${cy + 68} A ${r + 3} ${r + 3} 0 0 0 ${cx + 40} ${cy + 68}" fill="none" stroke="currentColor" stroke-width="5"/></g>${leader({ role: 'sketch-pad-note', x1: cx + 34, y1: cy + 71, x2: cx + 58, y2: cy + 84, label: `pad ${shown(c.pad.thickness, 'mm')} thick` })}` : '';
  return `<g data-role="sketch-section"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="currentColor" stroke-width="0.8"/></g>`
    + text(cx, cy - r - 14, `${isBlank(c.pipe.nps) ? '' : `NPS ${c.pipe.nps}, `}wall ${shown(c.pipe.wall, 'mm')}`, 'middle')
    + dimension({ sketch: ROLE, role: 'sketch-R', x1: cx, y1: cy, x2: cx + r, y2: cy, label: `R ${shown(c.pipe.outsideRadius, 'mm')}`, dx: -8, dy: -8, anchor: 'middle' })
    + `<g data-role="sketch-bearing">${support(cx - 13, foot, 26)}</g>`
    + dimension({ sketch: ROLE, role: 'sketch-W', x1: cx - 13, y1: foot + 22, x2: cx + 13, y2: foot + 22, label: `W ${shown(c.bearing.width, 'mm')} round the pipe`, dx: 0, dy: 20, anchor: 'middle' })
    + pad;
}

function side(c) {
  const mid = (SIDE.x0 + SIDE.x1) / 2;
  const { bottom } = SIDE;
  const axis = (SIDE.top + bottom) / 2;
  return `<g data-role="sketch-side"><rect x="${SIDE.x0}" y="${SIDE.top}" width="${SIDE.x1 - SIDE.x0}" height="${bottom - SIDE.top}" fill="none" stroke="currentColor" stroke-width="1.6"/>`
    + `<line x1="${SIDE.x0 - 12}" y1="${axis}" x2="${SIDE.x1 + 12}" y2="${axis}" stroke="currentColor" stroke-width="0.8" stroke-dasharray="10 4 2 4" opacity="0.7"/>${support(mid - 46, bottom, 92)}</g>`
    + dimension({ sketch: ROLE, role: 'sketch-L', x1: mid - 46, y1: bottom + 24, x2: mid + 46, y2: bottom + 24, label: `L ${shown(c.bearing.length, 'mm')} along the pipe`, dx: 52, dy: 4 })
    + `<g data-role="sketch-load"><line x1="${mid}" y1="${bottom + 92}" x2="${mid}" y2="${bottom + 34}" stroke="currentColor" stroke-width="2.2" marker-end="url(#${ROLE}-tip)"/>${text(mid + 10, bottom + 84, `F ${shown(c.load.F, 'N')} from the support`)}</g>`;
}

/** The sketch of a bare pipe case (normalised, see barepipe-case.js). */
export function barePipeSketchSvg(c) {
  const note = text(W - 8, H - 8, 'Not to scale', 'end').replace('<text ', '<text font-size="11" ');
  return sketchSvg({ width: W, height: H, label: 'Sketch of the pipe on its bearing', role: ROLE, body: section(c) + side(c) + note });
}
