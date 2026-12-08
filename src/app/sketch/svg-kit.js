/**
 * Shared drawing step K1: the pieces every sketch is drawn with, on the WRC side (vessel-sketch.js) and, from
 * step K3, the LAFEA side. Pure: each function returns SVG text and nothing here reads a model.
 *
 * This folder (src/app/sketch/) holds no engine code: it imports nothing from wrc/, lafea/, project/ or core/
 * (scripts/wrc-sketch-kit-source-guard.mjs), so a drawing can never change a result.
 *
 * The dimension lines (extension lines, arrowheads, a label that reads upright) are adapted from Pdf-Hub, MIT
 * licence: github.com/reallakshman19/Pdf-Hub, frontend/src/components/annotations/DimensionNode.tsx at commit
 * 74fcb94. Moved here unchanged from vessel-sketch.js.
 */

/** Colours: the app's dark theme on screen, black on white in the printed report. */
export const PALETTES = Object.freeze({
  screen: Object.freeze({
    line: 'var(--ui-text-soft, #c9d6ea)', hidden: 'var(--ui-muted, #8ea2c0)', fill: 'var(--ui-control-line, #2b4a78)',
    att: 'var(--ui-accent, #4c8dff)', pad: 'var(--ui-warn, #c99a2e)', dim: 'var(--ui-warn-text, #e0b955)',
    text: 'var(--ui-text, #dbe5f4)', badge: 'var(--ui-panel, #07101f)',
  }),
  print: Object.freeze({
    line: '#222', hidden: '#777', fill: '#cfd8e6', att: '#2f5fb3', pad: '#b07d10', dim: '#9a1c1c', text: '#111', badge: '#fff',
  }),
});

export const FONT = 11; // px
export const ARROW = 7; // px, arrowhead length

export const r2 = (v) => Math.round(v * 100) / 100;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function svg(title, W, H, body, label, view) {
  return `<svg class="vsketch__view" data-view="${view}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${r2(H)}" width="${W}" height="${r2(H)}" role="img" aria-label="${esc(label)}">
  <title>${esc(title)}</title>
  ${body.join('\n  ')}
  <text x="4" y="${r2(H - 4)}" font-size="${FONT}" fill="currentColor" opacity="0.7">${esc(title)}</text>
</svg>`;
}

export function line(x1, y1, x2, y2, stroke, width = 1, dash = null) {
  return `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}

export function text(x, y, s, p, anchor = 'middle') {
  return `<text x="${r2(x)}" y="${r2(y)}" font-size="${FONT}" fill="${p.text}" text-anchor="${anchor}">${esc(s)}</text>`;
}

export function circlePath(cx, cy, r) {
  return `M ${r2(cx - r)} ${r2(cy)} A ${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)} A ${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)} Z`;
}

/**
 * Where a dimension's label badge sits: its centre (mx, my), width w, height h, and turn deg (degrees). The label
 * reads left to right, or bottom to top on a vertical dimension. When it is wider than a horizontal dimension, it
 * sits just past the right-hand end instead of over the arrows. Shared with hit-testing (hit.js, step C1).
 */
export function dimensionBadge(x1, y1, x2, y2, label) {
  const vertical = Math.abs(x2 - x1) < 1e-9;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const length = Math.hypot(x2 - x1, y2 - y1);
  let deg = (angle * 180) / Math.PI;
  if (deg > 90 || deg <= -90) deg += 180;
  if (vertical) deg = -90;
  const w = label.length * FONT * 0.58 + 8;
  const outside = !vertical && w > length - 4;
  const mx = outside ? Math.max(x1, x2) + w / 2 + 4 : (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return { mx, my, w, h: FONT + 6, deg };
}

/**
 * A dimension from (x1, y1) to (x2, y2), horizontal or vertical: extension lines back to the part
 * (`from` is the y they start at for a horizontal one, `fromX` the x for a vertical one; `fromEnd`
 * overrides `from` at the second point), arrowheads at both ends and the label in a badge at the middle,
 * upright. Adapted from Pdf-Hub's DimensionNode (see the file header).
 */
export function dimension(x1, y1, x2, y2, label, p, { from, fromEnd, fromX, edit = '' } = {}) {
  const parts = [];
  const vertical = Math.abs(x2 - x1) < 1e-9;
  if (vertical && fromX !== undefined) {
    parts.push(line(fromX + 3, y1, x1 + 4, y1, p.dim, 0.8), line(fromX + 3, y2, x2 + 4, y2, p.dim, 0.8));
  } else if (from !== undefined) {
    const sign = Math.sign(y1 - from) || -1;
    parts.push(line(x1, from + sign * 3, x1, y1 + sign * 4, p.dim, 0.8), line(x2, (fromEnd ?? from) + sign * 3, x2, y2 + sign * 4, p.dim, 0.8));
  }
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const length = Math.hypot(x2 - x1, y2 - y1);
  parts.push(line(x1, y1, x2, y2, p.dim, 1));
  if (length > 2 * ARROW + 2) {
    const head = (x, y, dir) => {
      const a = angle + (dir > 0 ? 0 : Math.PI);
      return `<polygon points="${r2(x)},${r2(y)} ${r2(x + Math.cos(a + 0.45) * ARROW)},${r2(y + Math.sin(a + 0.45) * ARROW)} ${r2(x + Math.cos(a - 0.45) * ARROW)},${r2(y + Math.sin(a - 0.45) * ARROW)}" fill="${p.dim}"/>`;
    };
    parts.push(head(x1, y1, 1), head(x2, y2, -1));
  }
  const { mx, my, w, deg } = dimensionBadge(x1, y1, x2, y2, label);
  parts.push(`<g transform="translate(${r2(mx)} ${r2(my)}) rotate(${r2(deg)})" data-dim="${esc(label)}"${edit}>
    <rect x="${r2(-w / 2)}" y="${-(FONT / 2 + 3)}" width="${r2(w)}" height="${FONT + 6}" rx="3" fill="${p.badge}" stroke="${p.dim}" stroke-width="0.8"/>
    <text x="0" y="${r2(FONT / 2 - 1.5)}" font-size="${FONT}" fill="${p.dim}" text-anchor="middle">${esc(label)}</text></g>`);
  return parts.join('');
}
