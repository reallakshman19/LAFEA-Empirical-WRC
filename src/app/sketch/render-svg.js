/**
 * Modelling tool spec, core step C1: a scene (scene.js) as an SVG string. Pure: no DOM.
 *
 * renderScene(scene, { theme, interactive }) resolves the palette keys for the theme ('screen' or 'print') and
 * draws every item in order, with the kit's pieces (svg-kit.js). The WRC sketch is drawn this way since C1, and
 * the output is byte for byte what it drew before (scripts/wrc-drawing-freeze-check.mjs).
 *
 * `interactive` (on screen only; the printed report never has it) adds what the app needs to act on an item:
 * - an item with a field: data-field, class vsketch__edit, tabindex, role button and its label as aria-label;
 * - a group with select: wrapped in <g selectAttribute="select" class="vsketch__att" ...> with its label.
 *
 * Layout rules the drawings rely on:
 * - each top-level item is one line of the SVG body;
 * - a group with `rotate` is drawn on one line, inside <g transform="rotate(...)"> unless the angle is 0;
 * - any other group's children are drawn as lines of their own (wrapped when it selects something);
 * - a text with no text draws an empty line.
 */
import { FONT, PALETTES, dimension, esc, line, r2, svg } from './svg-kit.js';

const paint = (key, p) => (key === 'none' ? 'none' : p[key]);

/** fill, fill-opacity, fill-rule, then stroke and stroke-width, then the dash, as the drawings have them. */
function paintAttrs(style = {}, p) {
  let out = '';
  if (style.fill !== undefined) out += ` fill="${paint(style.fill, p)}"`;
  if (style.fillOpacity !== undefined) out += ` fill-opacity="${style.fillOpacity}"`;
  if (style.fillRule !== undefined) out += ` fill-rule="${style.fillRule}"`;
  if (style.stroke === 'none') out += ' stroke="none"';
  else if (style.stroke !== undefined) out += ` stroke="${paint(style.stroke, p)}" stroke-width="${style.width ?? 1}"`;
  if (style.dash) out += ` stroke-dasharray="${style.dash}"`;
  return out;
}

/** The attributes that make an item editable on screen (none in print). */
function editAttrs(item, on) {
  return on && item.field ? ` data-field="${item.field}" class="vsketch__edit" tabindex="0" role="button" aria-label="${esc(item.label)}"` : '';
}

/** One item as the lines of the SVG body it makes (most make one). */
function draw(item, ctx) {
  const { p, on } = ctx;
  const s = item.style ?? {};
  switch (item.kind) {
    case 'line':
      return [line(item.x1, item.y1, item.x2, item.y2, paint(s.stroke ?? 'line', p), s.width ?? 1, s.dash ?? null)];
    case 'rect':
      return [`<rect x="${r2(item.x)}" y="${r2(item.y)}" width="${r2(item.w)}" height="${r2(item.h)}"${paintAttrs(s, p)}/>`];
    case 'ellipse':
      return [`<ellipse cx="${r2(item.cx)}" cy="${r2(item.cy)}" rx="${r2(item.rx)}" ry="${r2(item.ry)}"${paintAttrs(s, p)}/>`];
    case 'circle':
      return [`<circle cx="${r2(item.cx)}" cy="${r2(item.cy)}" r="${r2(item.r)}"${paintAttrs(s, p)}/>`];
    case 'path':
      return [`<path d="${item.d}"${paintAttrs(s, p)}/>`];
    case 'text': {
      if (!item.text) return [''];
      const t = `<text x="${r2(item.x)}" y="${r2(item.y)}" font-size="${item.size ?? FONT}" fill="${paint(s.fill ?? 'text', p)}" text-anchor="${item.anchor ?? 'middle'}"${item.tag ? ` data-name="${esc(item.text)}"` : ''}>${esc(item.text)}</text>`;
      return [on && item.field ? `<g${editAttrs(item, on)}>${t}</g>` : t];
    }
    case 'dimension': {
      const opts = { edit: editAttrs(item, on) };
      for (const k of ['from', 'fromEnd', 'fromX']) if (item[k] !== undefined) opts[k] = item[k];
      return [dimension(item.x1, item.y1, item.x2, item.y2, item.text, p, opts)];
    }
    case 'angle':
      return [angleArc(item, p, on)];
    case 'glyph':
      return [glyph(item, p, on)];
    case 'group': {
      const children = (item.items ?? []).flatMap((child) => draw(child, ctx));
      if (item.rotate) {
        const body = children.join('');
        const { angle, cx, cy } = item.rotate;
        return [angle ? `<g transform="rotate(${r2(angle)} ${r2(cx)} ${r2(cy)})">${body}</g>` : body];
      }
      if (on && item.select !== undefined) {
        return [`<g ${ctx.selectAttribute}="${esc(item.select)}" class="vsketch__att" tabindex="0" role="button" aria-label="${esc(item.label)}">`, ...children, '</g>'];
      }
      return children;
    }
    default:
      return [];
  }
}

/** An angle from the top to `angle` (degrees, clockwise), as an arc with its value. */
function angleArc(item, p, on) {
  const { cx, cy, r } = item;
  const a = (item.angle * Math.PI) / 180;
  const large = item.angle > 180 ? 1 : 0;
  const x = cx + r * Math.sin(a);
  const y = cy - r * Math.cos(a);
  const mid = a / 2;
  return `<path d="M ${r2(cx)} ${r2(cy - r)} A ${r2(r)} ${r2(r)} 0 ${large} 1 ${r2(x)} ${r2(y)}" fill="none" stroke="${p.dim}" stroke-width="1"/>
    <g data-dim="${esc(item.text)}"${editAttrs(item, on)}><text x="${r2(cx + (r - 12) * Math.sin(mid))}" y="${r2(cy - (r - 12) * Math.cos(mid) + 4)}" font-size="${FONT}" fill="${p.dim}" text-anchor="middle">${esc(item.text)}</text></g>`;
}

/** A small marker: a dot, a cross or a square of `size` pixels, centred on (x, y). */
function glyph(item, p, on) {
  const { x, y } = item;
  const h = item.size / 2;
  const colour = paint(item.style?.stroke ?? 'dim', p);
  const body = item.shape === 'dot'
    ? `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(h)}" fill="${colour}"/>`
    : item.shape === 'square'
      ? `<rect x="${r2(x - h)}" y="${r2(y - h)}" width="${r2(2 * h)}" height="${r2(2 * h)}" fill="none" stroke="${colour}" stroke-width="1"/>`
      : `${line(x - h, y - h, x + h, y + h, colour, 1)}${line(x - h, y + h, x + h, y - h, colour, 1)}`;
  return `<g data-glyph="${item.shape}"${editAttrs(item, on)}>${body}</g>`;
}

/** The scene as an SVG string. `interactive` counts only on screen. */
export function renderScene(scene, { theme = 'screen', interactive = false } = {}) {
  const ctx = {
    p: PALETTES[theme] ?? PALETTES.screen,
    on: interactive && theme === 'screen',
    selectAttribute: scene.selectAttribute ?? 'data-select',
  };
  const body = scene.items.flatMap((item) => draw(item, ctx));
  return svg(scene.title, scene.width, scene.height, body, scene.label, scene.view);
}
