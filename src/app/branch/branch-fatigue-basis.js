/**
 * How far the Branch tab's fatigue screen can be off, said on the tab (roadmap 3.2, docs/BRANCH.md section 6).
 *
 * The screen reads its hot spots from the tab's main shell FE, which has no weld in it. The stress across the weld's toe
 * was compared with CalculiX solids that have the weld, on 8 branches without a pad (tools/calculix/solid/sizes.mjs; the
 * figures are in public/calculix/sizes.json, `across.main` against `across.solid`). Under a moment round the run (MC, out
 * of plane) it reads low: the unsafe side. scripts/wrc-branch-fatigue-warning-check.mjs works these figures out again from
 * that file, so the words cannot go stale. Pure; no DOM.
 */
export const NO_WELD_AGAINST_SOLID = Object.freeze({
  branches: 8,
  /** Out-of-plane: how many read low, the least and the most of those (%), the highest reading of all (%). */
  outOfPlane: Object.freeze({ low: 7, leastLow: 12, mostLow: 21, highest: 1 }),
  /** In-plane: the lowest and the highest reading (%). */
  inPlane: Object.freeze({ mostLow: 4, highest: 11 }),
  /** What the most low out-of-plane stress does: the allowed range too large by (%), the life too long by (times). */
  allowedRangeOver: 26,
  lifeOver: 2,
});

/** The warning's heading and sentences. */
export function branchFatigueWarning(f = NO_WELD_AGAINST_SOLID) {
  const { outOfPlane: o, inPlane: i } = f;
  return {
    title: 'Warning: the out-of-plane range below can be unsafe.',
    text: `The shell FE run above has no weld in it. Against solid FE models with the weld, on ${f.branches} branches without a pad, its out-of-plane hot-spot stress read ${o.leastLow} to ${o.mostLow} % low on ${o.low} of them and ${o.highest} % high on the other. The out-of-plane moment range shown can so be up to ${f.allowedRangeOver} % too large, and a life up to about ${f.lifeOver} times too long. In-plane read from ${i.mostLow} % low to ${i.highest} % high. Torsion, and a branch with a pad, were not compared.`,
  };
}
