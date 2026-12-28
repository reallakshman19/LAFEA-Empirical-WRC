/** Falsifiers for scripts/wrc-branch-moment-check.mjs (docs/BRANCH.md, section 7): each break must fail the check. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const one = (name, file, find, replace) => ({ name, covers: ['WRC-BRANCH-MOMENTS'], mutations: [{ file: `src/app/${file}`, find, replace }] });
const J = 'branch/branch-b31j.js';
const M = 'branch/branch-moments.js';
const V = 'branch/branch-moment-view.js';
const I = 'branch/branch-moment-inputs.js';

export const CHECK = 'scripts/wrc-branch-moment-check.mjs';
export const FALSIFIERS = [
  // The factors.
  one('2017 out-of-plane keeps its own t/T', J, "edition === '2023' ? 0.6 : 0.85", 'edition === \'2023\' ? 0.6 : 0.6'),
  one('the run\'s d/D has the other edition\'s power', J, "x ** (edition === '2023' ? 1 : 0.5)", "x ** (edition === '2023' ? 0.5 : 1)"),
  one('the pad\'s run factor has one edition only', J, 'x ** 0.54 * y ** 0.34', 'x * y ** -0.34'),
  one('the pad is counted past 1.5 T', J, 'Math.min(pad.T, 1.5 * T)', 'pad.T'),
  one('the pad\'s factors may pass the plain tee\'s', J, 'each(paddedTee(g, edition), i, Math.min)', 'paddedTee(g, edition)'),
  one('no floor from the welding tee', J, 'Math.max(1, v, low)', 'Math.max(1, v)'),
  one('out-of-plane below in-plane', J, 'out.branch.outOfPlane = Math.max(out.branch.outOfPlane, out.branch.inPlane);', ''),
  one('no multiplier for a thin run', J, '(0.75 * y - 0.89 * y ** 2 + 0.18) * DT ** 0.34', '0'),
  one('no multiplier for a thin padded run', J, '(1.07 * y - 1.08 * y ** 2 + 0.026) * DT ** 0.34', '0'),
  one('torsion off square as at 90 degrees', J, 'if (angle < 85) i.branch.torsion = i.branch.outOfPlane;', ''),
  one('any angle is taken', J, 'else if (angle < 85 && !(', 'else if (angle < 0 && !('),
  one('a thinner run than B31J covers is taken', J, 'if (R / runWall > 50)', 'if (R / runWall > 500)'),
  // The stresses.
  one('moments are added, not combined', M, 'Math.hypot(i.inPlane * Mi, i.outOfPlane * Mo)', '(Math.abs(i.inPlane * Mi) + Math.abs(i.outOfPlane * Mo))'),
  one('torsion counts once', M, 'Math.hypot(Sa + Sb, 2 * St)', 'Math.hypot(Sa + Sb, St)'),
  one('the force is left out', M, 'Math.hypot(Sa + Sb, 2 * St)', 'Math.hypot(Sb, 2 * St)'),
  one('a push takes the pressure\'s force away', M, 'Math.max(Math.abs(F), Math.abs(Fp), Math.abs(F + Fp))', 'Math.abs(F + Fp)'),
  one('no pressure in the sustained stress', M, "kind === 'sustained' ? (num(P)", "kind === 'none' ? (num(P)"),
  one('pressure in the displacement range', M, "Fp: kind === 'sustained'", "Fp: kind !== 'occasional'"),
  one('sustained loads take the whole i', M, 'Math.max(1, of * i)', 'Math.max(1, i)'),
  one('a sustained index below 1', M, 'Math.max(1, of * i)', '(of * i)'),
  one('no divisor for a thin wall', M, 'DoT > 50 ? 1.3 - 0.006 * DoT : 1', '1'),
  one('corrosion is taken off the range too', M, '(range ? 0 : num(p.c))', 'num(p.c)'),
  one('no corrosion off the sustained section', M, '(range ? 0 : num(p.c))', '0'),
  one('the range\'s force has no i', M, "own('axialRange', Math.max(i.inPlane, i.outOfPlane))", "own('axialRange', 1)"),
  one('Table D300 on the branch\'s own modulus', M, 'const Zb = reducing ?', 'const Zb = false ?'),
  one('the effective wall is the run\'s always', M, 'Math.min(runT, ii * branchT)', 'runT'),
  one('the occasional loads stand alone', M, 'const S = alone.S + SL;', 'const S = alone.S;'),
  // The allowables.
  one('the higher allowable of the two', M, 'const Sh = Math.min(', 'const Sh = Math.max('),
  one('W is left out', M, 'num(p.S) * Math.min(1, num(p.W))', 'num(p.S)'),
  one('another occasional factor', M, 'OCCASIONAL_FACTOR = 1.33', 'OCCASIONAL_FACTOR = 1.2'),
  one('Sc and Sh change places', M, 'f * (1.25 * Sc + 0.25 * Sh)', 'f * (0.25 * Sc + 1.25 * Sh)'),
  one('f of the older editions', M, '20 * num(N) ** (-1 / 3)', '6 * num(N) ** -0.2'),
  one('f above 1', M, 'Math.min(1, Math.max(0.15,', 'Math.min(1.2, Math.max(0.15,'),
  one('no floor under f', M, 'Math.max(0.15, 20', 'Math.max(0, 20'),
  // The verdict.
  one('one edition is enough to pass', M, "passes === judges.length ? 'PASS'", "passes ? 'PASS'"),
  one('the lower edition is shown', M, 'judges.reduce((a, b) => (b.S > a.S ? b : a))', 'judges.reduce((a, b) => (b.S < a.S ? b : a))'),
  one('EPRI sets the verdict', M, "name: 'EPRI TR-110996', governs: false", "name: 'EPRI TR-110996', governs: true"),
  one('the other sources are not compared', M, 'by[s.id].pass !== worst.pass', 'false'),
  one('EPRI is used with a pad', M, "pad ? 'for a branch without a pad only' : ", ''),
  one('the run is not said to be left out', V, 'm.unchecked.length ?', 'false ?'),
  one('not settled reads as a pass', V, "state: m.status === 'PASS' ? 'pass' : 'fail'", "state: m.status === 'FAIL' ? 'fail' : 'pass'"),
  // The inputs.
  one('blanks count as zero', M, 'if (missing.length) return', 'if (false) return'),
  one('a typed 0 is a blank', M, 'const blank = (v) => !Number.isFinite(num(v));', 'const blank = (v) => !num(v);'),
  one('occasional loads without the sustained ones', M, "has(leg, 'occasional') && !has(leg, 'sustained')", 'false'),
  one('the cold allowable is the higher', I, 'b.value < a.value ? b : a', 'b.value > a.value ? b : a'),
  one('a typed cold allowable is overwritten', I, 'isBlank(Sc) ? now : old && old.value === Number(Sc) && now?.value !== Sc', 'now?.value !== Sc'),
  one('a cleared cold allowable fills again', I, "path === 'moments.Sc' || ", ''),
  one('the cold allowable is not asked for', I, 'wantsCold(c) && isBlank(c.moments.Sc) && isBlank(c.moments.code.SA)', 'false'),
  one('a saved case loses its moments', 'branch/branch-case.js', 'normalizeMoments(r.moments)', 'normalizeMoments(null)'),
  // The record.
  one('the record has no moment section', 'branch/branch-record.js', 'extra: [momentRecordHtml(m), ', 'extra: ['),
  one('the record has no moment steps', 'branch/branch-record.js', '...momentSteps(m), ', ''),
  one('the record shows blank moments', 'branch/branch-record.js', "...(m ? [{ title: 'Moments", "...(!m ? [{ title: 'Moments"),
  one('the record leaves the limits out', 'branch/branch-record.js', '...(m ? momentLimits(m) : [])', '...[]'),
];
if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
