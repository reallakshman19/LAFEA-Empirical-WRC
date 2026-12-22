/**
 * Roadmap 2.1: "Open in modeller" both ways for the Pipe trunnion tab, whose trunnions WRC 537 often cannot cover
 * (β above 0.5). The pattern is the pipe shoe's (pipe-shoe-link.js); an edit in either place is the same trunnion.
 *
 * What travels, both ways: the pipe's outside diameter and nominal wall; the trunnion's outside diameter, wall (0: solid)
 * and length to the load; the pad (on or off, its width and thickness). Nothing else: tolerances, loads, allowables and
 * the weld stay on the tab, and so does where the trunnion sits along and around the pipe (the tab does not ask).
 *
 * The pad is drawn round in plan, its width right along the pipe. One that would reach the side of the pipe cannot be
 * drawn that way: the model then says so (`tabPad: 'not-drawn'` on the trim) and the tab's pad stays as it is.
 *
 * Exact: everything comes back bit for bit. The length and the pad's width are read through a sum, so a value within
 * 1e-9 mm of the tab's is the tab's own. No solver here: trunnion-link-fe.js gives the tab's own FE input.
 * Pure; no DOM. Units: mm and degrees.
 */
import { createDocument, createEvaluator } from './document.js';
import { operations } from './analytic-operations.js';
import { assemblyLinks } from './assembly-links.js';
import { buildAssembly } from './assembly-recipes.js';
import { PIPE_IDS, clean } from './pipe-shoe-link.js';
import { normalizeTrunnionCase } from '../trunnion/trunnion-case.js';

export const TRUNNION_PREFIX = 'trunnion';
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** How far the trunnion's flat end is sunk into the pipe before it is trimmed: past the curve's drop, to the next mm. */
export const trunnionOverlap = (R, r) => Math.ceil(R - Math.sqrt(R * R - r * r) + 1);

/** The model of a trunnion case: { features, attachment, padDrawn }. Throws a plain Error when it cannot be built. */
export function trunnionModel(rawCase) {
  const c = normalizeTrunnionCase(rawCase);
  const [od, wall, d, tw, arm] = [c.pipe.outsideDiameter, c.pipe.wall, c.trunnion.outsideDiameter, c.trunnion.wall, c.trunnion.arm].map(num);
  const [width, thickness] = [num(c.pad.width), num(c.pad.thickness)];
  if (!(od > 0) || !(wall > 0) || wall >= od / 2) throw new Error('The pipe needs an outside diameter and a wall more than 0, the wall less than half the diameter.');
  if (!(d > 0) || !(tw >= 0) || tw >= d / 2) throw new Error('The trunnion needs an outside diameter more than 0 and a wall less than half of it (0 for a solid trunnion).');
  if (!(arm > 0)) throw new Error('The trunnion needs a length to the load more than 0.');
  if (d >= od) throw new Error('The trunnion must be smaller than the pipe.');
  if (c.pad.on && !(width > 0 && thickness > 0)) throw new Error('The pad needs a width and a thickness more than 0, or turn it off.');
  const R = od / 2;
  const r = d / 2;
  const padDrawn = c.pad.on && r + width < R;
  const pipe = [
    { id: PIPE_IDS.section, op: 'annulus', params: { outerRadius: R, thickness: wall }, inputs: [] },
    { id: PIPE_IDS.path, op: 'line-path', params: { length: Math.ceil((d + (c.pad.on ? 2 * width : 0) + 2 * od) / 10) * 10 }, inputs: [] },
    { id: PIPE_IDS.pipe, op: 'sweep-annulus', params: {}, inputs: [PIPE_IDS.section, PIPE_IDS.path] },
  ];
  const overlap = trunnionOverlap(R, padDrawn ? r + width : r);
  const recipe = buildAssembly({
    kind: 'pipe-trunnion', host: PIPE_IDS.pipe, prefix: TRUNNION_PREFIX, station: 0.5, azimuth: 0, offset: -overlap, inclination: 0, roll: 0,
    radius: r, length: arm + overlap, ...(tw > 0 ? { section: 'hollow', thickness: tw } : { section: 'solid' }),
    ...(padDrawn ? { pad: 'yes', padOuterRadius: r + width, padThickness: thickness } : { pad: 'no' }),
  }, pipe, createEvaluator(operations).evaluate(createDocument(pipe, 0)).values);
  const features = [...pipe, ...recipe.features].map((f) => (f.id === recipe.attachment && c.pad.on && !padDrawn ? { ...f, params: { ...f.params, tabPad: 'not-drawn' } } : f));
  return { features, attachment: recipe.attachment, padDrawn };
}

/** The round trunnions in a model, by the id of the trimmed attachment: on a pipe, without a bore or a penetrating weld. */
export function trunnionIds(features) {
  return assemblyLinks(features)
    .filter((l) => !l.rectangle && !l.bore && l.host.op === 'sweep-annulus' && !l.welds.some((w) => w.params.intent === 'penetrating'))
    .map((l) => l.trim.id);
}

/**
 * The trunnion `id` in a model, as the tab takes it: { outsideDiameter, wall, trunnion: { outsideDiameter, wall, arm },
 * pad: null | { width, thickness } | undefined (the tab's pad, not drawn here) }. Throws a plain Error naming every
 * problem when the model is no longer a trunnion the tab can take.
 */
export function readTrunnion(features, id = `${TRUNNION_PREFIX}-attachment`) {
  const l = trunnionIds(features).includes(id) ? assemblyLinks(features).find((x) => x.trim.id === id) : null;
  if (!l) throw new Error(`There is no round trunnion "${id}" on a pipe in this model: open one from the Pipe trunnion tab, or build one with the assembly tool.`);
  if (l.hostSection?.op !== 'annulus' || l.hostPath?.op !== 'line-path') throw new Error('The trunnion is not on a straight pipe made here (an annulus swept along a line): the tab can only take a trunnion on such a pipe.');
  const { placement, pad: band, padPlacement, padSection } = l;
  // A pad or bore whose owner is unclear is not guessed. A pad deleted from the model is simply no pad.
  const deleted = !features.some((f) => f.id === l.trim.params.assemblyLinks?.pad);
  const problems = l.warnings.filter((w) => !(deleted && w.startsWith('Stored pad')));
  if (num(placement.params.inclination) !== 0) problems.push(`The trunnion is inclined ${placement.params.inclination}°: the tab's trunnion stands square to the pipe.`);
  let [radius, wall, length] = [num(l.source.params.radius), 0, num(l.source.params.length)];
  if (l.section) {
    [radius, wall, length] = [num(l.section.params.outerRadius), num(l.section.params.thickness), num(l.sourcePath?.params.length)];
    if (l.sourcePath?.op !== 'line-path') problems.push('The trunnion is not straight.');
  }
  const arm = clean(length + num(placement.params.offset));
  if (Number.isFinite(length) && !(arm > 0)) problems.push('The trunnion does not reach out of the pipe.');

  let pad = l.trim.params.tabPad === 'not-drawn' ? undefined : null;
  if (band) {
    if (padSection?.op !== 'annulus') problems.push(`The pad (${band.id}) is not a round ring.`);
    else if (Math.abs(num(padSection.params.outerRadius) - num(padSection.params.thickness) - radius) > 1e-9) problems.push(`The pad's ring (${padSection.id}) does not start at the trunnion: the tab's pad does.`);
    else if (['station', 'azimuth', 'inclination'].some((k) => num(padPlacement.params[k]) !== num(placement.params[k]))) problems.push(`The pad (${padPlacement.id}) is not centred on the trunnion: the tab's pad is.`);
    else pad = { width: clean(num(padSection.params.outerRadius) - radius), thickness: num(band.params.bandThickness) };
  }
  if (problems.length) throw new Error(problems.join(' '));
  return { outsideDiameter: 2 * num(l.hostSection.params.outerRadius), wall: num(l.hostSection.params.thickness), trunnion: { outsideDiameter: 2 * radius, wall, arm }, pad };
}

/** The tab's case with the model's trunnion in it. Only what changed is written, so an unchanged case comes back as it was. */
export function mergeTrunnion(rawCase, read) {
  const next = structuredClone(normalizeTrunnionCase(rawCase));
  const setIf = (obj, key, value) => { if (!(Math.abs(num(obj[key]) - value) <= 1e-9)) obj[key] = value; };
  setIf(next.pipe, 'outsideDiameter', read.outsideDiameter);
  setIf(next.pipe, 'wall', read.wall);
  for (const key of ['outsideDiameter', 'wall', 'arm']) setIf(next.trunnion, key, read.trunnion[key]);
  if (read.pad) { next.pad.on = true; setIf(next.pad, 'width', read.pad.width); setIf(next.pad, 'thickness', read.pad.thickness); }
  else if (read.pad === null) next.pad.on = false;
  return next;
}

/** What the trunnion from the model changed on the tab: [{ what, was, now }], in plain words. */
export function trunnionChanges(rawBefore, rawAfter) {
  const [a, b] = [rawBefore, rawAfter].map(normalizeTrunnionCase);
  const rows = [
    ['Pipe outside diameter, mm', (c) => c.pipe.outsideDiameter], ['Pipe wall, mm', (c) => c.pipe.wall],
    ['Trunnion outside diameter, mm', (c) => c.trunnion.outsideDiameter], ['Trunnion wall, mm', (c) => c.trunnion.wall], ['Length to the load, mm', (c) => c.trunnion.arm],
    ['Pad', (c) => (c.pad.on ? 'on' : 'off')],
    ...(b.pad.on ? [['Pad width, mm', (c) => c.pad.width], ['Pad thickness, mm', (c) => c.pad.thickness]] : []),
  ];
  return rows.map(([what, of]) => ({ what, was: String(of(a)), now: String(of(b)) })).filter((r) => r.was !== r.now);
}
