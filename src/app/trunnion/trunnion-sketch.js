/**
 * Pipe trunnion, the sketch: the pipe seen from its side, the trunnion standing on it (with the pad, when there is
 * one), the diameters and the length to the load dimensioned, and the three forces at the trunnion's end, each with
 * the case's own value ("?" when blank). Not to scale: the shapes keep fixed proportions so the labels stay readable.
 * Used on the tab and in the record (trunnion-record.js). Returns an SVG string. Pure: no DOM.
 */
import { esc } from '../ui-kit/fields.js';
import { dimension, leader, shown, sketchSvg } from '../ui-kit/sketch.js';

const W = 640;
const H = 300;
const ROLE = 'trunnion-sketch';
const PIPE = Object.freeze({ x0: 90, x1: 550, top: 196, bottom: 266 });
const TRUN = Object.freeze({ x0: 270, x1: 350, top: 76 });
const PAD = Object.freeze({ beyond: 50, height: 10 });

const rect = (x, y, width, height) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
const text = (x, y, words, anchor = 'start') => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="currentColor">${esc(words)}</text>`;
const force = (role, x1, y1, x2, y2, label) => `<g data-role="${role}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="2.2" marker-end="url(#${ROLE}-tip)"/>${label}</g>`;

/** The three forces, each drawn the way its sign sends it: a minus turns the arrow round (FC: into the page, a cross). */
function forces(c, mid, y) {
  const minus = (v) => Number(v) < 0;
  const { FA, FL, FC } = c.loads;
  return [
    minus(FA)
      ? force('sketch-FA', mid, y - 48, mid, y - 2, text(mid + 8, y - 44, `FA ${shown(FA, 'N')} (towards the pipe)`))
      : force('sketch-FA', mid, y, mid, y - 48, text(mid + 8, y - 44, `FA ${shown(FA, 'N')} (away from the pipe)`)),
    minus(FL)
      ? force('sketch-FL', mid + 96, y, mid + 4, y, text(mid + 102, y + 4, `FL ${shown(FL, 'N')} (along the pipe)`))
      : force('sketch-FL', mid, y, mid + 96, y, text(mid + 102, y + 4, `FL ${shown(FL, 'N')} (along the pipe)`)),
    `<g data-role="sketch-FC"><circle cx="${mid}" cy="${y}" r="7" fill="none" stroke="currentColor"/>${minus(FC)
      ? `<path d="M${mid - 5},${y - 5} L${mid + 5},${y + 5} M${mid - 5},${y + 5} L${mid + 5},${y - 5}" stroke="currentColor"/>`
      : `<circle cx="${mid}" cy="${y}" r="2.2" fill="currentColor"/>`}${text(mid - 14, y - 12, `FC ${shown(FC, 'N')} (around the pipe)`, 'end')}</g>`,
  ];
}

/** The sketch of a trunnion case (normalised, see trunnion-case.js). */
export function trunnionSketchSvg(c) {
  const pad = c.pad?.on;
  const base = pad ? PIPE.top - PAD.height : PIPE.top;
  const mid = (TRUN.x0 + TRUN.x1) / 2;
  const y = TRUN.top;
  const thin = 'stroke="currentColor" stroke-width="0.8" opacity="0.7"';
  const armX = TRUN.x0 - 34;
  const body = [
    `<g data-role="sketch-pipe">${rect(PIPE.x0, PIPE.top, PIPE.x1 - PIPE.x0, PIPE.bottom - PIPE.top)}<line x1="${PIPE.x0 - 14}" y1="${(PIPE.top + PIPE.bottom) / 2}" x2="${PIPE.x1 + 14}" y2="${(PIPE.top + PIPE.bottom) / 2}" ${thin} stroke-dasharray="10 4 2 4"/></g>`,
    dimension({ sketch: ROLE, role: 'sketch-pipe-od', x1: PIPE.x0 + 26, y1: PIPE.top, x2: PIPE.x0 + 26, y2: PIPE.bottom, label: `pipe OD ${shown(c.pipe.outsideDiameter, 'mm')}, wall ${shown(c.pipe.wall, 'mm')}`, dy: 20 }),
    `<g data-role="sketch-trunnion">${rect(TRUN.x0, TRUN.top, TRUN.x1 - TRUN.x0, base - TRUN.top)}</g>`,
    dimension({ sketch: ROLE, role: 'sketch-trunnion-od', x1: TRUN.x0, y1: 142, x2: TRUN.x1, y2: 142, label: `trunnion OD ${shown(c.trunnion.outsideDiameter, 'mm')}, wall ${shown(c.trunnion.wall, 'mm')}`, dx: 52 }),
    // The length runs from the pipe's own surface, also with a pad.
    `<line x1="${armX - 6}" y1="${y}" x2="${TRUN.x0 - 4}" y2="${y}" ${thin}/>`,
    dimension({ sketch: ROLE, role: 'sketch-arm', x1: armX, y1: y, x2: armX, y2: PIPE.top, label: `length to the load ${shown(c.trunnion.arm, 'mm')}`, dx: -8, dy: 4, anchor: 'end' }),
    pad ? `<g data-role="sketch-pad">${rect(TRUN.x0 - PAD.beyond, base, TRUN.x1 - TRUN.x0 + 2 * PAD.beyond, PAD.height)}</g>${leader({ role: 'sketch-pad-note', x1: TRUN.x1 + PAD.beyond - 8, y1: base + PAD.height / 2, x2: TRUN.x1 + PAD.beyond + 6, y2: 172, label: `pad ${shown(c.pad.width, 'mm')} wide beyond, ${shown(c.pad.thickness, 'mm')} thick` })}` : '',
    ...forces(c, mid, y),
    text(W - 8, H - 8, 'Not to scale', 'end').replace('<text ', '<text font-size="11" '),
  ].join('');
  return sketchSvg({ width: W, height: H, label: 'Sketch of the trunnion on the pipe', role: ROLE, body });
}
