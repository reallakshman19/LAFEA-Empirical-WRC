/**
 * Step E1: WRC 537 (2013) section 3, local stresses in a spherical shell at a round or square attachment.
 *
 * Pure numerics, no DOM. The curve data is emp1-wrc537-spherical-data.generated.js (read from the licensed
 * bulletin PDF, which is never committed). Everything here is taken from WRC 537:
 *  - U = r0/√(Rm·T) (eq. 2), or 0.875·c1/√(Rm·T) for a square attachment (eq. 3);
 *  - a nozzle (hollow attachment) also needs γ = rm/t and τ = T/t (eq. 4); a rigid attachment needs neither;
 *  - radial load P: Figure SR-2 (rigid) or SP-1..SP-10 (nozzle); moment M: SR-3 or SM-1..SM-10;
 *  - stresses from eqs. 6–17, signs from Table 1 as laid out in Tables 2 and 3 (positive P pushes the
 *    attachment into the shell, Figure 1 case I);
 *  - shear V/(π·r0·T) (eq. 19 at sin θ = 1) or V/(4·c1·T) for a square (eq. 20); torsion MT/(2π·r0²·T) (eq. 18),
 *    round attachments only (§3.3.3 has no method for a square one);
 *  - stress intensity by the maximum shear theory (§3.3.5), at the eight points of Table 1 only.
 * One thing is not in WRC 537: between the ten nozzle charts the curve values are interpolated (in γ, then
 * τ). That is engineering judgement and is reported as such.
 *
 * Load names follow WRC 537 section 3: P, V1, V2, M1, M2, MT. M1 and V1 give stress at C and D; M2 and V2
 * at A and B (Table 2).
 */
import { EMP1_WRC537_SPH_FIGURES, EMP1_WRC537_SPH_SOURCE_SHA256 } from './emp1-wrc537-spherical-data.generated.js';

export { EMP1_WRC537_SPH_FIGURES, EMP1_WRC537_SPH_SOURCE_SHA256 };
export const EMP1_WRC537_SPH_LOCATIONS = Object.freeze(['Au', 'Al', 'Bu', 'Bl', 'Cu', 'Cl', 'Du', 'Dl']);

/** The ten nozzle charts by γ: the τ of each (WRC 537 page 33). Figure number = position in this order. */
export const EMP1_WRC537_SPH_NOZZLE_GRID = deepFreeze({ 5: [0.25, 1, 2, 4], 15: [1, 2, 4, 10], 50: [4, 10] });
const NOZZLE_FIGURE = (() => {
  const map = {};
  let n = 0;
  for (const gamma of [5, 15, 50]) for (const tau of EMP1_WRC537_SPH_NOZZLE_GRID[gamma]) { n += 1; map[`${gamma}|${tau}`] = n; }
  return map;
})();

/** Signs of Table 1 / Tables 2 and 3, in the order Au, Al, Bu, Bl, Cu, Cl, Du, Dl, for a positive load. */
const SIGN = deepFreeze({
  pMem: [-1, -1, -1, -1, -1, -1, -1, -1],
  pBend: [-1, 1, -1, 1, -1, 1, -1, 1],
  m1Mem: [0, 0, 0, 0, -1, -1, 1, 1],
  m1Bend: [0, 0, 0, 0, -1, 1, 1, -1],
  m2Mem: [-1, -1, 1, 1, 0, 0, 0, 0],
  m2Bend: [-1, 1, 1, -1, 0, 0, 0, 0],
  v1: [0, 0, 0, 0, -1, -1, 1, 1],
  v2: [1, 1, -1, -1, 0, 0, 0, 0],
  mt: [1, 1, 1, 1, 1, 1, 1, 1],
});
export const EMP1_WRC537_SPH_SIGNS = SIGN;

/** The four curves each load needs: membrane and bending, radial (x) and tangential (y). */
export const EMP1_WRC537_SPH_COMPONENTS = Object.freeze(['Nx', 'Mx', 'Ny', 'My']);

/** Y = (a + cU + eU² + gU³ + iU⁴) / (1 + bU + dU² + fU³ + hU⁴ + jU⁵), coefficients in the order a..j. */
export function emp1Wrc537SphFit(coefficients, U) {
  const [a, b, c, d, e, f, g, h, i, j] = coefficients;
  return (a + c * U + e * U ** 2 + g * U ** 3 + i * U ** 4) / (1 + b * U + d * U ** 2 + f * U ** 3 + h * U ** 4 + j * U ** 5);
}

/** The plotted U range of one curve, [low, high]. */
export function emp1Wrc537SphCurveRange(figure, component) {
  const curve = EMP1_WRC537_SPH_FIGURES[figure]?.curves[component];
  if (!curve) throw sphError('EMP1_WRC537_SPH_CURVE_UNKNOWN', { figure, component });
  return curve.U;
}

/** One curve value. Throws when U is outside the plotted range: the fit is not valid there. */
export function emp1Wrc537SphCurveValue(figure, component, U) {
  const [low, high] = emp1Wrc537SphCurveRange(figure, component);
  if (!(Number.isFinite(U) && U >= low - 1e-12 && U <= high + 1e-12)) throw sphError('EMP1_WRC537_SPH_U_OUTSIDE_CURVE', { figure, component, U, range: [low, high] });
  const value = emp1Wrc537SphFit(EMP1_WRC537_SPH_FIGURES[figure].curves[component].coefficients, U);
  if (!(Number.isFinite(value) && value > 0)) throw sphError('EMP1_WRC537_SPH_CURVE_VALUE_INVALID', { figure, component, U, value });
  return value;
}

/**
 * Which charts give the curve values. Returns { kind, terms, ... }:
 *  - RIGID: SR-2 (P) and SR-3 (M);
 *  - EXACT: the nozzle chart for this (γ, τ);
 *  - INTERPOLATED: up to four nozzle charts, each with its weight (linear in γ and τ, or in log γ and log τ);
 *  - OUTSIDE: no chart covers (γ, τ); `reason` says which limit.
 * Each term is { number, gamma, tau, weight }, figures `SP-number` and `SM-number`; for RIGID one term with number 0.
 */
export function selectEmp1Wrc537SphCharts({ attachment, gamma, tau, coordinate = 'LINEAR' }) {
  if (attachment === 'RIGID') return deepFreeze({ kind: 'RIGID', terms: [{ number: 0, gamma: null, tau: null, weight: 1 }] });
  if (attachment !== 'HOLLOW') throw sphError('EMP1_WRC537_SPH_ATTACHMENT_UNKNOWN', { attachment });
  if (!(gamma > 0) || !(tau > 0)) throw sphError('EMP1_WRC537_SPH_NOZZLE_PARAMETERS_INVALID', { gamma, tau });
  const log = coordinate === 'LOG';
  const rows = [5, 15, 50];
  const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, b);
  if (gamma < rows[0] && !near(gamma, rows[0])) return deepFreeze({ kind: 'OUTSIDE', limit: 'GAMMA_LOW', terms: [] });
  if (gamma > rows.at(-1) && !near(gamma, rows.at(-1))) return deepFreeze({ kind: 'OUTSIDE', limit: 'GAMMA_HIGH', terms: [] });
  const exactGamma = rows.find((g) => near(gamma, g));
  const gammaRows = exactGamma !== undefined ? [[exactGamma, 1]] : bracket(rows, gamma, log);
  const terms = [];
  for (const [g, wg] of gammaRows) {
    const taus = EMP1_WRC537_SPH_NOZZLE_GRID[g];
    const exactTau = taus.find((t) => near(tau, t));
    if (exactTau === undefined && (tau < taus[0] || tau > taus.at(-1))) {
      return deepFreeze({ kind: 'OUTSIDE', limit: 'TAU', gammaRow: g, tauRange: [taus[0], taus.at(-1)], terms: [] });
    }
    const tauRows = exactTau !== undefined ? [[exactTau, 1]] : bracket(taus, tau, log);
    for (const [t, wt] of tauRows) if (wg * wt > 0) terms.push({ number: NOZZLE_FIGURE[`${g}|${t}`], gamma: g, tau: t, weight: wg * wt });
  }
  return deepFreeze({ kind: terms.length === 1 ? 'EXACT' : 'INTERPOLATED', coordinate: log ? 'LOG' : 'LINEAR', terms });
}

function bracket(grid, x, log) {
  const i = grid.findIndex((v) => v > x);
  const lo = grid[i - 1];
  const hi = grid[i];
  const w = log ? (Math.log(x) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : (x - lo) / (hi - lo);
  return [[lo, 1 - w], [hi, w]];
}

/** The figure names for one chart term and load: P → SR-2 / SP-n, M → SR-3 / SM-n. */
export function emp1Wrc537SphFigure(term, load) {
  if (term.number === 0) return load === 'P' ? 'SR-2' : 'SR-3';
  return `${load === 'P' ? 'SP' : 'SM'}-${term.number}`;
}

/**
 * Curves that a selection cannot read at U: [{ figure, component, U, range }]. `loads` says which loads are
 * used ({ P: bool, M: bool }); a load of zero needs no curve.
 */
export function emp1Wrc537SphOutOfRange(selection, U, loads) {
  const out = [];
  for (const load of ['P', 'M']) {
    if (!loads[load]) continue;
    for (const term of selection.terms) {
      const figure = emp1Wrc537SphFigure(term, load);
      for (const component of EMP1_WRC537_SPH_COMPONENTS) {
        const range = emp1Wrc537SphCurveRange(figure, component);
        if (!(U >= range[0] - 1e-12 && U <= range[1] + 1e-12)) out.push({ figure, component, U, range });
      }
    }
  }
  return out;
}

/**
 * The curve values (the dimensionless ordinates) for a selection at U: { P: { Nx, Mx, Ny, My }, M: {...} }
 * and their provenance. A load not used gets nulls. Throws if a used curve cannot be read at U.
 */
export function readEmp1Wrc537SphOrdinates(selection, U, loads) {
  const ordinates = {};
  const provenance = [];
  for (const load of ['P', 'M']) {
    ordinates[load] = {};
    for (const component of EMP1_WRC537_SPH_COMPONENTS) {
      if (!loads[load]) { ordinates[load][component] = null; continue; }
      let value = 0;
      const parts = selection.terms.map((term) => {
        const figure = emp1Wrc537SphFigure(term, load);
        const y = emp1Wrc537SphCurveValue(figure, component, U);
        value += term.weight * y;
        return { figure, weight: term.weight, value: y };
      });
      ordinates[load][component] = value;
      provenance.push({ load, component, value, parts });
    }
  }
  return deepFreeze({ ordinates, provenance });
}

/**
 * Where a dashed "maximum" curve starts, when that is not its printed start. Four are drawn from U ≈ 0.055 only (the
 * others from 0.05). Below that the printed fits of SP-1 My(max) and SM-7 Mx(max) are unusable: their denominators pass
 * through zero at U = 0.0519 and 0.0502.
 */
export const EMP1_WRC537_SPH_MAX_START = deepFreeze({ 'SP-1 My': 0.055, 'SP-2 My': 0.055, 'SP-4 Mx': 0.056, 'SM-7 Mx': 0.055 });

/** The U range of a figure's dashed "maximum" curve for a component, [low, high], or null when it has none. */
export function emp1Wrc537SphMaximumRange(figure, component) {
  const curve = EMP1_WRC537_SPH_FIGURES[figure]?.curves[`${component}(max)`];
  return curve ? [EMP1_WRC537_SPH_MAX_START[`${figure} ${component}`] ?? curve.U[0], curve.U[1]] : null;
}

/**
 * WRC 537 §3.5.2: some stresses peak slightly away from the attachment; the charts show that as a dashed curve, and the
 * designer may use the maximum for a conservative result. From a read of the regular curves (`read`, from
 * readEmp1Wrc537SphOrdinates or a held read) and the same selection and U: each chart's value becomes that of its
 * maximum curve where one is drawn at U and is higher, with the chart's own weight. Returns
 *  - ordinates: as read.ordinates, each raised or equal, never lower;
 *  - raised: [{ load, component, regular, value, figures }] for the values that rise;
 *  - outside: [{ load, component, figure, range, above }], the maximum curves not drawn at U (the regular value is
 *    kept). `above` is how far the maximum curve stands above the regular one at its end nearest U: about 0 where the two
 *    meet (the peak has moved to the attachment), more where the drawing stops short of that. Null when the regular curve
 *    is not drawn there.
 */
export function raiseEmp1Wrc537SphOrdinates(read, U) {
  const ordinates = { P: { ...read.ordinates.P }, M: { ...read.ordinates.M } };
  const raised = [];
  const outside = [];
  for (const { load, component, value: regular, parts } of read.provenance) {
    let value = 0;
    const figures = [];
    for (const part of parts) {
      const range = emp1Wrc537SphMaximumRange(part.figure, component);
      let y = part.value;
      if (range && U >= range[0] - 1e-12 && U <= range[1] + 1e-12) {
        const maximum = emp1Wrc537SphCurveValue(part.figure, `${component}(max)`, U);
        if (maximum > y) { y = maximum; figures.push(part.figure); }
      } else if (range) {
        const end = U < range[0] ? range[0] : range[1];
        const [low, high] = emp1Wrc537SphCurveRange(part.figure, component);
        const above = end >= low && end <= high ? emp1Wrc537SphCurveValue(part.figure, `${component}(max)`, end) / emp1Wrc537SphCurveValue(part.figure, component, end) - 1 : null;
        outside.push({ load, component, figure: part.figure, range, above });
      }
      value += part.weight * y;
    }
    if (!figures.length) continue;
    ordinates[load][component] = value;
    raised.push({ load, component, regular, value, figures });
  }
  return deepFreeze({ ordinates, raised, outside });
}

/**
 * The eight-point stresses (WRC 537 Tables 2 and 3). Input:
 *   geometry { Rm, T, shape: 'ROUND' | 'SQUARE', r0 (round) or c1 (square) }
 *   loads    { P, V1, V2, M1, M2, MT } in N and N·mm
 *   Kn, Kb   stress concentration factors (multiply the load stresses, not shear)
 *   ordinates from readEmp1Wrc537SphOrdinates
 *   directions 'AS_ENTERED' (the default: each load's sign as given, Table 3) or 'WORST': the worst of every
 *            direction of every load. Exact and cheap: reversing M1 with V1 (or M2 with V2) only swaps C with D
 *            (A with B), and reversing every load leaves each stress intensity as it was, so the direct stresses
 *            of all-positive loads cover every direction, and only the shear's sign at a point can differ. At
 *            each point the shear from V and from MT are then taken as adding: |τ| = |τV| + |τMT|. (Not in WRC
 *            537, which takes the loads as given.) Exact for these load stresses ALONE: pressure does not reverse with
 *            the loads, so with pressure added this is not the worst. The calculator searches the directions itself
 *            (src/app/wrc/wrc-directions.js) and calls this engine with the loads as entered.
 * Returns { scale, components: { radial, tangential, shear }, stresses: { radial, tangential, shear, stressIntensity },
 * membrane: { radial, tangential } } with each array in the order of EMP1_WRC537_SPH_LOCATIONS.
 */
export function evaluateEmp1Wrc537Spherical({ geometry, loads, Kn = 1, Kb = 1, ordinates, directions = 'AS_ENTERED' }) {
  const Rm = positive(geometry?.Rm, 'RM');
  const T = positive(geometry?.T, 'T');
  const square = geometry.shape === 'SQUARE';
  const size = positive(square ? geometry.c1 : geometry.r0, square ? 'C1' : 'R0');
  positive(Kn, 'KN');
  positive(Kb, 'KB');
  const L = {};
  for (const k of ['P', 'V1', 'V2', 'M1', 'M2', 'MT']) L[k] = finite(loads?.[k] ?? 0, `LOAD_${k}`);
  if (directions !== 'AS_ENTERED' && directions !== 'WORST') throw sphError('EMP1_WRC537_SPH_DIRECTIONS_UNKNOWN', { directions });
  const worst = directions === 'WORST';
  if (worst) for (const k of Object.keys(L)) L[k] = Math.abs(L[k]);
  if (square && L.MT !== 0) throw sphError('EMP1_WRC537_SPH_SQUARE_TORSION_NOT_COVERED', {});
  const root = Math.sqrt(Rm * T);
  const scale = {
    pMem: Kn * Math.abs(L.P) / T ** 2, // eqs. 6, 9
    pBend: 6 * Kb * Math.abs(L.P) / T ** 2, // eqs. 7, 10
    m1Mem: Kn * Math.abs(L.M1) / (T ** 2 * root), // eqs. 12, 15
    m1Bend: 6 * Kb * Math.abs(L.M1) / (T ** 2 * root), // eqs. 13, 16
    m2Mem: Kn * Math.abs(L.M2) / (T ** 2 * root),
    m2Bend: 6 * Kb * Math.abs(L.M2) / (T ** 2 * root),
    v1: Math.abs(L.V1) / (square ? 4 * size * T : Math.PI * size * T), // eq. 19 / 20
    v2: Math.abs(L.V2) / (square ? 4 * size * T : Math.PI * size * T),
    mt: square ? 0 : Math.abs(L.MT) / (2 * Math.PI * size ** 2 * T), // eq. 18
  };
  const q = (load, component) => {
    if (load === 'P' ? L.P === 0 : L.M1 === 0 && L.M2 === 0) return 0;
    const value = ordinates?.[load]?.[component];
    if (!(Number.isFinite(value) && value > 0)) throw sphError('EMP1_WRC537_SPH_ORDINATE_MISSING', { load, component });
    return value;
  };
  const family = (N, M) => ({
    Pmem: signed(SIGN.pMem, L.P, q('P', N) * scale.pMem),
    Pbend: signed(SIGN.pBend, L.P, q('P', M) * scale.pBend),
    M1mem: signed(SIGN.m1Mem, L.M1, q('M', N) * scale.m1Mem),
    M1bend: signed(SIGN.m1Bend, L.M1, q('M', M) * scale.m1Bend),
    M2mem: signed(SIGN.m2Mem, L.M2, q('M', N) * scale.m2Mem),
    M2bend: signed(SIGN.m2Bend, L.M2, q('M', M) * scale.m2Bend),
  });
  const radial = family('Nx', 'Mx');
  const tangential = family('Ny', 'My');
  const shear = { V1: signed(SIGN.v1, L.V1, scale.v1), V2: signed(SIGN.v2, L.V2, scale.v2), MT: signed(SIGN.mt, L.MT, scale.mt) };
  const sum = (parts) => EMP1_WRC537_SPH_LOCATIONS.map((_, i) => zero(parts.reduce((s, p) => s + p[i], 0)));
  const stresses = {
    radial: sum(Object.values(radial)),
    tangential: sum(Object.values(tangential)),
    shear: worst
      ? EMP1_WRC537_SPH_LOCATIONS.map((_, i) => zero(Math.abs(shear.V1[i]) + Math.abs(shear.V2[i]) + Math.abs(shear.MT[i])))
      : sum(Object.values(shear)),
  };
  stresses.stressIntensity = EMP1_WRC537_SPH_LOCATIONS.map((_, i) => emp1Wrc537SphStressIntensity(stresses.radial[i], stresses.tangential[i], stresses.shear[i]));
  const membrane = {
    radial: sum([radial.Pmem, radial.M1mem, radial.M2mem]),
    tangential: sum([tangential.Pmem, tangential.M1mem, tangential.M2mem]),
  };
  return deepFreeze({ scale, directions, components: { radial, tangential, shear }, stresses, membrane, locations: [...EMP1_WRC537_SPH_LOCATIONS] });
}

/** Maximum shear theory with the through-thickness stress zero (Tables 2 and 3, "combined stress intensity"). */
export function emp1Wrc537SphStressIntensity(sx, sy, tau) {
  const d = Math.sqrt((sx - sy) ** 2 + 4 * tau ** 2);
  const p1 = 0.5 * (sx + sy + d);
  const p2 = 0.5 * (sx + sy - d);
  return Math.max(Math.abs(p1 - p2), Math.abs(p1), Math.abs(p2));
}

function signed(signs, load, magnitude) { const dir = load < 0 ? -1 : 1; return signs.map((s) => zero(s * dir * magnitude)); }
function zero(v) { return Object.is(v, -0) ? 0 : v; }
function positive(v, label) { const n = finite(v, label); if (n <= 0) throw sphError(`EMP1_WRC537_SPH_${label}_NONPOSITIVE`, { value: v }); return n; }
function finite(v, label) { if (!Number.isFinite(v)) throw sphError(`EMP1_WRC537_SPH_${label}_INVALID`, { value: v }); return v; }
function sphError(code, detail) { const e = new TypeError(code); e.code = code; e.detail = detail; return e; }
function deepFreeze(value) { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(deepFreeze); Object.freeze(value); } return value; }
