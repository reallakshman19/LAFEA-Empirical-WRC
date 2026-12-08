/**
 * Modelling tool spec, core step C1: what is under the pointer, and the keyboard order. Pure: no DOM.
 *
 * - boundsOf(item): the item's box in drawing pixels { x0, y0, x1, y1 } (a group's is its children's, turned
 *   with it), or null when it has no extent;
 * - hitTest(scene, x, y, tolerancePx): the top-most interactive item (scene.js isInteractive) whose box is
 *   within the tolerance of the point; a dimension also counts its line. Items that cannot be acted on are
 *   never returned, even when they are on top;
 * - tabOrder(scenes): the interactive items in reading order: by view (in the order given), then top to
 *   bottom, then left to right; ties keep the drawing order, so the order is stable.
 */
import { dimensionBadge, FONT } from './svg-kit.js';
import { isInteractive } from './scene.js';

const DEG = Math.PI / 180;
const box = (xs, ys) => (xs.length ? { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } : null);
const ofPoints = (pts) => box(pts.map((q) => q[0]), pts.map((q) => q[1]));

/** Points along an SVG arc (endpoint form, SVG 1.1 appendix F.6.5), so a path's box includes its bulge. */
function arcPoints(x1, y1, rxIn, ryIn, phiDeg, large, sweep, x2, y2, n = 16) {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [[x2, y2]];
  const c = Math.cos(phiDeg * DEG);
  const s = Math.sin(phiDeg * DEG);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const xp = c * dx + s * dy;
  const yp = -s * dx + c * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * yp) / ry;
  const cyp = (-k * ry * xp) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2;
  const cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const t = t1 + (dt * i) / n;
    pts.push([cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c]);
  }
  return pts;
}

/** The points a path passes through (M, L, H, V, A and Z; absolute commands, as the sketches write them). */
export function pathPoints(d) {
  const tokens = String(d).match(/[MLHVAZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/giu) ?? [];
  const pts = [];
  let cmd = '';
  let at = [0, 0];
  let start = [0, 0];
  for (let i = 0; i < tokens.length;) {
    if (/^[a-z]$/iu.test(tokens[i])) { cmd = tokens[i].toUpperCase(); i += 1; if (cmd === 'Z') { at = start; continue; } }
    const n = (k) => Number(tokens[i + k]);
    if (cmd === 'M' || cmd === 'L') { at = [n(0), n(1)]; if (cmd === 'M') start = at; pts.push(at); i += 2; if (cmd === 'M') cmd = 'L'; }
    else if (cmd === 'H') { at = [n(0), at[1]]; pts.push(at); i += 1; }
    else if (cmd === 'V') { at = [at[0], n(0)]; pts.push(at); i += 1; }
    else if (cmd === 'A') { pts.push(...arcPoints(at[0], at[1], n(0), n(1), n(2), n(3), n(4), n(5), n(6))); at = [n(5), n(6)]; i += 7; }
    else i += 1;
  }
  return pts;
}

/** A text's box: a rough width from the character count, like the dimension badges. */
function textBox(x, y, text, size = FONT, anchor = 'middle') {
  const w = String(text).length * size * 0.58;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
  return { x0: left, y0: y - size * 0.8, x1: left + w, y1: y + size * 0.25 };
}

/** The four corners of a box turned by `deg` about (cx, cy), as a box again. */
function turned(b, deg, cx, cy) {
  if (!b || !deg) return b;
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return ofPoints([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]
    .map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]));
}

/** The badge of a dimension as a box (a vertical dimension's badge stands on its end). */
function badgeBox(item) {
  const { mx, my, w, h, deg } = dimensionBadge(item.x1, item.y1, item.x2, item.y2, item.text);
  return turned({ x0: mx - w / 2, y0: my - h / 2, x1: mx + w / 2, y1: my + h / 2 }, deg, mx, my);
}

export function boundsOf(item) {
  switch (item?.kind) {
    case 'line': return ofPoints([[item.x1, item.y1], [item.x2, item.y2]]);
    case 'rect': return { x0: item.x, y0: item.y, x1: item.x + item.w, y1: item.y + item.h };
    case 'ellipse': return { x0: item.cx - item.rx, y0: item.cy - item.ry, x1: item.cx + item.rx, y1: item.cy + item.ry };
    case 'circle': return { x0: item.cx - item.r, y0: item.cy - item.r, x1: item.cx + item.r, y1: item.cy + item.r };
    case 'path': { const pts = pathPoints(item.d); return pts.length ? ofPoints(pts) : null; }
    case 'text': return item.text ? textBox(item.x, item.y, item.text, item.size, item.anchor) : null;
    case 'dimension': {
      const b = badgeBox(item);
      return box([b.x0, b.x1, item.x1, item.x2], [b.y0, b.y1, item.y1, item.y2]);
    }
    case 'angle': {
      const mid = (item.angle * DEG) / 2;
      return textBox(item.cx + (item.r - 12) * Math.sin(mid), item.cy - (item.r - 12) * Math.cos(mid) + 4, item.text);
    }
    case 'glyph': return { x0: item.x - item.size / 2, y0: item.y - item.size / 2, x1: item.x + item.size / 2, y1: item.y + item.size / 2 };
    case 'group': {
      const parts = (item.items ?? []).map(boundsOf).filter(Boolean);
      if (!parts.length) return null;
      const b = box(parts.flatMap((q) => [q.x0, q.x1]), parts.flatMap((q) => [q.y0, q.y1]));
      return item.rotate ? turned(b, item.rotate.angle, item.rotate.cx, item.rotate.cy) : b;
    }
    default: return null;
  }
}

const distanceToBox = (b, x, y) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
function distanceToSegment(x1, y1, x2, y2, x, y) {
  const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  const t = L2 ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / L2)) : 0;
  return Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1)));
}

/** How far the point is from the item: 0 on it. A dimension is its badge or its line. */
function distanceTo(item, x, y) {
  if (item.kind === 'dimension') {
    return Math.min(distanceToBox(badgeBox(item), x, y), distanceToSegment(item.x1, item.y1, item.x2, item.y2, x, y));
  }
  const b = boundsOf(item);
  return b ? distanceToBox(b, x, y) : Infinity;
}

/** The interactive items with the turn of every group above them, in draw order. */
function interactiveItems(items, turns = [], out = []) {
  for (const item of items ?? []) {
    if (isInteractive(item)) out.push({ item, turns });
    if (item.kind === 'group') interactiveItems(item.items, item.rotate ? [...turns, item.rotate] : turns, out);
  }
  return out;
}

/** The point in the item's own drawing frame: undo the turns of the groups it is in. */
function untwist(x, y, turns) {
  let p = [x, y];
  for (const t of [...turns].reverse()) {
    const c = Math.cos(-t.angle * DEG);
    const s = Math.sin(-t.angle * DEG);
    p = [t.cx + (p[0] - t.cx) * c - (p[1] - t.cy) * s, t.cy + (p[0] - t.cx) * s + (p[1] - t.cy) * c];
  }
  return p;
}

export function hitTest(scene, x, y, tolerancePx = 4) {
  const list = interactiveItems(scene.items);
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const { item, turns } = list[i];
    const [px, py] = untwist(x, y, turns);
    if (distanceTo(item, px, py) <= tolerancePx) return item;
  }
  return null;
}

export function tabOrder(scenes) {
  const list = Array.isArray(scenes) ? scenes : [scenes];
  return list.flatMap((scene, v) => interactiveItems(scene.items)
    .map(({ item }, k) => ({ item, b: boundsOf(item) ?? { x0: 0, y0: 0 }, v, k }))
    .sort((a, b) => Math.round(a.b.y0) - Math.round(b.b.y0) || Math.round(a.b.x0) - Math.round(b.b.x0) || a.k - b.k)
    .map(({ item }) => ({ view: scene.view, id: item.id })));
}

