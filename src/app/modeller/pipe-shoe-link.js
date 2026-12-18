/**
 * Decision 25, batch 5b: "Open in modeller" both ways (step L3). The Pipe shoe tab's shoe becomes a model here, and
 * the shoe in a model goes back to the tab; an edit in either place is the same shoe (SHOE-B5-AC1: the round trip is
 * exact, scripts/shoe-open-in-modeller-check.mjs).
 *
 * What travels, both ways: the pipe's outside diameter and wall; each plate's kind, plan position, length and
 * thickness; the shoe's height; the pad (on or off, its length, width and thickness); the weld leg (the weld
 * feature's size, batch 5c2; a model without the weld feature leaves the tab's leg as it is). Nothing else: the
 * loads, materials and criteria stay on the tab. When the plates that come back are not the arrangement's, the
 * shoe becomes its own plates, as an edit on the tab's plan view makes it.
 *
 * Exact: the plates, the pad's length and thickness, and the pipe come back bit for bit. Two numbers are read
 * through a calculation: the height (the plates' depth less the overlap the trim needs) and the pad's width (from
 * the chord its flat footprint is). Those are rounded to 1e-9 mm, so any number typed to 9 decimals comes back as
 * typed.
 * Pure; no DOM. Units: mm and degrees.
 */
import { createDocument, createEvaluator } from './document.js';
import { operations } from './analytic-operations.js';
import { buildAssembly } from './assembly-recipes.js';
import { footprintBox } from './pipe-shoe-recipe.js';
import { modellerShoe } from './pipe-shoe-source.js';
import { normalizeShoeCase, shoePlates } from '../shoe/shoe-case.js';
import { editablePlates } from '../shoe/shoe-edit.js';

export const SHOE_PREFIX = 'shoe';
export const PIPE_IDS = Object.freeze({ section: 'pipe-section', path: 'pipe-path', pipe: 'pipe' });
/** Where a shoe opened from the tab sits: half way along the pipe, underneath it. */
export const SHOE_PLACE = Object.freeze({ station: 0.5, azimuth: 180 });

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
/** A number read through a calculation, to 1e-9 mm. */
export const clean = (v) => (Number.isFinite(v) ? Number(v.toFixed(9)) + 0 : v);

/** The pipe's length: the shoe (or its pad, if longer) along the pipe, plus its outside diameter each side, to 10 mm. */
export function shoePipeLength(shoe) {
  const plates = Array.isArray(shoe.plates) ? shoe.plates : [];
  const box = plates.length ? footprintBox(plates.map((p) => ({ ...p, x: num(p.x), y: num(p.y) }))) : null;
  const along = Math.max(box && Number.isFinite(box.x1 - box.x0) ? box.x1 - box.x0 : 0, shoe.pad && num(shoe.pad.length) > 0 ? num(shoe.pad.length) : 0);
  return Math.ceil((along + 2 * num(shoe.outsideDiameter)) / 10) * 10;
}

/**
 * The model of a shoe case: a straight pipe (the case's outside diameter and wall) with the shoe half way along it,
 * underneath. Returns { features, attachment, pad, prefix }; throws a plain Error when the shoe cannot be built.
 */
export function shoeModel(rawCase) {
  const c = normalizeShoeCase(rawCase);
  const shoe = modellerShoe(c);
  const od = num(c.pipe.outsideDiameter);
  const wall = num(c.pipe.wall);
  if (!(od > 0) || !(wall > 0) || wall >= od / 2) throw new Error('The pipe needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  const pipe = [
    { id: PIPE_IDS.section, op: 'annulus', params: { outerRadius: od / 2, thickness: wall }, inputs: [] },
    { id: PIPE_IDS.path, op: 'line-path', params: { length: shoePipeLength(shoe) }, inputs: [] },
    { id: PIPE_IDS.pipe, op: 'sweep-annulus', params: {}, inputs: [PIPE_IDS.section, PIPE_IDS.path] },
  ];
  const values = createEvaluator(operations).evaluate(createDocument(pipe, 0)).values;
  const recipe = buildAssembly({ kind: 'pipe-shoe', host: PIPE_IDS.pipe, prefix: SHOE_PREFIX, ...SHOE_PLACE, shoe }, pipe, values);
  return { features: [...pipe, ...recipe.features, ...(recipe.updates ?? [])], attachment: recipe.attachment, pad: recipe.pad, prefix: SHOE_PREFIX };
}

/** The prefixes of the pipe shoes in a model (a `-placed` placement with its `-plate-1` and `-attachment`). */
export function shoePrefixes(features) {
  const ids = new Set(features.map((f) => f.id));
  return features
    .filter((f) => f.op === 'place-on-surface' && f.id.endsWith('-placed'))
    .map((f) => f.id.slice(0, -'-placed'.length))
    .filter((p) => p && ids.has(`${p}-plate-1`) && ids.has(`${p}-attachment`));
}

/** A rectangle's size and middle from its points (JSON), or null when it is not a rectangle square to the axes. */
function rectangle(points) {
  let pts;
  try { pts = JSON.parse(points); } catch { return null; }
  if (!Array.isArray(pts) || pts.length !== 4 || !pts.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite))) return null;
  const xs = [...new Set(pts.map((q) => q[0]))];
  const ys = [...new Set(pts.map((q) => q[1]))];
  if (xs.length !== 2 || ys.length !== 2) return null;
  const corners = new Set(pts.map((q) => `${q[0]},${q[1]}`));
  if (corners.size !== 4) return null;
  const [x0, x1] = xs.sort((a, b) => a - b);
  const [y0, y1] = ys.sort((a, b) => a - b);
  return { along: x1 - x0, around: y1 - y0, xm: (x0 + x1) / 2, ym: (y0 + y1) / 2 };
}

/**
 * The shoe in a model, as the tab takes it: { outsideDiameter, wall, plates: [{ kind, x, y, length, thickness }],
 * height, pad: null | { length, width, thickness }, weldLeg (undefined without a weld feature) }. `hint` (the tab's plates) settles the kind of a square plate.
 * Throws a plain Error naming every problem when the model is no longer a shoe the tab can take.
 */
export function readShoe(features, prefix = SHOE_PREFIX, { hint = [] } = {}) {
  const byId = new Map(features.map((f) => [f.id, f]));
  const get = (suffix) => byId.get(`${prefix}-${suffix}`);
  const problems = [];
  const placed = get('placed');
  if (!placed || placed.op !== 'place-on-surface' || !get('plate-1')) throw new Error(`There is no pipe shoe "${prefix}" in this model: open one from the Pipe shoe tab, or build one with Construct industrial assembly.`);
  const sweep = byId.get(placed.inputs[1]);
  const section = byId.get(sweep?.inputs?.[0]);
  const path = byId.get(sweep?.inputs?.[1]);
  if (sweep?.op !== 'sweep-annulus' || section?.op !== 'annulus' || path?.op !== 'line-path') throw new Error('The shoe is not on a straight pipe made here (an annulus swept along a line): the tab can only take a shoe on such a pipe.');
  const R = num(section.params.outerRadius);
  const overlap = -num(placed.params.offset);

  const plates = [];
  const heights = [];
  for (let i = 1; get(`plate-${i}`); i += 1) {
    const body = get(`plate-${i}`);
    const at = get(`plate-${i}-at`);
    const r = body.op === 'polygon-extrude' ? rectangle(body.params.points) : null;
    if (!r) { problems.push(`Plate ${i} is no longer a rectangle: the tab's plates are rectangles.`); continue; }
    if (at?.op !== 'translate' || at.inputs[0] !== body.id) { problems.push(`Plate ${i} has lost its position (${prefix}-plate-${i}-at).`); continue; }
    if (num(at.params.dz) !== 0) { problems.push(`Plate ${i} was moved up or down: the tab's plates all stand on the pipe.`); continue; }
    const square = r.along === r.around;
    const kind = square ? (hint[i - 1]?.kind === 'gusset' ? 'gusset' : 'web') : (r.along > r.around ? 'web' : 'gusset');
    const [length, thickness] = kind === 'web' ? [r.along, r.around] : [r.around, r.along];
    plates.push({ kind, x: r.xm === 0 ? num(at.params.dx) : clean(num(at.params.dx) + r.xm), y: r.ym === 0 ? num(at.params.dy) : clean(num(at.params.dy) + r.ym), length, thickness });
    heights.push(clean(num(body.params.depth) - overlap));
  }
  const height = heights[0];
  if (heights.some((h) => h !== height)) problems.push(`The plates are not all the same height (${[...new Set(heights)].join(', ')} mm): the tab's shoe has one height.`);
  if (!(height > 0)) problems.push('The plates are no taller than the overlap the trim needs: the shoe has no height.');

  let pad = null;
  const band = get('reinforcement');
  if (band) {
    const footprint = rectangle(get('pad-footprint')?.params?.points);
    const cut = get('pad-cut');
    if (band.op !== 'curved-pad' || !footprint) problems.push(`The pad (${prefix}-reinforcement) has lost its footprint (${prefix}-pad-footprint).`);
    else {
      const thickness = num(band.params.bandThickness);
      if (cut && num(cut.params.bandThickness) !== thickness) problems.push(`The cut under the plates (${prefix}-pad-cut) is ${cut.params.bandThickness} mm thick and the pad ${thickness} mm: make them the same.`);
      if (footprint.around >= 2 * R) problems.push(`The pad's footprint (${prefix}-pad-footprint) is ${clean(footprint.around)} mm across, as wide as the pipe or wider: the tab's pad wraps less than half way round.`);
      else pad = { length: footprint.along, width: clean(2 * R * Math.asin(footprint.around / (2 * R))), thickness };
    }
  }
  let weldLeg;
  const weld = get('weld');
  if (weld) {
    if (weld.op !== 'weld-interface' || !(num(weld.params.size) > 0)) problems.push(`The weld (${prefix}-weld) is not a weld interface with a size more than 0.`);
    else weldLeg = num(weld.params.size);
  }
  if (problems.length) throw new Error(problems.join(' '));
  return { outsideDiameter: 2 * R, wall: num(section.params.thickness), plates, height, pad, weldLeg };
}

const PLATE_KEYS = ['kind', 'x', 'y', 'length', 'thickness'];

/**
 * The tab's case with the shoe from the model in it. Only what changed is written, so an unchanged case comes back
 * exactly as it was. Plates that are not the arrangement's make the shoe its own plates (ids and faces kept by order).
 */
export function mergeShoe(rawCase, read) {
  const c = normalizeShoeCase(rawCase);
  const next = structuredClone(c);
  const setIf = (obj, key, value) => { if (num(obj[key]) !== value) obj[key] = value; };
  setIf(next.pipe, 'outsideDiameter', read.outsideDiameter);
  setIf(next.pipe, 'wall', read.wall);
  setIf(next.shoe, 'height', read.height);
  if (read.weldLeg !== undefined) setIf(next.shoe, 'weldLeg', read.weldLeg);
  if (read.pad) {
    next.pad.on = true;
    setIf(next.pad, 'length', read.pad.length);
    setIf(next.pad, 'width', read.pad.width);
    setIf(next.pad, 'thickness', read.pad.thickness);
  } else next.pad.on = false;
  const now = shoePlates(c.shoe);
  const same = now.length === read.plates.length && now.every((p, i) => PLATE_KEYS.every((k) => (k === 'kind' ? p.kind === read.plates[i].kind : p[k] === read.plates[i][k])));
  if (!same) {
    const prior = editablePlates(now);
    next.shoe.plates = editablePlates(read.plates.map((p, i) => ({ ...p, id: prior[i]?.id, faces: prior[i]?.faces })));
  }
  return normalizeShoeCase(next);
}

const show = (v) => (typeof v === 'number' ? String(clean(v)) : String(v));

/** What the shoe from the model changed on the tab: [{ what, was, now }], in plain words. */
export function shoeChanges(rawBefore, rawAfter) {
  const a = normalizeShoeCase(rawBefore);
  const b = normalizeShoeCase(rawAfter);
  const out = [];
  const diff = (what, x, y) => { if (show(x) !== show(y)) out.push({ what, was: show(x), now: show(y) }); };
  diff('Pipe outside diameter, mm', a.pipe.outsideDiameter, b.pipe.outsideDiameter);
  diff('Pipe wall, mm', a.pipe.wall, b.pipe.wall);
  diff('Shoe height, mm', a.shoe.height, b.shoe.height);
  diff('Weld leg, mm', a.shoe.weldLeg, b.shoe.weldLeg);
  diff('Pad', a.pad.on ? 'on' : 'off', b.pad.on ? 'on' : 'off');
  if (b.pad.on) for (const [k, label] of [['length', 'Pad length, mm'], ['width', 'Pad width, mm'], ['thickness', 'Pad thickness, mm']]) diff(label, a.pad[k], b.pad[k]);
  const pa = shoePlates(a.shoe);
  const pb = shoePlates(b.shoe);
  if (!Array.isArray(a.shoe.plates) && Array.isArray(b.shoe.plates)) out.push({ what: 'Plates', was: `arrangement ${a.shoe.type}`, now: `your own plates (${pb.length})` });
  if (pa.length !== pb.length) out.push({ what: 'Number of plates', was: String(pa.length), now: String(pb.length) });
  pb.forEach((p, i) => {
    const q = pa[i];
    if (!q) return;
    for (const k of PLATE_KEYS) diff(`Plate ${i + 1} ${k === 'kind' ? 'kind' : k === 'x' || k === 'y' ? k : `${k}, mm`}`, q[k], p[k]);
  });
  return out;
}
