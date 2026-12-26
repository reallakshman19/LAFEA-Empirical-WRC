/** The colour scale beside a result view: the field's name and unit, its lowest and highest value, and the colours between, the ones the mesh is drawn with. */
import { lafeaFieldColor } from './diagnostic-field-display.js';

export const LAFEA_COLOUR_SCALE_ROLE = 'lafea-result-colour-scale';
const STOPS = 24; const TICKS = 5;
const NAMES = Object.freeze({ DISPLACEMENT_MAGNITUDE: 'Displacement' });

/** 'DISPLACEMENT_MAGNITUDE/LC1' → 'Displacement, load case LC1'. */
export function resultFieldWords(fieldId) {
  const [quantity, loadCase] = String(fieldId).split('/');
  return `${NAMES[quantity] ?? quantity}${loadCase ? `, load case ${loadCase}` : ''}`;
}
const text = (value) => (value === 0 ? '0' : String(Number(value.toPrecision(3))));
const css = (value, map) => `rgb(${lafeaFieldColor(value, map).map((v) => Math.round(255 * v)).join(' ')})`;

/** What the scale says: { title, unit, stops: [css colours, lowest first], ticks: [{ share, text }] }. */
export function resultColourScale(field) {
  const { minimum, maximum } = field.bounds; const flat = maximum === minimum;
  return Object.freeze({
    title: resultFieldWords(field.fieldId), unit: field.units,
    stops: Array.from({ length: STOPS + 1 }, (_, i) => css(flat ? 0.5 : i / STOPS, field.colorMapId)),
    ticks: flat ? [{ share: 0, text: text(minimum) }] : Array.from({ length: TICKS }, (_, i) => { const share = i / (TICKS - 1); return { share, text: text(minimum + share * (maximum - minimum)) }; }),
  });
}

/** Draws it in the top right corner of `root`, in place of one already there; null takes it away. */
export function renderResultColourScale(root, field) {
  root.querySelector?.(`[data-role="${LAFEA_COLOUR_SCALE_ROLE}"]`)?.remove();
  if (!field) return null;
  const scale = resultColourScale(field); const doc = root.ownerDocument;
  const make = (tag, style, words = '') => { const el = doc.createElement(tag); Object.assign(el.style, style); if (words) el.textContent = words; return el; };
  const box = make('div', { position: 'absolute', top: '8px', right: '8px', zIndex: '4', pointerEvents: 'none', padding: '6px 8px', borderRadius: '6px', background: 'rgba(5, 10, 18, 0.82)', color: '#e2e8f0', font: '12px/1.3 system-ui, sans-serif' });
  box.dataset.role = LAFEA_COLOUR_SCALE_ROLE; box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `Colours: ${scale.title}, from ${scale.ticks[0].text} to ${scale.ticks.at(-1).text} ${scale.unit}`);
  const bar = make('div', { position: 'relative', height: '110px', width: '12px', marginTop: '6px', background: `linear-gradient(to top, ${scale.stops.join(', ')})` });
  for (const { share, text: words } of scale.ticks) bar.append(make('span', { position: 'absolute', left: '18px', bottom: `calc(${100 * share}% - 8px)`, whiteSpace: 'nowrap' }, words));
  box.append(make('div', { paddingRight: '30px' }, `${scale.title}, ${scale.unit}`), bar);
  root.append(box);
  return box;
}
