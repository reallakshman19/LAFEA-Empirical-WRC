/**
 * Pipe under external pressure, the sketch: the pipe between two rings from the side, and its cross-section, with the
 * case's own values ("?" when blank). Not to scale. Used on the tab and in the record. Returns an SVG string. Pure.
 */
import { esc, isBlank } from '../ui-kit/fields.js';
import { dimension, leader, shown, sketchSvg } from '../ui-kit/sketch.js';

const W = 640;
const H = 300;
const ROLE = 'extpressure-sketch';
const SIDE = Object.freeze({ x0: 70, x1: 370, top: 96, bottom: 176 });
const SEC = Object.freeze({ cx: 530, cy: 136, r: 52 });

const text = (x, y, words, anchor = 'start') => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="currentColor">${esc(words)}</text>`;
const arrow = (x1, y1, x2, y2, width = 1.4) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="currentColor" stroke-width="${width}" marker-end="url(#${ROLE}-tip)"/>`;

function side(c) {
  const { x0, x1, top, bottom } = SIDE;
  const mid = (top + bottom) / 2;
  const ring = (x) => `<rect x="${x - 4}" y="${top - 16}" width="8" height="16" fill="currentColor" opacity="0.45"/><rect x="${x - 4}" y="${bottom}" width="8" height="16" fill="currentColor" opacity="0.45"/>`;
  const pressure = [115, 167, 220, 273, 325].map((x) => arrow(x, top - 26, x, top - 3) + arrow(x, bottom + 26, x, bottom + 3)).join('');
  const thrust = c.rings.endLoad
    ? `<g data-role="sketch-thrust">${arrow(x0 - 48, mid, x0 - 22, mid, 2)}${arrow(x1 + 48, mid, x1 + 22, mid, 2)}</g>` : '';
  return `<g data-role="sketch-side"><line x1="${x0 - 18}" y1="${top}" x2="${x1 + 18}" y2="${top}" stroke="currentColor" stroke-width="1.8"/><line x1="${x0 - 18}" y1="${bottom}" x2="${x1 + 18}" y2="${bottom}" stroke="currentColor" stroke-width="1.8"/>`
    + `<line x1="${x0 - 18}" y1="${mid}" x2="${x1 + 18}" y2="${mid}" stroke="currentColor" stroke-width="0.8" stroke-dasharray="10 4 2 4" opacity="0.6"/>${ring(x0)}${ring(x1)}</g>`
    + `<g data-role="sketch-pressure">${pressure}${text((x0 + x1) / 2, top - 38, `External pressure ${shown(c.ug28.designPressure, 'MPa')} (UG-28's P)`, 'middle')}</g>${thrust}`
    + dimension({ sketch: ROLE, role: 'sketch-L', x1: x0, y1: bottom + 42, x2: x1, y2: bottom + 42, label: `L ${shown(c.rings.spacing, 'mm')} between the rings`, dx: 0, dy: 18, anchor: 'middle' })
    + text((x0 + x1) / 2, bottom + 82, c.rings.endLoad ? 'Closed ends: the end thrust runs along the pipe' : 'Pressure on the wall only: no end thrust', 'middle');
}

function section(c) {
  const { cx, cy, r } = SEC;
  const pressure = [45, 90, 135, 225, 270, 315].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    return arrow(cx + (r + 24) * ux, cy + (r + 24) * uy, cx + (r + 3) * ux, cy + (r + 3) * uy);
  }).join('');
  return `<g data-role="sketch-section"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="currentColor" stroke-width="0.8"/>${pressure}</g>`
    + (isBlank(c.pipe.nps) ? '' : text(cx, cy - r - 34, `NPS ${c.pipe.nps}`, 'middle'))
    + dimension({ sketch: ROLE, role: 'sketch-OD', x1: cx - r, y1: cy + r + 42, x2: cx + r, y2: cy + r + 42, label: `OD ${shown(c.pipe.outsideDiameter, 'mm')}`, dx: 0, dy: 18, anchor: 'middle' })
    + leader({ role: 'sketch-wall', x1: cx - 32, y1: cy - 32, x2: cx - 58, y2: cy - 70, label: `wall ${shown(c.pipe.wall, 'mm')}`, anchor: 'end' });
}

/** The sketch of an external pressure case (normalised, see extpressure-case.js). */
export function extPressureSketchSvg(c) {
  const note = text(W - 8, H - 8, 'Not to scale', 'end').replace('<text ', '<text font-size="11" ');
  return sketchSvg({ width: W, height: H, label: 'Sketch of the pipe between its rings', role: ROLE, body: side(c) + section(c) + note });
}
