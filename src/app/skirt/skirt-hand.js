/**
 * Vessel skirt: the hand checks.
 *
 *  1. The CRF workbook's method (its sample "vessel skirt temp" sheet, reference named on it: K. Escoe, "Piping and
 *     Pipeline Assessment Guide"): the skirt's average temperature T' = Ta + F·(T − Ta), where F is read from a chart
 *     against K·h/√t (h in ft, t in in; K = 1 fully insulated, 1.7 fireproofed, 2.7 not insulated), then the skirt's
 *     growth h·(e(T') − e(Ta)). The workbook reads F from its own digitised copy of the chart (WORKBOOK_F_TABLE, kept
 *     here as the workbook has it, including one step that goes the wrong way at 14.5 → 15), rounds F to 3 decimals,
 *     works in °F, and rounds the two expansions to 6 decimals before taking the difference. All of that is kept, so
 *     the numbers match the workbook exactly.
 *  2. Fin theory, which the chart turns out to be: a skirt heated at its top edge and losing heat from its faces is a
 *     fin, θ(x)/θ0 = cosh(m(h − x)) / cosh(m·h), m² = h_c / (k·t) (h_c the film coefficient summed over both faces,
 *     k the conductivity), and its average is F = tanh(m·h) / (m·h). With m·h = c·K·h/√t (ft, in), c = 0.444 is the
 *     least-squares fit to the workbook's table (RMS 0.0065 in F). So K stands for √(h_c/k) in chart units.
 *  3. Shell theory at the skirt's top (Timoshenko's long cylinder): the skirt's free radial growth R·α·θ(x) follows its
 *     temperature, the vessel holds the top at R·α·θ0 with no rotation, and the difference bends the skirt. A rigid
 *     junction, so an upper estimate of the bending at the top for that temperature profile.
 *
 * Expansion: this module takes the skirt's mean coefficient α (1/°C) between Ta and T', or a table of total expansion;
 * it holds no code table. Pure; no DOM. Units: mm, °C, MPa unless a name says otherwise.
 */

/** The workbook's chart: [K·h/√t, F]; F in steps of 1/138 (a digitised graph). As in the workbook, not smoothed. */
export const WORKBOOK_F_TABLE = Object.freeze([
  [0, 1], [0.5, 134 / 138], [1, 128 / 138], [1.5, 122 / 138], [2, 114 / 138], [2.5, 98 / 138], [3, 90 / 138],
  [3.5, 82 / 138], [4, 74 / 138], [4.5, 68 / 138], [5, 62 / 138], [5.5, 56 / 138], [6, 52 / 138], [6.5, 48 / 138],
  [7, 44 / 138], [7.5, 41 / 138], [8, 38 / 138], [8.5, 36 / 138], [9, 33 / 138], [9.5, 32 / 138], [10, 30 / 138],
  [10.5, 29 / 138], [11, 28 / 138], [11.5, 27 / 138], [12, 26 / 138], [12.5, 25 / 138], [13, 24.5 / 138],
  [13.5, 24 / 138], [14, 22 / 138], [14.5, 21 / 138], [15, 22.5 / 138], [15.5, 20 / 138], [16, 19.6 / 138],
  [16.5, 19 / 138], [17, 18.5 / 138], [17.5, 18 / 138], [18, 17 / 138], [18.5, 16.5 / 138], [19, 16 / 138],
  [19.5, 15.5 / 138], [20, 15 / 138], [20.5, 14.5 / 138], [21, 14.2 / 138], [21.5, 14 / 138], [22, 13 / 138],
  [22.5, 12.5 / 138], [23, 12.2 / 138], [23.5, 12 / 138], [24, 11.8 / 138], [24.5, 11.6 / 138], [25, 11.4 / 138],
  [25.5, 11.3 / 138], [26, 11.2 / 138], [26.5, 11.1 / 138], [27, 11 / 138], [27.5, 10.9 / 138], [28, 10.8 / 138],
  [28.5, 10.7 / 138], [29, 10.6 / 138], [29.5, 10.4 / 138], [30, 10.2 / 138], [30.5, 10 / 138], [31, 9.8 / 138],
  [31.5, 9.6 / 138], [32, 9.4 / 138], [32.5, 9.2 / 138], [33, 9 / 138], [33.5, 8.8 / 138], [34, 8.6 / 138],
]);

/** The workbook's insulation constants. */
export const INSULATION_K = Object.freeze({ INSULATED: 1, FIREPROOFED: 1.7, BARE: 2.7 });
export const INSULATION_WORDS = Object.freeze({
  INSULATED: 'Skirt fully insulated (K = 1)',
  FIREPROOFED: 'Skirt fireproofed, insulated (K = 1.7)',
  BARE: 'Skirt not insulated (K = 2.7)',
});

/** c in m·h = c·K·h/√t (h ft, t in): the least-squares fit of tanh(x)/x to WORKBOOK_F_TABLE. */
export const FIN_CHART_CONSTANT = 0.444;

const MM_PER_FT = 304.8;
const MM_PER_IN = 25.4;
export const toF = (c) => 1.8 * c + 32;
export const toC = (f) => (f - 32) / 1.8;
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

/** K·h/√t with h in ft and t in in, from mm. */
export function chartParameter(K, heightMm, thicknessMm) {
  return (K * (heightMm / MM_PER_FT)) / Math.sqrt(thicknessMm / MM_PER_IN);
}

/** F from the workbook's table: linear between points, 1 at 0, held at the last point beyond 34 (as the workbook). */
export function workbookF(x) {
  const t = WORKBOOK_F_TABLE;
  if (!(x >= 0)) throw new Error('K·h/√t must be zero or more.');
  if (x === 0) return 1;
  if (x >= t.at(-1)[0]) return t.at(-1)[1];
  for (let i = 1; i < t.length; i += 1) {
    if (x <= t[i][0]) {
      const [x0, f0] = t[i - 1];
      const [x1, f1] = t[i];
      return ((f1 - f0) / (x1 - x0)) * (x - x0) + f0;
    }
  }
  return t.at(-1)[1];
}

/** Linear interpolation in a table of [°C, total expansion mm/mm], as the workbook does. */
export function expansionFromTable(table, tempC) {
  if (tempC < table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i += 1) {
    if (tempC <= table[i][0]) {
      const [t0, e0] = table[i - 1];
      const [t1, e1] = table[i];
      return ((e1 - e0) / (t1 - t0)) * (tempC - t0) + e0;
    }
  }
  throw new Error(`${tempC} °C is past the end of the expansion table.`);
}

/**
 * The workbook's calculation. `expansion` is either { table: [[°C, mm/mm], ...] } (the workbook's way) or
 * { alpha } (mean coefficient, 1/°C, between Ta and T'). Returns every intermediate the workbook shows.
 */
export function workbookSkirt({ ambientC, topC, K, heightMm, thicknessMm, expansion }) {
  if (!(heightMm > 0) || !(thicknessMm > 0)) throw new Error('Skirt height and thickness must be more than zero.');
  if (!(K > 0)) throw new Error('K must be more than zero.');
  if (!(topC > ambientC)) throw new Error('The top of the skirt must be hotter than ambient for this method.');
  const ambientF = toF(ambientC);
  const topF = toF(topC);
  const deltaF = topF - ambientF;
  const x = chartParameter(K, heightMm, thicknessMm);
  const F = workbookF(x);
  const deltaPrimeF = round(F, 3) * deltaF;
  const meanF = deltaPrimeF + ambientF;
  const meanC = toC(meanF);
  let eMean; let eAmbient; let strain;
  if (expansion?.table) {
    eMean = expansionFromTable(expansion.table, meanC);
    eAmbient = expansionFromTable(expansion.table, ambientC);
    strain = round(eMean, 6) - round(eAmbient, 6);
  } else if (Number.isFinite(expansion?.alpha)) {
    strain = expansion.alpha * (meanC - ambientC);
  } else {
    throw new Error('Give an expansion table or a mean coefficient.');
  }
  return {
    ambientF, topF, deltaF, chartParameter: x, F, Frounded: round(F, 3), deltaPrimeF, meanF, meanC,
    eMean, eAmbient, strain, growthMm: heightMm * strain,
    beyondChart: x > WORKBOOK_F_TABLE.at(-1)[0],
  };
}

/** m (1/mm) of the fin that matches the chart for this K and wall. */
export function finM(K, thicknessMm) {
  return (FIN_CHART_CONSTANT * K) / (MM_PER_FT * Math.sqrt(thicknessMm / MM_PER_IN));
}

/** h_c / k (1/mm), both faces together, for this K and wall: m²·t. */
export function filmOverConductivity(K, thicknessMm) {
  return finM(K, thicknessMm) ** 2 * thicknessMm;
}

/** Fin profile θ(x)/θ0 with an adiabatic bottom, x down from the top. */
export const finFraction = (m, height, x) => Math.cosh(m * (height - x)) / Math.cosh(m * height);
/** The fin's average θ/θ0 over its height. */
export const finMean = (m, height) => (m * height > 0 ? Math.tanh(m * height) / (m * height) : 1);

/** Fin theory: the same quantities as the workbook from tanh(x)/x, and the profile at 11 points. */
export function finSkirt({ ambientC, topC, K, heightMm, thicknessMm, alpha }) {
  const m = finM(K, thicknessMm);
  const F = finMean(m, heightMm);
  const meanC = ambientC + F * (topC - ambientC);
  const profile = Array.from({ length: 11 }, (_, i) => {
    const x = (heightMm * i) / 10;
    return { x, tempC: ambientC + finFraction(m, heightMm, x) * (topC - ambientC) };
  });
  return { m, mh: m * heightMm, F, meanC, growthMm: Number.isFinite(alpha) ? heightMm * alpha * (meanC - ambientC) : NaN, profile };
}

/**
 * Shell theory: a long cylindrical skirt (mean radius R, wall t), temperature θ(x) above the stress-free state, x
 * down from the top, uniform through the wall. D w'''' + (E t / R²) w = (E t / R) α θ(x), with w(0) = R α θ0 and
 * w'(0) = 0 (the vessel holds the top). θ(x) = θ0 Σ aᵢ e^{sᵢ x}: the fin profile (two terms) or a plain exponential
 * e^{−m x} (one term). Semi-infinite: needs β·h above about 3.
 * Returns { beta, w(x), w1(x), w2(x), moment(x) (N·mm/mm), bendingStress(x) (σ_x at the outside, +ve tension),
 *   hoopMembrane(x), topBending, topHoop }.
 */
export function shellSkirt({ radius, thickness, E, nu, alpha, theta0, m, height = Infinity, profile = 'fin' }) {
  const beta = ((3 * (1 - nu * nu)) / (radius * radius * thickness * thickness)) ** 0.25;
  const D = (E * thickness ** 3) / (12 * (1 - nu * nu));
  const terms = profile === 'exp' || !Number.isFinite(height)
    ? [{ a: 1, s: -m }]
    : [{ a: Math.exp(m * height) / (2 * Math.cosh(m * height)), s: -m }, { a: Math.exp(-m * height) / (2 * Math.cosh(m * height)), s: m }];
  // Particular: w_p = Σ P e^{s x}, P = R α θ0 a · 4β⁴ / (s⁴ + 4β⁴).
  const wp = terms.map(({ a, s }) => ({ P: (radius * alpha * theta0 * a * 4 * beta ** 4) / (s ** 4 + 4 * beta ** 4), s }));
  const wp0 = wp.reduce((acc, t) => acc + t.P, 0);
  const wp1 = wp.reduce((acc, t) => acc + t.P * t.s, 0);
  const C1 = radius * alpha * theta0 - wp0;
  const C2 = C1 - wp1 / beta;
  const theta = (x) => theta0 * terms.reduce((acc, t) => acc + t.a * Math.exp(t.s * x), 0);
  const w = (x) => wp.reduce((acc, t) => acc + t.P * Math.exp(t.s * x), 0) + Math.exp(-beta * x) * (C1 * Math.cos(beta * x) + C2 * Math.sin(beta * x));
  const w2 = (x) => wp.reduce((acc, t) => acc + t.P * t.s * t.s * Math.exp(t.s * x), 0)
    + 2 * beta * beta * Math.exp(-beta * x) * (C1 * Math.sin(beta * x) - C2 * Math.cos(beta * x));
  const w1 = (x) => wp.reduce((acc, t) => acc + t.P * t.s * Math.exp(t.s * x), 0)
    + beta * Math.exp(-beta * x) * ((C2 - C1) * Math.cos(beta * x) - (C1 + C2) * Math.sin(beta * x));
  const moment = (x) => -D * w2(x);
  const bendingStress = (x) => (6 * moment(x)) / (thickness * thickness);
  const hoopMembrane = (x) => E * (w(x) / radius - alpha * theta(x));
  return {
    beta, D, w, w1, w2, theta, moment, bendingStress, hoopMembrane,
    topBending: bendingStress(0), topHoop: hoopMembrane(0) + nu * bendingStress(0),
    semiInfinite: beta * height >= 3,
  };
}

export const SKIRT_HAND_LIMITS = Object.freeze([
  'The workbook\'s F is read from a digitised chart (K·h/√t up to 34; held at its last value beyond). One point of the digitised chart goes the wrong way (K·h/√t 14.5 to 15); it is kept as the workbook has it.',
  'K is the workbook\'s insulation constant: 1 fully insulated, 1.7 fireproofed, 2.7 not insulated. Where its values come from is not stated in the workbook.',
  'The top of the skirt is taken at the vessel\'s design temperature (the workbook\'s input). The base is not cooled by the foundation (adiabatic end, as the fin model behind the chart).',
  'The growth uses the skirt\'s average temperature and one mean expansion coefficient, from ASME II-D for the material chosen or typed. II-D calls its expansion values typical, to within 10 %. No conductivity is used.',
  'The workbook\'s guard checks T\' above 450 °C, but its expansion table stops at 450 °F (232 °C). Here a typed coefficient is used at any temperature; II-D\'s is given only inside its table.',
  'Shell theory at the top assumes a rigid vessel at the top of the skirt (no rotation, radial growth of the vessel at the top temperature): an upper estimate for that temperature profile. It gives no stress at a hot box, a knuckle or a weld.',
]);
