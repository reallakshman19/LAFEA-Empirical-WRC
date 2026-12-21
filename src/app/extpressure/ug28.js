// UG-28 / UG-33 external pressure by the code's chart method (ASME VIII-1), from the tables in ug28-tables.js.
// An empirical (code) calculation: it takes nothing from the FE buckling result and gives nothing to it.
// Units: any consistent set (the tab uses mm and MPa); A is a strain, B is a stress in the table's unit.

import { TABLE_G, MATERIAL_TABLES } from './ug28-tables.js';

export const UG28_LIMITS = Object.freeze({
  minLOverDo: 0.05,
  maxLOverDo: 50,
  maxA: 0.1,
  minDoT: 10, // UG-28(c)(2), for Do/t below 10, is a different procedure and is not done here
  tableMaxDoT: 125, // the last whole Table G row in hand
  theoryMaxDoT: 1000, // the chart's own last line
});

const ln = Math.log;

/** Shown with every factor A taken from the recomputed Figure G (the owner's choice, 2026-12-20). */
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

/** A from one Table G row at L/Do: inside the row, log-log; short of its first L/Do the line runs off the top of the chart. */
function rowA(row, lOverDo) {
  const pts = row.rows;
  if (lOverDo >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  return logLogInterp(pts, lOverDo); // short of the first L/Do this runs on past the chart's top; capped at 0.1 below
}

/**
 * Factor A for a cylinder by Figure G.
 * Inside Table G's whole rows (Do/t 10 to 125): the table, log-interpolated between rows of Do/t.
 * Beyond (Do/t over 125, to 1000): refused unless the caller asks with allowTheory. Check U8 (theory against
 * Table G) missed its pre-set 6 % by one cell; the owner chose to use the recomputed Figure G there with a warning
 * (2026-12-20), so the tab asks for it and the result carries UG28_RECOMPUTED_WARNING.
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
  const whole = TABLE_G.filter((r) => !r.partial);
  if (doT <= UG28_LIMITS.tableMaxDoT) {
    const k = whole.findIndex((r) => r.doT >= doT);
    if (whole[k].doT === doT) A = rowA(whole[k], L);
    else {
      const lo = whole[k - 1];
      const hi = whole[k];
      const f = (ln(doT) - ln(lo.doT)) / (ln(hi.doT) - ln(lo.doT));
      A = Math.exp(ln(rowA(lo, L)) + f * (ln(rowA(hi, L)) - ln(rowA(lo, L))));
    }
    source = 'Table G';
  } else {
    if (!allowTheory) throw new Error(`Do/t = ${doT.toFixed(1)} is beyond the Table G rows in hand (up to 125).`);
    A = figureGTheoryA(doT, L);
    source = 'Figure G recomputed from its buckling formula (beyond Table G in hand)';
    notes.push(UG28_RECOMPUTED_WARNING);
  }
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
  const chart = MATERIAL_TABLES[chartKey];
  if (!chart) throw new Error(`No material table "${chartKey}" in hand.`);
  const temps = chart.temps;
  if (!(T >= temps[0].t && T <= temps[temps.length - 1].t)) {
    throw new Error(`${T} °C is outside the ${chartKey} temperatures in hand (${temps[0].t} to ${temps[temps.length - 1].t} °C).`);
  }
  const atTemp = (row) => {
    const pts = row.rows;
    const Eline = (2 * pts[0][1]) / pts[0][0];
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
  const E = elasticModulus > 0 ? elasticModulus : Etable;
  const firstA = lo.rows[0][0] + f * (hi.rows[0][0] - lo.rows[0][0]);
  if (A < firstA) {
    // Left of the material line: the code uses E directly (Pa = 2AE/3(Do/t), or 0.0625E/(Ro/t)² for heads).
    return { B: (A * E) / 2, elastic: true, E, Etable };
  }
  return { B: bl.B + f * (bh.B - bl.B), elastic: false, E, Etable };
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
