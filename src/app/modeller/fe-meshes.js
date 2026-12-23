/**
 * Roadmap 2.3: the two meshes that judge a modeller FE result. The mesh shown is the one the feature asks for, as before.
 * The others have three quarters and one and a half times its divisions, the steps between the WRC 537 tab's own three
 * meshes (12, 16 and 24; convergence/nozzle-series.js). Every division has to change, or the meshes would be refined
 * in one direction only, which judges nothing. Pure.
 */
export const COARSER = 3 / 4;
export const FINER = 3 / 2;

/** divisions: { key: { step, least, words } }, step being what the division has to be a multiple of. → { coarse, fine } or { reason }. */
export function judgingMeshes(settings, divisions) {
  const at = (factor) => Object.fromEntries(Object.entries(divisions).map(([key, { step, least }]) => [key, Math.max(least, step * Math.round((factor * settings[key]) / step))]));
  const [coarse, fine] = [at(COARSER), at(FINER)];
  const stuck = Object.keys(divisions).filter((key) => !(coarse[key] < settings[key] && fine[key] > settings[key]));
  if (!stuck.length) return { coarse, fine };
  const least = (key) => { // the fewest divisions that have a coarser and a finer neighbour
    const { step, least: floor } = divisions[key];
    let n = floor;
    while (!(Math.max(floor, step * Math.round((COARSER * n) / step)) < n)) n += step;
    return n;
  };
  return { reason: `the mesh is too coarse to be judged. Use at least ${stuck.map((key) => `${least(key)} ${divisions[key].words}`).join(' and ')}.` };
}

export const NOZZLE_DIVISIONS = Object.freeze({
  patchDivisions: Object.freeze({ step: 2, least: 4, words: 'patch divisions per side' }),
  rings: Object.freeze({ step: 1, least: 2, words: 'shell rings' }),
});
export const LOCAL_SHELL_DIVISIONS = Object.freeze({
  sectors: Object.freeze({ step: 4, least: 8, words: 'circumferential sectors' }),
  hostRings: Object.freeze({ step: 1, least: 2, words: 'host radial intervals' }),
  tubeRings: Object.freeze({ step: 1, least: 1, words: 'attachment axial intervals' }),
});
