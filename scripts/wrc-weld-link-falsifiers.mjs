/**
 * Falsifiers for scripts/wrc-weld-link-check.mjs (roadmap 1.3): each breaks the weld-aware joint in memory
 * (scripts/lib/falsify.mjs); the check, in its quick part (WELD_LINK_QUICK), must fail.
 */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/trunnion/trunnion-fe.js';
const one = (name, find, replace) => ({ name, mutations: [{ file: FE, find, replace }] });

export const CHECK = 'scripts/wrc-weld-link-check.mjs';
export const FALSIFIERS = [
  one('a leg alone already ties the shells', 'if (weld?.link === WELD_LINK.RIGID) {', 'if (weld) {'),
  one('the rigid weld is not built', 'if (weld?.link === WELD_LINK.RIGID) {', 'if (false) {'),
  one('the leg from the mid-surface, not the trunnion\'s outside', 'along: ro - rt + leg', 'along: leg'),
  one('the leg up from the mid-surface, not the pipe\'s outside', 'up: Tpad / 2 + leg', 'up: leg'),
  one('the pad left out under the leg', 'up: Tpad / 2 + leg', 'up: T / 2 + leg'),
  one('the ring at the toe not tied', 'for (let k = 1; k <= weldRing; k += 1)', 'for (let k = 1; k < weldRing; k += 1)'),
  one('the level at the toe not tied', 'for (let j = 1; j <= weldLevel; j += 1)', 'for (let j = 1; j < weldLevel; j += 1)'),
  one('one ring too many tied', 'for (let k = 1; k <= weldRing; k += 1)', 'for (let k = 1; k <= weldRing + 1; k += 1)'),
  one('the toe not at one height round the trunnion', 'if (!weld) return length * u;', 'if (length) return length * u;'),
  one('C read inside the rigid weld', "['pipe', `RQ:${g.weldRing}:`]", "['pipe', 'RQ:0:']"),
  one('a rigid weld without a leg accepted', "if (input.weldLink === WELD_LINK.RIGID && !g.weld)", 'if (input.weldLink === null)'),
  one('a reading at EPRI\'s points inside the weld', 'if (!g.open || g.pad || g.weld) return null;', 'if (!g.open || g.pad) return null;'),
];

if (isMain(import.meta.url)) {
  process.env.WELD_LINK_QUICK = '1';
  await runFalsifiersInParallel(CHECK, FALSIFIERS);
}
