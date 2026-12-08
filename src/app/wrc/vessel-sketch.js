/**
 * Canvas steps A1 and A2: a dimensioned sketch of the vessel (roadmap stage A, empirical track).
 *
 * Two SVG views, drawn from the inputs alone:
 * - side view: the shell along its axis, its length between ends, every attachment at its station, pads;
 * - end section: the shell wall and corrosion allowance, every attachment at its angle around, pads.
 * The selected attachment is drawn in the accent colour with its dimensions; the others are drawn muted
 * with their names. Everything is to scale except the attachments' height, which is not an input. The
 * sketch reads the cases and never changes them, so the WRC 537 results are not touched.
 *
 * Angles: degrees clockwise from the top, looking from the end the stations are measured from. The end
 * section is drawn as seen from that end; the side view is seen from the 90° side, so an attachment at 90°
 * faces you and one at 270° is behind the shell (dashed).
 *
 * Lengths are stored in mm and shown in the case's units (wrc-units.js).
 *
 * Canvas steps S1 and S2 (interactive: true, on screen only): each dimension carries the form field it
 * shows (data-field), so the app can edit it on the drawing, and each other attachment carries its index
 * (data-attachment), so a click selects it. The printed report never sets interactive, so its sketch is
 * unchanged.
 *
 * Shared drawing step K1: the drawing pieces (colours, lines, text, dimension lines, the <svg> frame) are in
 * src/app/sketch/svg-kit.js, so the LAFEA side can draw with the same tool. This file is the WRC side's
 * adapter: it reads a WRC case and lays out its two views.
 *
 * Modelling tool step C1: each view is a scene (src/app/sketch/scene.js): items with palette keys, not colours,
 * and with the field each dimension edits and the attachment each other attachment selects. The shared renderer
 * (render-svg.js) draws it for the theme, byte for byte as before (scripts/wrc-drawing-freeze-check.mjs).
 *
 * Modelling tool step C2: `wrcVesselAdapter` (at the end) is the WRC side's adapter, in the shape every adapter
 * has (src/app/sketch/adapter-contract.js); scripts/wrc-sketch-adapter-contract-check.mjs holds it to the contract.
 */
import { FONT, circlePath, esc, r2 } from '../sketch/svg-kit.js';
import { renderScene } from '../sketch/render-svg.js';
import { caseFor } from './vessel-model.js';
import { hasPad, isRectangular, isTrunnion } from './wrc-calc.js';
import { convertCaseUnits, roundSig, toDisplay, unitSystem } from './wrc-units.js';

/** Canvas step S2: what each editable dimension is, for screen readers. */
export const SKETCH_FIELD_NAMES = Object.freeze({
  shellOutsideDiameter: 'Shell outside diameter', shellThickness: 'Shell thickness', corrosionAllowance: 'Corrosion allowance',
  attachmentOutsideDiameter: 'Attachment outside diameter', attachmentLength: 'Attachment length along the shell',
  attachmentWidth: 'Attachment width around the shell', attachmentAngle: 'Position around the shell',
  padOutsideDiameter: 'Pad outside diameter', padLength: 'Pad length along the shell', padWidth: 'Pad width around the shell',
  cylinderLength: 'Cylinder length', attachmentStation: 'Attachment position from one end',
});

const LEVEL = 18; // px between stacked dimension lines
const DEG = Math.PI / 180;

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const pos = (v) => Number.isFinite(v) && v > 0;
const angleOf = (v) => {
  const a = num(v);
  return Number.isFinite(a) ? ((a % 360) + 360) % 360 : 0;
};

/** The sketch's own reading of a case (mm, degrees). Values that are blank or invalid are NaN. */
export function sketchGeometry(input) {
  const rect = isRectangular(input);
  const OD = num(input.shellOutsideDiameter);
  const tn = num(input.shellThickness);
  const ca = num(input.corrosionAllowance ?? 0);
  const L = num(input.cylinderLength);
  const x = num(input.attachmentStation);
  const along = rect ? num(input.attachmentLength) : num(input.attachmentOutsideDiameter);
  const around = rect ? num(input.attachmentWidth) : along;
  const pad = hasPad(input);
  const padAlong = pad ? (rect ? num(input.padLength) : num(input.padOutsideDiameter)) : NaN;
  const padAround = pad ? (rect ? num(input.padWidth) : padAlong) : NaN;
  const padT = pad ? num(input.padThickness) : NaN;
  return {
    name: String(input.attachmentName ?? '').trim(),
    angle: angleOf(input.attachmentAngle),
    kind: rect ? 'RECTANGULAR' : isTrunnion(input) ? 'TRUNNION' : 'ROUND',
    solid: isTrunnion(input) && input.trunnionConstruction !== 'HOLLOW',
    OD, tn, ca: pos(ca) ? ca : 0, L, x, along, around,
    pad: pad && pos(padAlong) && pos(padAround) && pos(padT), padAlong, padAround, padT,
    shellOk: pos(OD) && pos(tn) && tn < OD / 2,
    attachmentOk: pos(along) && pos(around),
    lengthOk: pos(L),
    stationOk: pos(L) && Number.isFinite(x) && x >= 0,
  };
}

/**
 * Both views as HTML: a figure with two SVGs and a caption. `input` is the selected attachment's case;
 * `others` the other attachments' cases on the same shell, and `otherIndexes` their places in the vessel.
 * `theme` 'screen' (the app) or 'print' (the report). `interactive` (screen only) marks the dimensions
 * and the other attachments for editing and selecting. With no usable shell it returns a short message.
 */
export function buildVesselSketchHtml(input, { theme = 'screen', others = [], otherIndexes = null, interactive = false } = {}) {
  const scenes = vesselSketchScenes(input, { others, otherIndexes });
  if (!scenes) {
    return `<p class="vsketch__empty" data-role="vessel-sketch-empty">Enter the shell's outside diameter and thickness to see the sketch.</p>`;
  }
  const { g, ctx } = scenes;
  const notes = [];
  if (!g.attachmentOk) notes.push(`Enter the ${g.kind === 'RECTANGULAR' ? "attachment's length and width" : "attachment's outside diameter"} to draw it.`);
  if (!g.lengthOk) notes.push('No cylinder length given: the shell ends are not drawn to scale.');
  else if (!g.stationOk) notes.push('No attachment position given: it is drawn at mid-length.');
  const edit = interactive && theme === 'screen';
  if (edit) notes.push('Double-click a dimension to change it, or focus it and press Enter. Click another attachment to select it.');
  const draw = (scene) => renderScene(scene, { theme, interactive });
  return `<figure class="vsketch" data-role="vessel-sketch">
  <div class="vsketch__views">${draw(scenes.side)}${draw(scenes.end)}</div>
  <figcaption class="vsketch__caption">Sketch of the inputs, to scale except the ${ctx.count > 1 ? 'attachments\' height, which is' : 'attachment\'s height, which is'} not an input.${ctx.count > 1 ? ` The selected attachment${g.name ? `, ${esc(g.name)},` : ''} is highlighted and dimensioned.` : ''}${notes.length ? ` ${notes.map(esc).join(' ')}` : ''}</figcaption>
</figure>`;
}

/**
 * Modelling tool step C1: the two views as scenes, { side, end }, or null with no usable shell. The same scenes
 * draw the screen and the printed report; `otherIndexes` gives each other attachment the index a click selects.
 */
export function vesselSketchScenes(input, { others = [], otherIndexes = null } = {}) {
  const g = sketchGeometry(input);
  if (!g.shellOk) return null;
  const u = unitSystem(input);
  // A drawing label, not a result: 6 significant figures in SI (what was typed), 4 in US (78.74 in).
  const fmt = (mm) => `${Number(roundSig(mm / u.mmPer, u.id === 'SI' ? 6 : 4))}`;
  const len = (mm) => `${fmt(mm)} ${u.length}`;
  const rest = others.map((c, k) => ({ ...sketchGeometry(c), index: otherIndexes?.[k] ?? null, key: `other-${k}` })).filter((o) => o.attachmentOk);
  const ctx = { g, rest, count: 1 + others.length, len, fmt };
  return { g, ctx, side: sideScene(ctx), end: endScene(ctx) };
}

/** One sentence that says what the sketch shows, for screen readers. */
function describe(ctx, view) {
  const { g, len, count } = ctx;
  const noun = { ROUND: 'nozzle', TRUNNION: 'trunnion', RECTANGULAR: 'rectangular attachment' }[g.kind];
  const size = !g.attachmentOk ? 'of no size yet'
    : g.kind === 'RECTANGULAR' ? `${len(g.along)} along by ${len(g.around)} around` : `of outside diameter ${len(g.along)}`;
  const where = g.stationOk ? `, ${len(g.x)} from one end of a ${len(g.L)} cylinder` : '';
  const angle = g.angle ? `, ${Number(roundSig(g.angle, 6))}° around` : '';
  const pad = g.pad ? `, with a ${len(g.padT)} pad` : '';
  const many = count > 1 ? ` ${count} attachments on this shell; selected${g.name ? ` ${g.name}` : ''}:` : '';
  return `${view}: shell of outside diameter ${len(g.OD)} and thickness ${len(g.tn)}${g.ca ? ` (corrosion allowance ${len(g.ca)})` : ''};${many} ${noun} ${size}${where}${angle}${pad}.`;
}

/** Canvas step S2: what a screen reader says for an editable dimension (the renderer adds it on screen only). */
const editLabel = (field, label) => `${SKETCH_FIELD_NAMES[field]} ${label}: double-click or press Enter to change it`;
/** A dimension item that edits `field`. */
const dim = (field, x1, y1, x2, y2, label, extra = {}) => ({
  id: `dim-${field}`, kind: 'dimension', layer: 'dims', x1, y1, x2, y2, text: label, ...extra, field, label: editLabel(field, label),
});
const ln = (id, x1, y1, x2, y2, stroke, width = 1, dash = null, layer = 'base') => ({
  id, kind: 'line', layer, x1, y1, x2, y2, style: { stroke, width, ...(dash ? { dash } : {}) },
});
/** Canvas step S1: another attachment, as a group a click or Enter selects (when it has an index). */
function other(a, items) {
  if (a.index === null) return items;
  return [{ id: a.key, kind: 'group', layer: 'others', select: a.index, label: `Select ${a.name || 'this attachment'}`, items }];
}

/** An attachment's drawn height (not an input): enough to read, small next to the shell. The 3-D preview uses it too. */
export function stubHeight(g, OD) {
  if (!g.attachmentOk) return 0;
  const base = g.kind === 'RECTANGULAR' ? 0.5 * g.along : 0.6 * g.along;
  return Math.min(Math.max(base, 0.12 * OD), 0.45 * OD);
}
/** Where an attachment shows in the side view: sticking up, down, or as a footprint on the face. */
function sideFacing(angle) {
  const c = Math.cos(angle * DEG);
  if (c >= 0.7) return 'up';
  if (c <= -0.7) return 'down';
  return Math.sin(angle * DEG) > 0 ? 'front' : 'back';
}

function sideScene(ctx) {
  const { g, rest, len } = ctx;
  const W = 520;
  const OD = g.OD;
  const all = [g, ...rest].filter((a) => a.attachmentOk);
  const height = (a) => stubHeight(a, OD) + (a.pad ? a.padT : 0);
  const topExtra = Math.max(0, ...all.filter((a) => sideFacing(a.angle) === 'up').map(height));
  const bottomExtra = Math.max(0, ...all.filter((a) => sideFacing(a.angle) === 'down').map(height));
  const reach = Math.max(0, ...all.map((a) => (a.stationOk ? a.x : 0) + (a.pad ? a.padAlong : a.along) / 2));
  const Ld = g.lengthOk ? g.L : Math.max(3 * OD, 2 * (g.pad ? g.padAlong : g.along || 0) + OD, reach);
  const s = Math.min((W - 100) / Ld, 190 / (OD + topExtra + bottomExtra));
  const levels = (g.attachmentOk ? 1 : 0) + (g.pad && g.attachmentOk ? 1 : 0) + (g.stationOk ? 1 : 0);
  const x0 = 24;
  const xEnd = x0 + Ld * s;
  const yDims = 14 + levels * LEVEL + 6; // below the stacked dimensions
  const y0 = yDims + topExtra * s; // shell top
  const y1 = y0 + OD * s; // shell bottom
  const yL = y1 + bottomExtra * s + 24;
  const H = yL + 18;
  const yc = (y0 + y1) / 2;
  const stationOf = (a) => (a.stationOk ? a.x : Ld / 2);
  const items = [];

  // Shell, the wall's inner lines hidden, and the ends (dashed when the length is not given).
  items.push({ id: 'shell', kind: 'rect', layer: 'base', x: x0, y: y0, w: Ld * s, h: OD * s, style: { fill: 'fill', fillOpacity: 0.25, stroke: 'none' } });
  items.push(ln('shell-top', x0, y0, xEnd, y0, 'line', 1.4), ln('shell-bottom', x0, y1, xEnd, y1, 'line', 1.4));
  items.push(ln('wall-top', x0, y0 + g.tn * s, xEnd, y0 + g.tn * s, 'hidden', 1, '5 3'), ln('wall-bottom', x0, y1 - g.tn * s, xEnd, y1 - g.tn * s, 'hidden', 1, '5 3'));
  const endDash = g.lengthOk ? null : '3 3';
  items.push(ln('end-left', x0, y0, x0, y1, 'line', g.lengthOk ? 2.2 : 1.2, endDash), ln('end-right', xEnd, y0, xEnd, y1, 'line', g.lengthOk ? 2.2 : 1.2, endDash));
  items.push(ln('axis', x0 - 10, yc, xEnd + 10, yc, 'hidden', 0.8, '14 3 2 3'));

  /** One attachment in the side view: its items, and the y its dimensions' extension lines start from. */
  const attachment = (a, selected) => {
    const key = selected ? 'selected' : a.key;
    const layer = selected ? 'base' : 'others';
    const out = [];
    const cx = x0 + stationOf(a) * s;
    const half = (a.along / 2) * s;
    const stub = stubHeight(a, OD);
    const padT = a.pad ? a.padT : 0;
    const colour = selected ? 'att' : 'hidden';
    const strokeOf = { stroke: colour, width: selected ? 1.4 : 1 };
    const fillOf = { fill: colour, fillOpacity: a.solid ? 0.6 : (selected ? 0.25 : 0.15) };
    const facing = sideFacing(a.angle);
    const name = (x, y, anchor) => ({ id: `${key}-name`, kind: 'text', layer, x, y, text: a.name, size: 10, anchor, tag: true, style: { fill: colour } });
    if (facing === 'up' || facing === 'down') {
      const dir = facing === 'up' ? -1 : 1;
      const base = facing === 'up' ? y0 : y1;
      if (a.pad) {
        const hp = (a.padAlong / 2) * s;
        const yPad = facing === 'up' ? base - padT * s : base;
        out.push({ id: `${key}-pad`, kind: 'rect', layer, x: cx - hp, y: yPad, w: 2 * hp, h: Math.max(padT * s, 1.5), style: { fill: 'pad', fillOpacity: selected ? 0.55 : 0.3, stroke: 'pad', width: 1 } });
      }
      const yNear = base + dir * padT * s;
      const yFar = yNear + dir * stub * s;
      out.push({ id: `${key}-body`, kind: 'rect', layer, x: cx - half, y: Math.min(yNear, yFar), w: 2 * half, h: stub * s, style: { ...fillOf, ...strokeOf } });
      if (selected) out.push(ln(`${key}-axis`, cx, Math.min(yFar, y0) - 4, cx, Math.max(yFar, y1) + 6, 'hidden', 0.8, '14 3 2 3', layer));
      out.push(name(cx + half + 3, facing === 'up' ? yFar + 10 : yFar - 3, 'start'));
      return { items: out, from: facing === 'up' ? yFar : y0 };
    }
    // On the face: the footprint, foreshortened around the shell; behind the shell it is dashed.
    const sn = Math.abs(Math.sin(a.angle * DEG));
    const yAt = yc - (OD / 2) * Math.cos(a.angle * DEG) * s;
    const back = facing === 'back';
    const dash = back ? { dash: '4 3' } : {};
    const shape = (id, along, around, style) => {
      const rx = (along / 2) * s;
      const ry = Math.max((around / 2) * sn * s, 1.5);
      return a.kind === 'RECTANGULAR'
        ? { id, kind: 'rect', layer, x: cx - rx, y: yAt - ry, w: 2 * rx, h: 2 * ry, style: { ...style, ...dash } }
        : { id, kind: 'ellipse', layer, cx, cy: yAt, rx, ry, style: { ...style, ...dash } };
    };
    if (a.pad) out.push(shape(`${key}-pad`, a.padAlong, a.padAround, { fill: 'pad', fillOpacity: back ? 0 : 0.3, stroke: 'pad', width: 1 }));
    out.push(shape(`${key}-body`, a.along, a.around, back ? { fill: 'none', ...strokeOf } : { ...fillOf, ...strokeOf }));
    out.push(name(cx, yAt + 4, 'middle'));
    return { items: out, from: y0 };
  };
  for (const a of rest) items.push(...other(a, attachment(a, false).items));
  let level = 0;
  const levelY = () => yDims - 6 - (++level) * LEVEL + LEVEL / 2;
  if (g.attachmentOk) {
    const { items: own, from } = attachment(g, true);
    items.push(...own);
    const cx = x0 + stationOf(g) * s;
    const half = (g.along / 2) * s;
    const yA = levelY();
    const alongLabel = g.kind === 'RECTANGULAR' ? len(g.along) : `Ø${len(g.along)}`;
    items.push(dim(g.kind === 'RECTANGULAR' ? 'attachmentLength' : 'attachmentOutsideDiameter', cx - half, yA, cx + half, yA, alongLabel, { from }));
    if (g.pad) {
      const hp = (g.padAlong / 2) * s;
      const yP = levelY();
      const padLabel = `pad ${g.kind === 'RECTANGULAR' ? '' : 'Ø'}${len(g.padAlong)}`;
      items.push(dim(g.kind === 'RECTANGULAR' ? 'padLength' : 'padOutsideDiameter', cx - hp, yP, cx + hp, yP, padLabel, { from: sideFacing(g.angle) === 'up' ? y0 - g.padT * s : y0 }));
    }
    if (g.stationOk) {
      const yS = levelY();
      items.push(dim('attachmentStation', x0, yS, cx, yS, len(g.x), { from: y0, fromEnd: from }));
    }
  } else if (g.stationOk) {
    const yS = levelY();
    items.push(dim('attachmentStation', x0, yS, x0 + g.x * s, yS, len(g.x), { from: y0 }));
  }
  if (g.lengthOk) items.push(dim('cylinderLength', x0, yL, xEnd, yL, len(g.L), { from: y1 + bottomExtra * s }));
  items.push(dim('shellOutsideDiameter', xEnd + 30, y0, xEnd + 30, y1, `Ø${len(OD)}`, { fromX: xEnd }));
  return { view: 'side', width: W, height: H, title: 'Side view', label: describe(ctx, 'Side view'), selectAttribute: 'data-attachment', items };
}

function endScene(ctx) {
  const { g, rest, len } = ctx;
  const W = 320;
  const OD = g.OD;
  const all = [g, ...rest].filter((a) => a.attachmentOk);
  const ext = Math.max(0, ...all.map((a) => stubHeight(a, OD) + (a.pad ? a.padT : 0)));
  const Rtot = OD / 2 + ext;
  const s = Math.min((W - 120) / (2 * Rtot), 240 / (2 * Rtot));
  const dimsOnTop = g.attachmentOk && g.angle === 0;
  const levels = dimsOnTop ? 1 + (g.pad ? 1 : 0) : 0;
  const R = (OD / 2) * s;
  const Ri = (OD / 2 - g.tn) * s;
  const cx = 20 + Rtot * s; // room on the right for the thickness labels
  const top = 14 + levels * LEVEL + 6;
  const cy = top + Rtot * s;
  const yOD = cy + Rtot * s + 20;
  const H = yOD + 24;
  const items = [];

  items.push({ id: 'shell', kind: 'path', layer: 'base', d: `${circlePath(cx, cy, R)} ${circlePath(cx, cy, Ri)}`, style: { fill: 'fill', fillOpacity: 0.55, fillRule: 'evenodd', stroke: 'line', width: 1.4 } });
  if (g.ca > 0) {
    items.push({ id: 'corrosion', kind: 'circle', layer: 'base', cx, cy, r: (OD / 2 - g.tn + g.ca) * s, style: { fill: 'none', stroke: 'hidden', width: 1, dash: '4 3' } });
  }
  items.push(ln('axis-h', cx - Rtot * s - 6, cy, cx + Rtot * s + 6, cy, 'hidden', 0.8, '14 3 2 3'), ln('axis-v', cx, cy - Rtot * s - 6, cx, cy + Rtot * s + 6, 'hidden', 0.8, '14 3 2 3'));

  /** One attachment, drawn on top of the shell and turned to its angle: its items, and the y of its top. */
  const attachment = (a, selected) => {
    const key = selected ? 'selected' : a.key;
    const layer = selected ? 'base' : 'others';
    const padT = a.pad ? a.padT : 0;
    const Rp = R + padT * s;
    const colour = selected ? 'att' : 'hidden';
    const parts = [];
    if (a.pad) parts.push({ id: `${key}-pad`, kind: 'path', d: padBand(cx, cy, R, Rp, (a.padAround / 2) / (OD / 2)), style: { fill: 'pad', fillOpacity: selected ? 0.55 : 0.3, stroke: 'pad', width: 1 } });
    const hw = Math.min((a.around / 2) * s, Rp);
    const yTop = cy - Rp - stubHeight(a, OD) * s;
    const yEdge = cy - Math.sqrt(Math.max(0, Rp * Rp - hw * hw));
    parts.push({
      id: `${key}-body`, kind: 'path',
      d: `M ${r2(cx - hw)} ${r2(yTop)} L ${r2(cx - hw)} ${r2(yEdge)} A ${r2(Rp)} ${r2(Rp)} 0 0 1 ${r2(cx + hw)} ${r2(yEdge)} L ${r2(cx + hw)} ${r2(yTop)} Z`,
      style: { fill: colour, fillOpacity: a.solid ? 0.6 : (selected ? 0.25 : 0.15), stroke: colour, width: selected ? 1.4 : 1 },
    });
    const out = [{ id: `${key}-turn`, kind: 'group', layer, rotate: { angle: a.angle, cx, cy }, items: parts }];
    if (a.name) {
      const rl = cy - yTop + 9;
      out.push({ id: `${key}-name`, kind: 'text', layer, x: cx + rl * Math.sin(a.angle * DEG), y: cy - rl * Math.cos(a.angle * DEG) + 4, text: a.name, size: 10, anchor: 'middle', tag: true, style: { fill: colour } });
    }
    return { items: out, yTop };
  };
  for (const a of rest) items.push(...other(a, attachment(a, false).items));
  if (g.attachmentOk) {
    const { items: own, yTop } = attachment(g, true);
    items.push(...own);
    if (dimsOnTop) {
      const Rp = R + (g.pad ? g.padT : 0) * s;
      const hw = Math.min((g.around / 2) * s, Rp);
      let level = 0;
      const levelY = () => top - 6 - (++level) * LEVEL + LEVEL / 2;
      const yA = levelY();
      const aroundLabel = g.kind === 'RECTANGULAR' ? len(g.around) : `Ø${len(g.around)}`;
      items.push(dim(g.kind === 'RECTANGULAR' ? 'attachmentWidth' : 'attachmentOutsideDiameter', cx - hw, yA, cx + hw, yA, aroundLabel, { from: yTop }));
      if (g.pad) {
        const half = (g.padAround / 2) / (OD / 2);
        const hx = Rp * Math.sin(Math.min(half, Math.PI / 2));
        const yP = levelY();
        const padLabel = `pad ${len(g.padAround)} around`;
        items.push(dim(g.kind === 'RECTANGULAR' ? 'padWidth' : 'padOutsideDiameter', cx - hx, yP, cx + hx, yP, padLabel, { from: cy - Rp * Math.cos(Math.min(half, Math.PI / 2)) }));
      }
    } else {
      const label = `${Number(roundSig(g.angle, 6))}°`;
      items.push({ id: 'dim-attachmentAngle', kind: 'angle', layer: 'dims', cx, cy, r: R * 0.55, angle: g.angle, text: label, field: 'attachmentAngle', label: editLabel('attachmentAngle', label) });
    }
  }
  items.push(dim('shellOutsideDiameter', cx - R, yOD, cx + R, yOD, `Ø${len(OD)}`, { from: cy }));
  const k = Math.SQRT1_2;
  const tx = cx + R * k + 6;
  const ty = cy + R * k + 10;
  const tLabel = `t ${len(g.tn)}`;
  items.push({ id: 'dim-shellThickness', kind: 'text', layer: 'dims', x: tx, y: ty, text: tLabel, anchor: 'start', field: 'shellThickness', label: editLabel('shellThickness', tLabel) });
  if (g.ca > 0) {
    const caLabel = `CA ${len(g.ca)}`;
    items.push({ id: 'dim-corrosionAllowance', kind: 'text', layer: 'dims', x: tx, y: ty + FONT + 2, text: caLabel, anchor: 'start', field: 'corrosionAllowance', label: editLabel('corrosionAllowance', caLabel) });
  }
  return { view: 'end', width: W, height: H, title: 'End section', label: describe(ctx, 'End section'), selectAttribute: 'data-attachment', items };
}

/** A pad on the outside of the shell in the end section: half-angle `half` (radians) about the top. */
function padBand(cx, cy, Ri, Ro, half) {
  const a = Math.min(half, Math.PI - 1e-6);
  const large = 2 * a > Math.PI ? 1 : 0;
  const pt = (r, sign) => `${r2(cx + sign * r * Math.sin(a))} ${r2(cy - r * Math.cos(a))}`;
  return `M ${pt(Ri, -1)} A ${r2(Ri)} ${r2(Ri)} 0 ${large} 1 ${pt(Ri, 1)} L ${pt(Ro, 1)} A ${r2(Ro)} ${r2(Ro)} 0 ${large} 0 ${pt(Ro, -1)} Z`;
}

/**
 * Modelling tool step C2: what each editable dimension is. Lengths are stored in mm and shown in the case's units;
 * the angle is in degrees. None may be negative (min 0), as in the form; the pad and the cylinder length and
 * position may be blank.
 */
const OPTIONAL = new Set(['padOutsideDiameter', 'padLength', 'padWidth', 'cylinderLength', 'attachmentStation']);
export const WRC_SKETCH_FIELDS = Object.freeze(Object.fromEntries(Object.entries(SKETCH_FIELD_NAMES).map(([field, name]) => [field, Object.freeze({
  name, kind: field === 'attachmentAngle' ? 'angle' : 'length', min: 0, ...(OPTIONAL.has(field) ? { optional: true } : {}),
})])));

/** The selected attachment and the others, each as a case in `units` (the vessel's own when not given). */
function casesIn(vessel, units) {
  return vessel.attachments.map((_, i) => (units ? convertCaseUnits(caseFor(vessel, i), units) : caseFor(vessel, i)));
}

/**
 * Modelling tool step C2: the WRC adapter. Its model is the vessel ({ shell, attachments, active }); a click on
 * another attachment selects it (select = its index). commit writes the form box of the field and fires its input
 * event, so the form's units, checks, saving and undo all apply (INV-3).
 */
export const wrcVesselAdapter = Object.freeze({
  id: 'wrc-vessel',
  views: Object.freeze(['side', 'end']),
  readOnly: false,
  fields: WRC_SKETCH_FIELDS,
  scene(vessel, view, { units } = {}) {
    const cases = casesIn(vessel, units);
    const otherIndexes = cases.map((_, k) => k).filter((k) => k !== vessel.active);
    const scenes = vesselSketchScenes(cases[vessel.active], { others: otherIndexes.map((k) => cases[k]), otherIndexes });
    return scenes ? scenes[view] ?? null : null;
  },
  value(vessel, field, units) {
    const c = casesIn(vessel, units)[vessel.active];
    const stored = c[field];
    if (stored === '' || stored === null || stored === undefined) return '';
    const shown = WRC_SKETCH_FIELDS[field]?.kind === 'length' ? toDisplay('length', stored, unitSystem(c)) : Number(stored);
    return Number.isFinite(Number(shown)) ? String(shown) : '';
  },
  /** Writes the form box of `field` and fires its input event; true when it wrote (an unchanged value writes nothing). */
  commit(field, text, root = globalThis.document) {
    const box = root?.querySelector?.(`[data-k="${field}"]`);
    if (!box || box.value === text) return false;
    box.value = text;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  },
  selected(vessel, index) {
    return Number.isInteger(index) && index >= 0 && index < vessel.attachments.length ? { ...vessel, active: index } : vessel;
  },
  /** The inputs for undo (step K2): the shell and the attachments, without which attachment or load case is selected. */
  snapshot(vessel) {
    return JSON.stringify({
      shell: vessel.shell,
      attachments: vessel.attachments.map((a) => {
        const copy = { ...a };
        delete copy.activeCase;
        return copy;
      }),
    });
  },
});
