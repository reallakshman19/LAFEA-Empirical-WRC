/**
 * Falsifiers for scripts/wrc-branch-peak-check.mjs (roadmap 1.3): each breaks where C is read, or the flag on the
 * weld-line peak, in memory (scripts/lib/falsify.mjs); the check, in its quick part (BRANCH_PEAK_QUICK), must fail.
 */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/trunnion/trunnion-fe.js';
const BRANCH = 'src/app/branch/branch-fe.js';
const PEAK = 'src/app/branch/branch-peak.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-branch-peak-check.mjs';
export const FALSIFIERS = [
  one('a growing weld-line peak is not flagged', PEAK, "'CORNER');", "'SMOOTH');"),
  one('the weld-line peak may be quoted', PEAK, "quotable: beside?.verdict === 'PASS' ? 'beside' : null", "quotable: beside?.verdict === 'PASS' ? 'beside' : 'weldLine'"),
  one('an unsettled reading may be quoted', PEAK, "beside?.verdict === 'PASS'", "beside && beside.verdict !== 'SINGULAR'"),
  one('a growing smooth reading is called singular', PEAK, "'SMOOTH') : null", "'CORNER') : null"),
  one('the two distances swapped', FE, 'const at = { pipe: g.tw / 2, tube: g.T / 2 };', 'const at = { pipe: g.T / 2, tube: g.tw / 2 };'),
  one('read a full wall away', FE, 'const at = { pipe: g.tw / 2, tube: g.T / 2 };', 'const at = { pipe: g.tw, tube: g.T };'),
  one('the mesh row before the point, not the point', FE, 'const v = (key) => a[key] + share * (b[key] - a[key]);', 'const v = (key) => a[key];'),
  one('only the outside surface', FE, "        for (const surface of ['TOP', 'BOTTOM']) {\n          const [a, b]", "        for (const surface of ['TOP']) {\n          const [a, b]"),
  one('a reading with a pad, for which the report has no point', FE, 'if (!g.open || g.pad || g.weld) return null;', 'if (!g.open || g.weld) return null;'),
  one('the smaller side', BRANCH, 'const branch = tube.stressIntensity >= pipe.stressIntensity;', 'const branch = tube.stressIntensity < pipe.stressIntensity;'),
  one('C back at the weld line', BRANCH, 'const where = beside ? read((j) => j.beside) : whereWeldLine;', 'const where = whereWeldLine;'),
  one('a pad\'s C said to be at EPRI\'s points', BRANCH, 'const readAt = beside ? C_READ_AT.EPRI :', 'const readAt = !beside ? C_READ_AT.EPRI :'),
  one('the page passes C at the weld line', 'src/app/convergence/branch-series.js', "? 'SMOOTH' : 'CORNER'", "? 'SMOOTH' : 'SMOOTH'"),
  one('the page never passes C at EPRI\'s points', 'src/app/convergence/branch-series.js', "? 'SMOOTH' : 'CORNER'", "? 'CORNER' : 'CORNER'"),
];

if (isMain(import.meta.url)) {
  process.env.BRANCH_PEAK_QUICK = '1';
  await runFalsifiersInParallel(CHECK, FALSIFIERS);
}
