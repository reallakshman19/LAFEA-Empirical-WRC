/** Falsifiers for the lazy WRC 537 tab: each break must make wrc-lazy-check.mjs fail. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

export const CHECK = 'scripts/wrc-lazy-check.mjs';
const LAZY = 'src/app/wrc/wrc-lazy.js';
const one = (name, covers, find, replace) => ({ name, covers: [covers], mutations: [{ file: LAZY, find, replace }] });
export const FALSIFIERS = [
  one('the stress categories are not passed on', 'L1', '    getFeCategories: () => panel?.getFeCategories() ?? null,\n', ''),
  one('the FE results are never the screen\'s', 'L2', 'panel?.getVesselFeResults() ?? null', 'null'),
  one('a vessel opened early is dropped', 'L3', '{ vessel: held ?? storedVessel() }', '{ vessel: storedVessel() }'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
