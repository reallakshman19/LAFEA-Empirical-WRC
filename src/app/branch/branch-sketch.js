/**
 * Branch connection, the sketch: the run pipe from its side and the branch leaving it at the case's angle, with the pad.
 * The outside diameters, the pad's width along the run and the angle are to scale; the walls and the pad's thickness
 * are written, not drawn. Where a value is blank or outside what fits, a stand-in shape is drawn and its label
 * says "?" or the value itself, and the sketch says it is not to scale. Pure: no DOM.
 */
import { dimension, leader, shown, sketchSvg } from '../ui-kit/sketch.js';
import { esc, isBlank } from '../ui-kit/fields.js';

const W = 640;
const H = 270;
const RUN = Object.freeze({ x0: 70, x1: 570, top: 160, height: 76 });
const ROLE = 'branch-sketch';
const between = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function branchSketchSvg(c) {
  const run = Number(c.run.outsideDiameter);
  const branch = Number(c.branch.outsideDiameter);
  const angle = isBlank(c.design.angle) ? NaN : Number(c.design.angle);
  const scale = RUN.height / run;
  const ratio = branch / run;
  const drawnRatio = ratio > 0 && Number.isFinite(ratio) ? between(ratio, 0.12, 1) : 0.6;
  const drawnAngle = angle > 0 && angle <= 90 ? between(angle, 30, 90) : 90;
  const a = (drawnAngle * Math.PI) / 180;
  const half = (drawnRatio * RUN.height) / 2;
  const cx = 290;
  const { top } = RUN;
  // The branch's axis leaves the run's top at cx; its two walls meet the run half / sin(angle) either side of it.
  const up = { x: Math.cos(a), y: -Math.sin(a) };
  const foot = half / Math.sin(a);
  const len = 118 / Math.sin(a) > 165 ? 165 : 118 / Math.sin(a);
  const axisEnd = { x: cx + up.x * len, y: top + up.y * len };
  const left = { x: axisEnd.x + up.y * half, y: axisEnd.y - up.x * half };
  const right = { x: axisEnd.x - up.y * half, y: axisEnd.y + up.x * half };
  const line = (x1, y1, x2, y2, extra = '') => `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="currentColor" stroke-width="1.6"${extra}/>`;
  const thin = ' stroke-width="0.8" stroke-dasharray="10 4 2 4" opacity="0.7"';
  const axis = (x1, y1, x2, y2) => line(x1, y1, x2, y2).replace(' stroke-width="1.6"', thin);
  let toScale = drawnRatio === ratio && drawnAngle === angle;

  let pad = '';
  let reach = foot;
  const lean = 7 * (Math.cos(a) / Math.sin(a)); // the branch's wall at the pad's top
  if (c.pad.on) {
    const width = Number(c.pad.outsideDiameter) * scale;
    const fits = width > 2 * foot && width < 330;
    if (!fits) toScale = false;
    const w = fits ? width / 2 : foot + 26;
    reach = w;
    pad = `<g data-role="sketch-pad"><path d="M${(cx - w).toFixed(2)} ${top} v-7 H${(cx - foot + lean).toFixed(2)} M${Math.min(cx + w, cx + foot + lean).toFixed(2)} ${top - 7} H${(cx + w).toFixed(2)} v7" fill="none" stroke="currentColor" stroke-width="1.6"/></g>`
      + leader({ role: 'sketch-pad-note', x1: Math.max(cx - w + 6, cx - foot - 40), y1: top - 7, x2: Math.max(cx - w + 6, cx - foot - 40) - 30, y2: top - 44, anchor: 'end', label: `pad ⌀ ${shown(c.pad.outsideDiameter, 'mm')}, ${shown(c.pad.thickness, 'mm')} thick` });
  }
  const arc = between(reach + 14, 60, 100);
  const arcStart = { x: cx + arc, y: top - 0.01 };
  const arcEnd = { x: cx + up.x * arc, y: top + up.y * arc };
  const angleMark = `<g data-role="sketch-angle"><path d="M${arcStart.x.toFixed(2)} ${arcStart.y.toFixed(2)} A${arc} ${arc} 0 0 0 ${arcEnd.x.toFixed(2)} ${arcEnd.y.toFixed(2)}" fill="none" stroke="currentColor" stroke-width="0.8"/></g>`
    + `<text x="${(cx + arc * Math.cos(a / 4) + 8).toFixed(2)}" y="${(top - 12).toFixed(2)}" fill="currentColor" data-role="sketch-angle-note">${esc(`β = ${shown(c.design.angle, '°')}`)}</text>`;

  const body = line(RUN.x0, top, cx - foot, top) + line(cx + foot, top, RUN.x1, top) + line(RUN.x0, top + RUN.height, RUN.x1, top + RUN.height)
    + axis(RUN.x0 - 10, top + RUN.height / 2, RUN.x1 + 10, top + RUN.height / 2) + axis(cx - (up.x / -up.y) * (RUN.height / 2), top + RUN.height / 2, axisEnd.x + up.x * 12, axisEnd.y + up.y * 12)
    + line(cx - foot, top, left.x, left.y) + line(cx + foot, top, right.x, right.y)
    + pad + angleMark
    + dimension({ sketch: ROLE, role: 'sketch-branch-od', x1: left.x, y1: left.y, x2: right.x, y2: right.y, dx: 10 + half * Math.sin(a), dy: 2, label: `branch ⌀ ${shown(c.branch.outsideDiameter, 'mm')} × ${shown(c.branch.wall, 'mm')} wall` })
    + dimension({ sketch: ROLE, role: 'sketch-run-od', x1: RUN.x0 + 40, y1: top, x2: RUN.x0 + 40, y2: top + RUN.height, dx: 8, dy: 24, label: `run ⌀ ${shown(c.run.outsideDiameter, 'mm')} × ${shown(c.run.wall, 'mm')} wall` })
    + `<text x="${W - 6}" y="${H - 6}" font-size="11" text-anchor="end" fill="currentColor" data-role="sketch-scale">${toScale ? 'Diameters and angle to scale; walls not drawn' : 'Not to scale'}</text>`;
  return sketchSvg({ width: W, height: H, label: 'Sketch of the branch on the run pipe', role: ROLE, body });
}
