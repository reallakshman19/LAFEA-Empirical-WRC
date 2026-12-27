/**
 * Pipe shoe, the plan on the form: the plates seen from above, each one to pick and drag (shoe-panel.js). The sketch
 * beside the results is another drawing (shoe-sketch.js). Pure: an SVG string, no DOM.
 */
import { esc } from '../ui-kit/fields.js';
import { plateRectangles } from './shoe-weld.js';

const fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '—');

/** How the plan is scaled: the centre (cx, cy) and mm → view units (k) that fit the plates and the pad. */
export function planView(plates, pad) {
  const rects = plateRectangles(plates);
  const xs = rects.flatMap((r) => [r.x0, r.x1]);
  const ys = rects.flatMap((r) => [r.y0, r.y1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const spanX = Math.max(Math.max(...xs) - Math.min(...xs), pad ? Number(pad.length) : 0, 1);
  const spanY = Math.max(Math.max(...ys) - Math.min(...ys), pad ? Number(pad.width) : 0, 1);
  return { cx, cy, k: Math.min(300 / spanX, 140 / spanY) };
}

/** True when every plate has a place and a size: one blank number would put NaN in the drawing. */
export const planDrawable = (plates) => plates.every((p) => ['x', 'y', 'length', 'thickness'].every((k) => Number.isFinite(Number(p[k]))));

/** The shoe's plates seen from above: x along the pipe, y around it, in a 320 × 170 view. Each plate can be focused. */
export function planSvg(plates, pad, { view, selectedId = null } = {}) {
  if (!planDrawable(plates)) return '<p class="wrc__fieldhelp" data-role="shoe-plan-blank">The plates cannot be drawn: a dimension is blank.</p>';
  const rects = plateRectangles(plates);
  const { cx, cy, k } = view ?? planView(plates, pad);
  const X = (x) => 160 + (x - cx) * k;
  const Y = (y) => 80 - (y - cy) * k;
  const padRect = pad ? `<rect class="shoe__pad" x="${X(cx - pad.length / 2)}" y="${Y(cy + pad.width / 2)}" width="${pad.length * k}" height="${pad.width * k}"/>` : '';
  const name = (p, i) => `${p.kind === 'web' ? 'Web' : 'Gusset'} ${i + 1}`;
  const plateRects = rects.map((r, i) => {
    const p = plates[i];
    const label = `${name(p, i)}: ${fmt(Number(p.length), 0)} × ${fmt(Number(p.thickness), 1)} mm at ${fmt(Number(p.x), 0)}, ${fmt(Number(p.y), 0)}. Drag or use the arrow keys to move it; Delete takes it away; Enter types its size.`;
    return `<rect class="shoe__plate shoe__plate--${p.kind}${p.id === selectedId ? ' is-selected' : ''}" data-plate-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(label)}"
      x="${X(r.x0)}" y="${Y(r.y1)}" width="${Math.max((r.x1 - r.x0) * k, 2)}" height="${Math.max((r.y1 - r.y0) * k, 2)}"><title>${esc(label)}</title></rect>`;
  }).join('');
  return `<svg class="shoe__plan" viewBox="0 0 320 170" role="group" aria-label="Plan of the shoe: ${rects.length} plates${pad ? ' on a pad' : ''}. Along the pipe is left to right.">
    ${padRect}${plateRects}
    <text x="4" y="166" class="shoe__axis">along the pipe →</text></svg>`;
}
