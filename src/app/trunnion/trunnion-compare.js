/**
 * Pipe trunnion: the FE set beside the hand checks. Pure: no DOM.
 *
 * feTrunnionInput(case): the FE model's input from the screen's case (the pipe wall less mill tolerance and corrosion,
 * as Kellogg takes it; the pad less its mill tolerance).
 * combineFe(result, case): the unit cases scaled by the case's loads and added point by point:
 *  - beside Kellogg, signs disregarded as Kellogg does (each load's stress added as its size), so FE "along" is set
 *    beside SL and FE "around" beside SC, the larger of outside and inside, at the weld toe and at the pad's edge;
 *  - beside WRC 537, with signs, the stress intensity at each of the 8 points at the weld (every direction of the loads
 *    is not tried here: the FE carries the loads as entered).
 * Kellogg is compared without its pressure term, as the FE has no pressure.
 */
import { lessMillTolerance } from '../shoe/shoe-kellogg.js';
import { tresca } from '../shoe/shoe-fe.js';
import { TRUNNION_FIELDS, kelloggInput, normalizeTrunnionCase } from './trunnion-case.js';
import { inputRequiredText, missingInputs } from '../ui-kit/fields.js';
import { padReachProblem, trunnionFeProblems, weldToeRead } from './trunnion-fe.js';
import { trunnionProblems } from './trunnion-kellogg.js';

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

export function feTrunnionInput(raw) {
  const c = normalizeTrunnionCase(raw);
  const tc = lessMillTolerance(num(c.pipe.wall), c.pipe.millTolerance) - (num(c.pipe.corrosionAllowance) || 0);
  return {
    pipeOutsideDiameter: num(c.pipe.outsideDiameter),
    pipeWall: tc,
    trunnionOutsideDiameter: num(c.trunnion.outsideDiameter),
    trunnionWall: num(c.trunnion.wall) || 0,
    arm: num(c.trunnion.arm),
    pad: c.pad.on ? { width: num(c.pad.width), thickness: lessMillTolerance(num(c.pad.thickness), c.pad.millTolerance) } : null,
  };
}

/** What stops the FE: a blank dimension, by name (a blank corrosion allowance is not taken as 0), or a shape it cannot mesh. */
export function feCompareProblems(raw) {
  const c = normalizeTrunnionCase(raw);
  const missing = missingInputs([...TRUNNION_FIELDS.pipe, ...TRUNNION_FIELDS.trunnion, ...(c.pad.on ? TRUNNION_FIELDS.pad : [])], c);
  return missing.length ? [inputRequiredText(missing)] : trunnionFeProblems(feTrunnionInput(c));
}

/**
 * What the tab's run buttons wait for, as sentences: what stops the FE, and the sizes that the hand check refuses and the FE
 * would take for something else (a pad 0 mm wide for no pad, a wall below 0 for a solid trunnion). A blank load stops
 * nothing: the FE solves unit loads, and its numbers follow the loads as they are typed.
 */
export function feWaitsFor(raw) {
  const problems = feCompareProblems(raw);
  if (problems.length) return problems;
  const c = normalizeTrunnionCase(raw);
  const tooFar = padReachProblem(feTrunnionInput(c));
  return [...trunnionProblems(kelloggInput(c)), ...(tooFar ? [tooFar] : [])];
}

/** The case's loads as multiples of the unit cases (forces per 1 kN, moments per 1 kN·m). */
export function unitFactors(raw) {
  const k = kelloggInput(normalizeTrunnionCase(raw)).loads;
  return { FA: k.FA / 1000, FL: k.FL / 1000, FC: k.FC / 1000, ML: k.ML / 1e6, MC: k.MC / 1e6, MT: k.MT / 1e6 };
}

/** What stands beside the FE's numbers for this case, in words: [{ id, text }]. result: any one mesh's. */
export function trunnionFeNotes(raw, result) {
  const c = normalizeTrunnionCase(raw);
  return [
    ...(weldToeRead(result) ? [] : [{ id: 'unread', text: 'No governing stress at the weld toe: beside the trunnion (C and D) the toe is so close to the shells\' own weld line that this model has no stress to read there. The numbers at A and B are not the largest until C and D are known. Check the weld toe another way.' }]),
    ...(c.pad.on ? [{ id: 'pad', text: 'With a pad, do not rely on the weld toe stress alone: this model has no weld. In the one padded trunnion checked against a solid model with its weld, this tab\'s example, the stress under the moment around the pipe read 13 % low, and with the toe where it now is that case cannot be read.' }] : []),
  ];
}

/** Why no governing stress is named: a toe that cannot be read, or a load still blank. */
export const noGoverningWords = (notes) => (notes.some((n) => n.id === 'unread') ? 'as C and D cannot be read' : 'until every load is typed');

/** Two points whose stresses with signs dropped differ by less than this share are one value: the mesh is not exactly symmetric. */
const ALIKE = 1e-3;
/**
 * The highest stress of a place with signs dropped, and where. Opposite sides of the trunnion are alike once signs are
 * dropped, so the point named is, of those alike, the one with the higher stress for the loads as entered; the others are
 * kept in `alike`. Before this the first in the list was named: a trunnion governed at Du read "Cu".
 */
function highestAt(rows, key, signedKey) {
  const value = Math.max(0, ...rows.map((r) => r.kellogg[key]));
  if (!(value > 0)) return { value };
  const same = rows.filter((r) => r.kellogg[key] >= value * (1 - ALIKE));
  const named = same.reduce((a, b) => (Math.abs(b.signed[signedKey]) > Math.abs(a.signed[signedKey]) ? b : a));
  return { value, location: named.location, alike: same.filter((r) => r !== named).map((r) => r.location) };
}

/** The FE result (one mesh) combined for the case. A place with a point that cannot be read has no largest stress, and the
 * weld then no governing one (null): the points that are left may not hold it. */
export function combineFe(result, raw) {
  const f = unitFactors(raw);
  const names = Object.keys(f);
  const pts = result.cases.FA.points;
  const rows = pts.map((p, i) => {
    const comp = (key, signed) => names.reduce((s, n) => s + (signed ? f[n] * result.cases[n].points[i][key] : Math.abs(f[n]) * Math.abs(result.cases[n].points[i][key])), 0);
    const signed = { longitudinal: comp('longitudinal', true), circumferential: comp('circumferential', true), shear: comp('shear', true), beam: comp('beamLongitudinal', true) };
    return {
      place: p.place, location: p.location,
      kellogg: { along: comp('longitudinal', false), around: comp('circumferential', false), beam: comp('beamLongitudinal', false) },
      signed: { ...signed, stressIntensity: tresca(signed.longitudinal, signed.circumferential, signed.shear) },
    };
  });
  const places = {};
  const unread = new Set(rows.filter((r) => !Number.isFinite(r.signed.stressIntensity)).map((r) => r.place));
  for (const place of unread) places[place] = { along: { value: NaN }, around: { value: NaN } };
  for (const place of new Set(rows.map((r) => r.place).filter((p) => !unread.has(p)))) {
    const at = rows.filter((r) => r.place === place);
    const along = highestAt(at, 'along', 'longitudinal');
    const around = highestAt(at, 'around', 'circumferential');
    places[place] = { along: { ...along, ...(along.value > 0 ? { beam: at.find((r) => r.location === along.location).kellogg.beam } : {}) }, around };
  }
  const weld = rows.filter((r) => r.place === 'WELD');
  const governing = unread.has('WELD') ? null : weld.reduce((a, b) => (b.signed.stressIntensity > a.signed.stressIntensity ? b : a));
  return { rows, places, governing };
}

/**
 * The rows the screen shows: each Kellogg place and stress beside the FE (the finer mesh), with the change from the
 * coarser mesh when there are two. kellogg: the hand result (kelloggTrunnionCheck); results: FE meshes, coarse first.
 */
export function trunnionFeComparison(raw, kellogg, results) {
  const c = normalizeTrunnionCase(raw);
  const P = num(c.design.pressure) || 0;
  const combos = results.map((r) => combineFe(r, c));
  const last = combos.at(-1);
  const prev = combos.length > 1 ? combos.at(-2) : null;
  const rows = [];
  if (kellogg?.ok) {
    for (const place of kellogg.places) {
      const R = kellogg.R;
      for (const [stress, key, pressure] of [['SL', 'along', (P * R) / (2 * place.T)], ['SC', 'around', (P * R) / place.T]]) {
        const fe = last.places[place.id]?.[key];
        const before = prev?.places[place.id]?.[key];
        const hand = place[stress] - pressure;
        rows.push({
          place: place.id, label: `${place.label}, ${stress === 'SL' ? 'along the pipe (SL)' : 'around the pipe (SC)'}`,
          kellogg: hand, fe: fe?.value, ratio: fe ? fe.value / hand : NaN, location: fe?.location, alike: fe?.alike ?? [], beam: fe?.beam,
          change: before && fe ? fe.value / before.value - 1 : NaN,
        });
      }
    }
  }
  return { rows, governing: last.governing, points: last.rows.filter((r) => r.place === 'WELD'), notes: trunnionFeNotes(c, results.at(-1)) };
}
