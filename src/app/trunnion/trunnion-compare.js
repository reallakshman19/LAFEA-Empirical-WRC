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
import { trunnionFeProblems } from './trunnion-fe.js';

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

/** The case's loads as multiples of the unit cases (forces per 1 kN, moments per 1 kN·m). */
export function unitFactors(raw) {
  const k = kelloggInput(normalizeTrunnionCase(raw)).loads;
  return { FA: k.FA / 1000, FL: k.FL / 1000, FC: k.FC / 1000, ML: k.ML / 1e6, MC: k.MC / 1e6, MT: k.MT / 1e6 };
}

/** The FE result (one mesh) combined for the case. */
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
  for (const r of rows) {
    const p = (places[r.place] ??= { along: { value: 0 }, around: { value: 0 } });
    if (r.kellogg.along > p.along.value) p.along = { value: r.kellogg.along, location: r.location, beam: r.kellogg.beam };
    if (r.kellogg.around > p.around.value) p.around = { value: r.kellogg.around, location: r.location };
  }
  const weld = rows.filter((r) => r.place === 'WELD');
  const governing = weld.reduce((a, b) => (b.signed.stressIntensity > a.signed.stressIntensity ? b : a));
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
          kellogg: hand, fe: fe?.value, ratio: fe ? fe.value / hand : NaN, location: fe?.location, beam: fe?.beam,
          change: before && fe ? fe.value / before.value - 1 : NaN,
        });
      }
    }
  }
  return { rows, governing: last.governing, points: last.rows.filter((r) => r.place === 'WELD') };
}
