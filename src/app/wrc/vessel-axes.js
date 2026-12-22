/**
 * Canvas step A5: loads entered in the vessel's global axes (roadmap stage A, empirical track).
 *
 * Owner decision 10 (2026-11-29): CAESAR II's global axes, Y up, by default, and configurable. A load case
 * can be entered as the global forces and moments a piping program reports for the nozzle (Fx Fy Fz, Mx My
 * Mz); they are converted to the attachment's own WRC 537 loads (P, Vc, Vl, Mc, Ml, Mt) from its angle
 * around the shell. The WRC 537 calculation does not change: it still takes WRC loads.
 *
 * The axes (shared by the shell):
 * - up: the global vertical axis, Y (CAESAR II) or Z;
 * - axis: the shell's axis as a global direction, from the end the position along is measured from;
 * - zero: the global direction of 0° around the shell (perpendicular to the axis). For a horizontal vessel
 *   it is usually up, so 0° is the top; for a vertical vessel it is a plan direction.
 * Angles go clockwise looking from the station end, as everywhere in the app, so at angle θ the attachment
 * points along n = cos θ·zero + sin θ·(axis × zero).
 *
 * The conversion, with L the shell axis and n the attachment's direction (both unit vectors) and c = n × L:
 *   P = F·n   Vc = −F·c   Vl = F·L   Mc = −M·L   Ml = −M·c   Mt = −M·n
 * This is CAESAR II's conversion: on the CAESAR II check case in docs/emp1 (a vertical vessel, axis +Y, with
 * the nozzle along +X) it gives exactly the WRC loads CAESAR II printed for all three load cases (sustained,
 * expansion, occasional). It uses only n and L, so it does not depend on how the vessel sits in the global
 * axes; other orientations have not been checked against a piping program. Pressure thrust is not added.
 *
 * Loads keep the attachment's force and moment units; the conversion does not change units.
 */

export const GLOBAL_KEYS = Object.freeze(['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz']);
export const FORCE_KEYS = Object.freeze(['Fx', 'Fy', 'Fz']);
export const DIRECTIONS = Object.freeze(['+X', '-X', '+Y', '-Y', '+Z', '-Z']);
export const UP_AXES = Object.freeze({ Y: 'Y up (CAESAR II)', Z: 'Z up' });
/** CAESAR II, Y up, a horizontal vessel along global X with 0° at the top. */
export const DEFAULT_AXES = Object.freeze({ up: 'Y', axis: '+X', zero: '+Y' });

const VEC = Object.freeze({ X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] });

/** A direction name ('+X', '-Z', …) as a unit vector. */
export function vec(name) {
  const v = VEC[String(name).slice(1)];
  return String(name)[0] === '-' ? v.map((k) => -k) : [...v];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Noise from cos 90° and the like set to exactly 0, so a direction reads (0, 1, 0). */
const tidy = (v) => v.map((k) => (Math.abs(k) < 1e-12 ? 0 : k));

/** The directions at right angles to `axis`, for 0° around the shell. */
export function zeroChoices(axis) {
  const a = vec(axis);
  return DIRECTIONS.filter((d) => dot(vec(d), a) === 0);
}

/** Valid axes: a known up axis and shell axis, and a 0° direction at right angles to the shell axis. */
export function cleanAxes(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const up = UP_AXES[src.up] ? src.up : DEFAULT_AXES.up;
  const axis = DIRECTIONS.includes(src.axis) ? src.axis : DEFAULT_AXES.axis;
  const choices = zeroChoices(axis);
  let zero = choices.includes(src.zero) ? src.zero : null;
  if (!zero) zero = choices.includes(`+${up}`) ? `+${up}` : choices[0];
  return { up, axis, zero };
}

/**
 * Axes with the up axis changed to `up`, keeping their meaning: a vertical vessel stays vertical, and a 0°
 * direction that was up stays up.
 */
export function withUp(axes, up) {
  const a = cleanAxes(axes);
  if (!UP_AXES[up] || up === a.up) return a;
  const swap = (d) => (d.slice(1) === a.up ? `${d[0]}${up}` : d.slice(1) === up ? `${d[0]}${a.up}` : d);
  return cleanAxes({ up, axis: swap(a.axis), zero: swap(a.zero) });
}

/** True when the shell's axis is the vertical one. */
export function isVertical(axes) { const a = cleanAxes(axes); return a.axis.slice(1) === a.up; }

/** The attachment's frame: L the shell axis, n its own direction (out of the shell), c = n × L. */
export function frameAt(axes, angleDeg) {
  const a = cleanAxes(axes);
  const L = vec(a.axis);
  const z = vec(a.zero);
  const side = cross(L, z); // 90° clockwise from 0°, looking along the axis from the station end
  const t = (Number(angleDeg) || 0) * Math.PI / 180;
  const n = tidy([0, 1, 2].map((k) => Math.cos(t) * z[k] + Math.sin(t) * side[k]));
  return { L, n, c: tidy(cross(n, L)) };
}

/** Global forces and moments → the attachment's WRC 537 loads, in the same units. */
export function toWrcLoads(g, frame) {
  const F = [Number(g?.Fx) || 0, Number(g?.Fy) || 0, Number(g?.Fz) || 0];
  const M = [Number(g?.Mx) || 0, Number(g?.My) || 0, Number(g?.Mz) || 0];
  const { L, n, c } = frame;
  const z = (v) => (v === 0 ? 0 : v); // no −0 in the boxes
  // A blank is not a zero: with one force (or moment) left blank, no WRC force (or moment) is known.
  const [noF, noM] = [['Fx', 'Fy', 'Fz'], ['Mx', 'My', 'Mz']].map((keys) => keys.some((k) => g?.[k] === ''));
  const [f, m] = [(v) => (noF ? '' : z(v)), (v) => (noM ? '' : z(v))];
  return { P: f(dot(F, n)), Vc: f(-dot(F, c)), Vl: f(dot(F, L)), Mc: m(-dot(M, L)), Ml: m(-dot(M, c)), Mt: m(-dot(M, n)) };
}

/** WRC 537 loads → global forces and moments (the inverse: n, L and c are at right angles). */
export function toGlobalLoads(w, frame) {
  const { L, n, c } = frame;
  const P = Number(w?.P) || 0; const Vc = Number(w?.Vc) || 0; const Vl = Number(w?.Vl) || 0;
  const Mc = Number(w?.Mc) || 0; const Ml = Number(w?.Ml) || 0; const Mt = Number(w?.Mt) || 0;
  const F = [0, 1, 2].map((k) => P * n[k] + Vl * L[k] - Vc * c[k]);
  const M = [0, 1, 2].map((k) => -Mt * n[k] - Mc * L[k] - Ml * c[k]);
  const z = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
  const [noF, noM] = [['P', 'Vc', 'Vl'], ['Mc', 'Ml', 'Mt']].map((keys) => keys.some((k) => w?.[k] === ''));
  const [f, m] = [(v) => (noF ? '' : z(v)), (v) => (noM ? '' : z(v))]; // a blank is not a zero, as in toWrcLoads()
  return { Fx: f(F[0]), Fy: f(F[1]), Fz: f(F[2]), Mx: m(M[0]), My: m(M[1]), Mz: m(M[2]) };
}

/** Global loads with every key a number (0 when missing). */
export function cleanGlobal(g) {
  return Object.fromEntries(GLOBAL_KEYS.map((k) => [k, g?.[k] === '' ? '' : Number(g?.[k] ?? 0) || 0]));
}

/** The case with every load case that was entered in global axes converted to its WRC loads. */
export function withGlobalLoads(c) {
  if (!Array.isArray(c?.loadCases) || !c.loadCases.some((lc) => lc.global)) return c;
  const frame = frameAt(c.axes, c.attachmentAngle);
  // Without the attachment's angle the global loads cannot be converted: no WRC load is known.
  const given = (g) => (c.attachmentAngle === '' ? Object.fromEntries(GLOBAL_KEYS.map((k) => [k, ''])) : g);
  return { ...c, loadCases: c.loadCases.map((lc) => (lc.global ? { ...lc, loads: toWrcLoads(given(lc.global), frame) } : lc)) };
}

/** True when any load case of the case is entered in global axes. */
export function usesGlobal(c) { return Array.isArray(c?.loadCases) && c.loadCases.some((lc) => lc.global); }

/** A direction as CAESAR II shows a direction cosine: (0.000, 1.000, 0.000). */
export function cosineText(v) {
  return `(${v.map((k) => (Math.abs(k) < 5e-4 ? 0 : k).toFixed(3)).join(', ')})`;
}

/** The axes in words, for the form and the report. */
export function axesText(axes) {
  const a = cleanAxes(axes);
  const shell = isVertical(a) ? 'vertical shell' : 'horizontal shell';
  return `${a.up} up, ${shell} along ${a.axis} from the station end, 0° towards ${a.zero}`;
}

export const CONVERSION_TEXT = 'P = F·n, Vc = −F·c, Vl = F·L, Mc = −M·L, Ml = −M·c, Mt = −M·n, with L the shell axis, n the attachment direction and c = n × L';
export const CHECKED_TEXT = 'This is the conversion CAESAR II uses: it gives exactly the WRC loads CAESAR II printed on its check case (a vertical vessel, three load cases). Other orientations follow from the same rule but have not been checked against a piping program. Pressure thrust is not added.';
