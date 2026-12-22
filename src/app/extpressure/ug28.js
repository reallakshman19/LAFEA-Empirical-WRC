// UG-28 / UG-33 external pressure by the code's chart method (ASME VIII-1), from the tables in ug28-tables.js.
// An empirical (code) calculation: it takes nothing from the FE buckling result and gives nothing to it.
// Units: any consistent set (the tab uses mm and MPa); A is a strain, B is a stress in the table's unit.

import { TABLE_G, MATERIAL_TABLES } from './ug28-tables.js';
import { CS2_TABLE, TABLE_G_HIGH } from './ug28-tables-more.js';

/** The material tables in hand for factor B: HA-5 (PR 105) and CS-2 (II-D 2019). */
export const MATERIAL_CHARTS = Object.freeze({ ...MATERIAL_TABLES, 'CS-2': CS2_TABLE });

/**
 * Table G rows in use: Do/t 4 to 125 from ug28-tables.js (2023), Do/t 150 to 1000 from ug28-tables-more.js (2015 and
 * 2019; its Do/t 150 row is whole, where the 2023 one in hand is partial). Each { doT, rows: [[L/Do, A]], gaps, tail }.
 */
export const TABLE_G_ROWS = Object.freeze([
  ...TABLE_G.filter((r) => !r.partial).map((r) => ({ doT: r.doT, rows: r.rows, gaps: [], tail: false })),
  ...TABLE_G_HIGH.map((r) => ({ doT: r.doT, rows: r.rows.map(([L, A]) => [L, A]), gaps: r.gaps, tail: r.tail })),
]);

export const UG28_LIMITS = Object.freeze({
  minLOverDo: 0.05,
  maxLOverDo: 50,
  maxA: 0.1,
  minDoT: 10, // UG-28(c)(2), for Do/t below 10, is a different procedure and is not done here
  tableMaxDoT: 1000, // the last Table G row in hand (with gaps: see TABLE_G_ROWS)
  theoryMaxDoT: 1000, // the chart's own last line
});

const ln = Math.log;

/** Was shown with every factor A above Do/t 125 before the rows to 1000 came in (PR 105); kept for its record. */
export const UG28_RECOMPUTED_WARNING = 'Warning: factor A here is recomputed from Figure G\'s buckling formula (von Mises), not read from Table G, which is in hand only up to Do/t 125. Against Table G it agrees within 0.5 % for long cylinders and within 3 % in all but one cell; it missed the pre-set 6 % by one short-pipe cell (6.4 % high at Do/t 50, L/Do 0.088). Check A against Figure G itself for a design decision.';

/** Interpolate y at x on log x and log y between sorted points [[x, y], ...]; extrapolate from the end pair. */
export function logLogInterp(points, x) {
  const n = points.length;
  let i = 0;
  if (x <= points[0][0]) i = 0;
  else if (x >= points[n - 1][0]) i = n - 2;
  else while (i < n - 2 && x > points[i + 1][0]) i += 1;
  const [x1, y1] = points[i];
  const [x2, y2] = points[i + 1];
  const f = (ln(x) - ln(x1)) / (ln(x2) - ln(x1));
  return Math.exp(ln(y1) + f * (ln(y2) - ln(y1)));
}

/** Shown with every factor A that falls in a gap of the Table G rows in hand, or past where a row stops. */
export const UG28_FILLED_WARNING = 'Warning: factor A here is not read from Table G: the rows in hand have no value at this L/Do (a gap in the excerpt, or past where the row stops). It is the recomputed Figure G (von Mises\'s buckling formula) anchored to the nearest Table G values on each side. Tried where the table is known, the anchored fill kept within 3 % (check G3); check A against Figure G itself for a design decision.';

/**
 * A from one Table G row at L/Do: { A, filled }. Inside the row, log-log; short of its first L/Do the line runs off
 * the top of the chart (capped at 0.1 by the caller). In a gap, or past a row that stops before L/Do 50 (tail), the
 * recomputed Figure G times the ratio table ÷ recomputed at the gap's ends, that ratio linear in log L/Do (past a
 * tail: the ratio at the last point). A row that runs to 50 and stops there: flat after (the long-cylinder value).
 */
export function rowFactorA(row, lOverDo) {
  const pts = row.rows;
  const last = pts[pts.length - 1];
  const ratioAt = ([x, a]) => a / figureGTheoryA(row.doT, x);
  if (lOverDo > last[0]) {
    if (!row.tail) return { A: last[1], filled: false };
    return { A: figureGTheoryA(row.doT, lOverDo) * ratioAt(last), filled: true };
  }
  for (const [lo, hi] of row.gaps ?? []) {
    if (lOverDo > lo && lOverDo < hi) {
      const p1 = pts.find((p) => p[0] === lo);
      const p2 = pts.find((p) => p[0] === hi);
      const f = (ln(lOverDo) - ln(lo)) / (ln(hi) - ln(lo));
      const r = Math.exp(ln(ratioAt(p1)) + f * (ln(ratioAt(p2)) - ln(ratioAt(p1))));
      return { A: figureGTheoryA(row.doT, lOverDo) * r, filled: true };
    }
  }
  return { A: logLogInterp(pts, lOverDo), filled: false };
}

/**
 * Factor A for a cylinder by Figure G, from Table G (Do/t 10 to 1000), log-interpolated between rows of Do/t.
 * Where a row in hand has no value (a gap, or past where it stops) the anchored recomputed Figure G is used, but only
 * if the caller asks with allowTheory (the tab does, the owner's choice of 2026-12-20); the result then carries
 * UG28_FILLED_WARNING. Otherwise such a point is refused.
 */
export function factorAShell(doT, lOverDo, { allowTheory = false } = {}) {
  const notes = [];
  if (!(doT > 0) || !(lOverDo > 0)) throw new Error('Do/t and L/Do must be positive.');
  if (doT < UG28_LIMITS.minDoT) {
    throw new Error(`Do/t = ${doT.toFixed(2)} is below 10: UG-28(c)(2) applies, which this tab does not do.`);
  }
  if (doT > UG28_LIMITS.theoryMaxDoT) throw new Error(`Do/t = ${doT.toFixed(0)} is above Figure G's last line, 1000.`);
  let L = lOverDo;
  if (L > UG28_LIMITS.maxLOverDo) {
    L = UG28_LIMITS.maxLOverDo;
    notes.push('L/Do above 50: 50 used.');
  }
  if (L < UG28_LIMITS.minLOverDo) {
    L = UG28_LIMITS.minLOverDo;
    notes.push('L/Do below 0.05: 0.05 used.');
  }
  let A;
  let source;
  const whole = TABLE_G_ROWS;
  const k = whole.findIndex((r) => r.doT >= doT);
  let filled;
  if (whole[k].doT === doT) {
    const a = rowFactorA(whole[k], L);
    A = a.A;
    filled = a.filled;
  } else {
    const lo = whole[k - 1];
    const hi = whole[k];
    const f = (ln(doT) - ln(lo.doT)) / (ln(hi.doT) - ln(lo.doT));
    const aLo = rowFactorA(lo, L);
    const aHi = rowFactorA(hi, L);
    A = Math.exp(ln(aLo.A) + f * (ln(aHi.A) - ln(aLo.A)));
    filled = aLo.filled || aHi.filled;
  }
  if (filled) {
    if (!allowTheory) throw new Error(`Do/t ${doT.toFixed(1)}, L/Do ${L.toFixed(3)}: the Table G rows in hand have no value here (a gap or the row's end).`);
    source = 'Figure G recomputed, anchored to Table G (no tabulated value here)';
    notes.push(UG28_FILLED_WARNING);
  } else source = 'Table G';
  if (A > UG28_LIMITS.maxA) {
    A = UG28_LIMITS.maxA;
    notes.push('A above 0.1: 0.1 used.');
  }
  return { A, lOverDoUsed: L, source, notes };
}

/**
 * Figure G's basis, as far as it can be recomputed: von Mises's elastic buckling pressure of a simply supported
 * cylinder under lateral and end pressure, with R = Do/2 and nu = 0.3, written as the hoop strain
 * A = p·(Do/t) / (2E). (Long cylinders give A = (t/Do)²/(1 − ν²), the 1.1/(Do/t)² the chart shows.)
 * The lowest over the number of lobes n taken as a continuous number from 2 (judgement: whole numbers of lobes put
 * cusps in the curve that the table does not have, and missed Table G by up to 22 %; see U8 in the doc).
 */
export function figureGTheoryA(doT, lOverDo, nu = 0.3) {
  const tR = 2 / doT; // t / R with R = Do/2
  const alpha = Math.PI / (2 * lOverDo); // pi R / L
  const a2 = alpha * alpha;
  let best = Infinity;
  for (let n = 2; n <= 400; n += 0.01) {
    const n2 = n * n;
    const denom = n2 - 1 + 0.5 * a2;
    const memb = (a2 * a2) / ((n2 + a2) * (n2 + a2));
    const bend = ((tR * tR) / (12 * (1 - nu * nu))) * ((n2 + a2) * (n2 + a2) - 2 * n2 + 1);
    const pOverE = (tR * (memb + bend)) / denom;
    if (pOverE < best) best = pOverE;
  }
  return (best * doT) / 2;
}

/** Factor B from a material table at temperature T and factor A. Returns { B, elastic, E } . */
export function factorB(chartKey, T, A, { elasticModulus } = {}) {
  const chart = MATERIAL_CHARTS[chartKey];
  if (!chart) throw new Error(`No material table "${chartKey}" in hand.`);
  const temps = chart.temps;
  if (chart.firstCurveUpTo && T < temps[0].t) T = temps[0].t; // the chart's top curve reads "up to" its temperature
  if (!(T >= temps[0].t && T <= temps[temps.length - 1].t)) {
    throw new Error(`${T} °C is outside the ${chartKey} temperatures in hand (${chart.firstCurveUpTo ? 'up to' : temps[0].t + ' to'} ${temps[temps.length - 1].t} °C).`);
  }
  const atTemp = (row) => {
    const pts = row.rows;
    const Eline = row.E > 0 ? row.E : (2 * pts[0][1]) / pts[0][0]; // a table that gives E (CS-2) uses it
    if (A < pts[0][0]) return { B: (A * Eline) / 2, left: true, Eline };
    if (A >= pts[pts.length - 1][0]) return { B: pts[pts.length - 1][1], left: false, Eline };
    return { B: logLogInterp(pts, A), left: false, Eline };
  };
  let k = temps.findIndex((r) => r.t >= T);
  let lo;
  let hi;
  let f;
  if (temps[k].t === T) {
    lo = temps[k];
    hi = temps[k];
    f = 0;
  } else {
    lo = temps[k - 1];
    hi = temps[k];
    f = (T - lo.t) / (hi.t - lo.t);
  }
  const bl = atTemp(lo);
  const bh = atTemp(hi);
  const Etable = bl.Eline + f * (bh.Eline - bl.Eline);
  // A table that gives E at each curve (CS-2): that E, as the code takes E from the material chart. Otherwise the E
  // given, else the one the table's first point implies.
  const E = temps[0].E > 0 ? Etable : elasticModulus > 0 ? elasticModulus : Etable;
  const firstA = lo.rows[0][0] + f * (hi.rows[0][0] - lo.rows[0][0]);
  if (A < firstA) {
    // Left of the material line: the code uses E directly (Pa = 2AE/3(Do/t), or 0.0625E/(Ro/t)² for heads).
    return { B: (A * E) / 2, elastic: true, E, Etable };
  }
  return { B: bl.B + f * (bh.B - bl.B), elastic: false, E, Etable };
}

/**
 * Factor A from factor B on a material table at temperature T: the inverse of factorB, for the code's steps that
 * start from B (rings, Appendix 1-8). Found on log A between 1e-7 and 0.1 (factorB rises with A, then is flat).
 * Returns { A, elastic, E } or { error } when B is above the chart's top at T (the section is too small).
 */
export function factorAFromB(chartKey, T, B) {
  if (!(B > 0)) throw new Error('Factor B must be positive.');
  const at = (A) => factorB(chartKey, T, A).B;
  let lo = Math.log(1e-7);
  let hi = Math.log(0.1);
  if (at(Math.exp(hi)) < B) return { error: `Factor B ${B.toPrecision(4)} is above the top of the ${chartKey} curve at ${T} °C: the section is too small.` };
  for (let i = 0; i < 200; i += 1) {
    const mid = 0.5 * (lo + hi);
    if (at(Math.exp(mid)) < B) lo = mid;
    else hi = mid;
  }
  const A = Math.exp(hi);
  const fb = factorB(chartKey, T, A);
  return { A, elastic: fb.elastic, E: fb.E };
}

/** UG-28(c)(1): cylinder. */
export function ug28Shell({ Do, t, L, chart, T, elasticModulus, B: givenB, A: givenA, allowTheory = false }) {
  const doT = Do / t;
  const fa = givenA > 0 ? { A: givenA, lOverDoUsed: L / Do, source: 'A typed in', notes: [] } : factorAShell(doT, L / Do, { allowTheory });
  let B;
  let elastic = false;
  let E = elasticModulus;
  if (givenB > 0) B = givenB;
  else {
    const fb = factorB(chart, T, fa.A, { elasticModulus });
    B = fb.B;
    elastic = fb.elastic;
    E = fb.E;
  }
  const Pa = elastic ? (2 * fa.A * E) / (3 * doT) : (4 * B) / (3 * doT);
  return { kind: 'shell', doT, lOverDo: L / Do, ...fa, B, elastic, E, Pa };
}

/** UG-28(d) and UG-33(a)(1)(b): spherical shell or head, Ro the outside (crown or equivalent) radius. */
export function ug28Head({ Ro, t, chart, T, elasticModulus, B: givenB }) {
  const roT = Ro / t;
  const A = 0.125 / roT;
  let B;
  let elastic = false;
  let E = elasticModulus;
  if (givenB > 0) B = givenB;
  else {
    const fb = factorB(chart, T, A, { elasticModulus });
    B = fb.B;
    elastic = fb.elastic;
    E = fb.E;
  }
  const Pa = elastic ? (0.0625 * E) / (roT * roT) : B / roT;
  return { kind: 'head', roT, A, B, elastic, E, Pa };
}
