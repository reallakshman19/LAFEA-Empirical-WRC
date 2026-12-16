/**
 * Decision 25, batch 2a: the line properties of a weld outline (the attachment treated as lines), exactly.
 *
 * Plan coordinates on the pipe surface: x along the pipe axis, y around it (arc length), both in mm. An outline is a
 * list of straight segments { x1, y1, x2, y2 }. For lines (Blodgett's "weld as a line", the Kellogg line-load method),
 * each segment counts by its length only, so for any outline:
 *   length L = Σ ℓ;  centroid x̄ = Σ ℓ·xm / L (likewise ȳ);
 *   I_L = Σ ∫ (x − x̄)² ds  (resists the longitudinal moment ML: distances along the pipe),
 *   I_C = Σ ∫ (y − ȳ)² ds  (resists the circumferential moment MC: distances around the pipe);
 *   c_L, c_C = the largest |x − x̄|, |y − ȳ| on the outline (at segment ends, as the outline is straight lines).
 * On a straight segment ∫ u² ds = ℓ·(u1² + u1·u2 + u2²)/3 exactly, with u measured from the centroid.
 * Units: mm, mm² ... I in mm³ (length × distance²), as for lines; the line load of a moment is f = M·c / I (N/mm).
 * Pure: no DOM.
 */

const segLength = (s) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
const sq3 = (a, b) => (a * a + a * b + b * b) / 3;

/**
 * { length, xBar, yBar, IL, IC, cL, cC, segments } of an outline; `segments` are the non-zero ones.
 * Throws a plain Error when there is no outline (no segment of non-zero length).
 */
export function outlineProperties(segments) {
  const list = (segments ?? []).filter((s) => [s.x1, s.y1, s.x2, s.y2].every(Number.isFinite) && segLength(s) > 0);
  if (!list.length) throw new Error('The shoe has no weld line: add a web or a gusset with a length.');
  const length = list.reduce((sum, s) => sum + segLength(s), 0);
  const xBar = list.reduce((sum, s) => sum + segLength(s) * (s.x1 + s.x2) / 2, 0) / length;
  const yBar = list.reduce((sum, s) => sum + segLength(s) * (s.y1 + s.y2) / 2, 0) / length;
  let IL = 0;
  let IC = 0;
  let cL = 0;
  let cC = 0;
  for (const s of list) {
    const l = segLength(s);
    IL += l * sq3(s.x1 - xBar, s.x2 - xBar);
    IC += l * sq3(s.y1 - yBar, s.y2 - yBar);
    cL = Math.max(cL, Math.abs(s.x1 - xBar), Math.abs(s.x2 - xBar));
    cC = Math.max(cC, Math.abs(s.y1 - yBar), Math.abs(s.y2 - yBar));
  }
  return { length, xBar, yBar, IL, IC, cL, cC, segments: list };
}

/**
 * The line loads (N/mm) on an outline from the longitudinal and circumferential moments (N·mm) and the vertical
 * load (N): fL = ML·cL / IL, fC = MC·cC / IC, fA = W / length. A moment on an outline with no inertia about its
 * axis (a single straight line has none across itself) is refused with a reason, not divided by zero.
 */
export function lineLoads(props, { ML = 0, MC = 0, W = 0 }) {
  const reasons = [];
  if (ML && !(props.IL > 0)) reasons.push('The weld outline has no length along the pipe, so it cannot carry the longitudinal moment: add a web or widen the shoe.');
  if (MC && !(props.IC > 0)) reasons.push('The weld outline has no width around the pipe, so it cannot carry the circumferential moment: add a gusset, or weld the web on both faces.');
  if (reasons.length) return { ok: false, reasons };
  return {
    ok: true,
    fL: ML ? Math.abs(ML) * props.cL / props.IL : 0,
    fC: MC ? Math.abs(MC) * props.cC / props.IC : 0,
    fA: Math.abs(W) / props.length,
  };
}
