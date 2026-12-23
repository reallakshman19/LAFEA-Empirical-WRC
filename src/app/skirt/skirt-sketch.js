/**
 * Vessel skirt, the sketch: the bottom of the vessel and its 2:1 head on the skirt, in section, with the case's own
 * values ("?" when blank). Not to scale. Used on the tab and in the record. Returns an SVG string. Pure: no DOM.
 */
import { esc } from '../ui-kit/fields.js';
import { dimension, leader, shown, sketchSvg } from '../ui-kit/sketch.js';

const W = 640;
const H = 340;
const ROLE = 'skirt-sketch';
const CX = 290;
const R = 110; // the shell's inside
const T = 8; // every wall, drawn alike
const TOP = 36;
const TANGENT = 104;
const BASE = 286;

const text = (x, y, words, anchor = 'start') => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="currentColor">${esc(words)}</text>`;
const wall = (x, y, width, height, opacity) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="currentColor" fill-opacity="${opacity}" stroke="currentColor" stroke-width="1"/>`;

function vessel() {
  const shell = [CX - R - T, CX + R].map((x) => wall(x, TOP, T, TANGENT - TOP, 0.2)).join('');
  const head = `<path d="M ${CX - R - T} ${TANGENT} A ${R + T} ${R / 2 + T} 0 0 0 ${CX + R + T} ${TANGENT} L ${CX + R} ${TANGENT} A ${R} ${R / 2} 0 0 1 ${CX - R} ${TANGENT} Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1"/>`;
  const skirt = [CX - R - 2 * T, CX + R + T].map((x) => wall(x, TANGENT, T, BASE - TANGENT, 0.45)).join('');
  return `<g data-role="sketch-vessel">${shell}${head}${skirt}<line x1="${CX - R - 40}" y1="${BASE}" x2="${CX + R + 40}" y2="${BASE}" stroke="currentColor" stroke-width="2"/>`
    + `<line x1="${CX}" y1="${TOP - 12}" x2="${CX}" y2="${BASE + 8}" stroke="currentColor" stroke-width="0.8" stroke-dasharray="10 4 2 4" opacity="0.6"/></g>`;
}

/** The sketch of a skirt case (normalised, see skirt-case.js). */
export function skirtSketchSvg(c) {
  const right = CX + R + 2 * T;
  const left = CX - R - 2 * T;
  const body = vessel()
    + dimension({ sketch: ROLE, role: 'sketch-Ri', x1: CX, y1: TOP + 20, x2: CX + R, y2: TOP + 20, label: `Ri ${shown(c.vessel.insideRadius, 'mm')}`, dx: 0, dy: -7, anchor: 'middle' })
    + dimension({ sketch: ROLE, role: 'sketch-h', x1: right + 34, y1: TANGENT, x2: right + 34, y2: BASE, label: `h ${shown(c.skirt.height, 'mm')}`, dx: 8 })
    + dimension({ sketch: ROLE, role: 'sketch-Rsi', x1: CX, y1: BASE - 44, x2: CX + R + T, y2: BASE - 44, label: `inside R ${shown(c.vessel.skirtInsideRadius, 'mm')}`, dx: 0, dy: 18, anchor: 'middle' })
    + leader({ role: 'sketch-shell-wall', x1: CX - R - T / 2, y1: TOP + 16, x2: left - 34, y2: TOP + 8, label: `shell ${shown(c.vessel.shellWall, 'mm')}`, anchor: 'end' })
    + leader({ role: 'sketch-head-wall', x1: CX - 74, y1: TANGENT + 45, x2: CX - 62, y2: TANGENT + 76, label: `2:1 head ${shown(c.vessel.headWall, 'mm')}` })
    + leader({ role: 'sketch-depth', x1: left + 6, y1: TANGENT + 6, x2: left - 34, y2: TANGENT + 6, label: `depth w ${shown(c.vessel.junctionDepth, 'mm')}`, anchor: 'end' })
    + leader({ role: 'sketch-wall', x1: left + T / 2, y1: 200, x2: left - 34, y2: 200, label: `skirt t ${shown(c.skirt.wall, 'mm')}`, anchor: 'end' })
    + `<g data-role="sketch-temperatures">${text(right + 26, TOP + 24, `T ${shown(c.design.topC, '°C')} at the top`)}${text(left - 39, BASE - 16, `air Ta ${shown(c.design.ambientC, '°C')}, K ${shown(c.skirt.K, '').trim()}`, 'end')}</g>`
    + text(W - 8, H - 8, 'Not to scale', 'end').replace('<text ', '<text font-size="11" ');
  return sketchSvg({ width: W, height: H, label: 'Sketch of the vessel on its skirt', role: ROLE, body });
}
