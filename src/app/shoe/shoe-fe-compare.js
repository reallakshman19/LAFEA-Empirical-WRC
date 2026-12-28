/**
 * Decision 25, batch 5c2: the shell FE (shoe-fe.js) beside Kellogg (shoe-kellogg.js), for the Pipe shoe tab's shoe
 * and each of its load cases. A cross-check, never a verdict: no empirical number changes (SHOE-B5-AC3).
 *
 * Like for like:
 *  - the FE has the walls Kellogg bends: the pipe less its mill tolerance and corrosion allowance, and (on the pad)
 *    that plus the pad less its mill tolerance; the pipe's outside diameter, plates, height, pad and weld leg are the
 *    tab's;
 *  - Kellogg without its pressure term (the FE has no pressure), so SL and SC are its bending stresses alone;
 *  - SL is Kellogg's stress in the longitudinal direction (3810 p. 1, its pressure part PR/2T) and sits beside the FE's
 *    hot spot along the pipe; SC is the circumferential one (p. 2, PR/T) beside the FE's hot spot around it; the FE
 *    value is the larger of the outside and inside surfaces;
 *  - signs disregarded in both (Kellogg p. 7 note 1: each load's stress added as its size);
 *  - at the shoe and at the pad's edge.
 * The FE value is the local stress (the pipe's own beam stress taken away, shown beside it). With two or more mesh
 * levels, each FE number carries its change from the level before (the mesh study, HANDOVER §3.3zz5).
 * Pure: no DOM. Units: kN in, MPa out.
 */
import { normalizeShoeCase, prepareShoeCase, shoeCaseProblems } from './shoe-case.js';
import { kelloggShoeCheck, lessMillTolerance } from './shoe-kellogg.js';
import { shoeFeHotSpots, shoeFeProblems } from './shoe-fe.js';

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** Which FE hot spot sits beside which Kellogg stress. */
export const SHOE_FE_PAIRS = Object.freeze([
  Object.freeze({ kellogg: 'SL', fe: 'along', label: 'SL, along the pipe' }),
  Object.freeze({ kellogg: 'SC', fe: 'around', label: 'SC, around the pipe' }),
]);
const PLACES = Object.freeze({ SHOE: 'shoe', PAD_EDGE: 'padEdge' });

/** The shoe the FE solves for a tab case: { outsideDiameter, wall, plates, height, pad, weldLeg }, Kellogg's walls. */
export function feShoeFromCase(raw) {
  const c = normalizeShoeCase(raw);
  const { pipe, pad, plates, height } = prepareShoeCase(c);
  const wall = lessMillTolerance(pipe.wall, pipe.millTolerance) - (pipe.corrosionAllowance || 0);
  return {
    outsideDiameter: pipe.outsideDiameter,
    wall,
    plates: plates.map(({ kind, x, y, length, thickness }) => ({ kind, x: num(x), y: num(y), length: num(length), thickness: num(thickness) })),
    height,
    pad: pad ? { length: pad.length, width: pad.width, thickness: lessMillTolerance(pad.thickness, pad.millTolerance) } : null,
    weldLeg: num(c.shoe.weldLeg),
  };
}

/** What stops the cross-check, as plain sentences (the tab's own problems first). */
export function shoeFeCompareProblems(raw) {
  const c = normalizeShoeCase(raw);
  const own = shoeCaseProblems(c);
  if (own.length) return own;
  return shoeFeProblems(feShoeFromCase(c));
}

/**
 * Each load case of the tab's case: Kellogg (no pressure) beside the FE. `results` is the FE solves of this shoe,
 * coarsest first (the last is the one shown). Returns [{ name, kind, rows: [{ place, label, stress, kellogg, fe,
 * surface, beam, where, change, ratio }], cornerPeak }].
 */
export function shoeFeComparison(raw, results) {
  const c = normalizeShoeCase(raw);
  const prepared = prepareShoeCase(c);
  const list = Array.isArray(results) ? results : [results];
  const last = list.at(-1);
  return c.cases.map((lc) => {
    const kN = { W: num(lc.W) || 0, WL: num(lc.WL) || 0, WC: num(lc.WC) || 0 };
    const loads = { W: kN.W * 1000, WL: kN.WL * 1000, WC: kN.WC * 1000 };
    const k = kelloggShoeCheck({ pipe: prepared.pipe, pad: prepared.pad, outline: prepared.outline, height: prepared.height, loads, pressure: 0, allowable: 1, thermal: lc.kind === 'THERMAL' });
    const fe = list.map((r) => shoeFeHotSpots(r, kN));
    const rows = [];
    for (const place of k.ok ? k.places : []) {
      for (const pair of SHOE_FE_PAIRS) {
        const pick = (h) => {
          const at = h.places[PLACES[place.id]] ?? {};
          const o = at[`${pair.fe}Outside`];
          const i = at[`${pair.fe}Inside`];
          if (!o && !i) return null;
          return !i || (o && o.value >= i.value) ? { ...o, surface: 'outside' } : { ...i, surface: 'inside' };
        };
        const shown = pick(fe.at(-1));
        const before = fe.length > 1 ? pick(fe.at(-2)) : null;
        const kellogg = place[pair.kellogg];
        rows.push({
          place: place.id, label: `${place.label}, ${pair.label}`, stress: pair.kellogg, kellogg,
          fe: shown ? shown.value : null, surface: shown?.surface ?? null, beam: shown ? shown.beam : null,
          where: shown ? { plate: shown.plate, edge: shown.edge, toe: shown.toe } : null,
          change: shown && before && shown.value > 0 ? Math.abs(shown.value - before.value) / shown.value : null,
          ratio: shown && kellogg > 0 ? shown.value / kellogg : null,
        });
      }
    }
    return { name: lc.name, kind: lc.kind, loads: kN, rows, cornerPeak: fe.at(-1).cornerPeak, level: last.level, problems: k.ok ? [] : k.reasons };
  });
}

/** What the numbers shown depend on: the FE's shoe and the load cases; for the stress categories also the pressures and allowables, S_PS with them. */
export const shoeFeRunKey = (c) => JSON.stringify({ shoe: feShoeFromCase(c), cases: c.cases.map(({ name, kind, W, WL, WC, pressure }) => ({ name, kind, W, WL, WC, pressure })), pressure: c.pressure, Sc: c.materials?.Sc, Sh: c.materials?.Sh, Sps: c.materials?.Sps, rules: c.criteria?.rules, cap: c.criteria?.cap });
