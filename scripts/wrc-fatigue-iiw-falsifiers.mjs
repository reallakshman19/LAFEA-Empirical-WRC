/**
 * Falsifiers for scripts/wrc-fatigue-iiw-check.mjs (roadmap 3.2, docs/FATIGUE.md): each breaks one thing the fatigue
 * screen says. Run on the quick part (no FE solves) once each.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CORE = 'src/app/fatigue/iiw-fatigue.js';
const CARD = 'src/app/fatigue/fatigue-card.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-fatigue-iiw-check.mjs';
export const FALSIFIERS = [
  one('a hot spot that has not converged gets cycles', CORE, "r.verdict !== 'PASS'", 'false'),
  one('a singular hot spot gets cycles', CORE, "r.verdict !== 'PASS'", "r.verdict !== 'PASS' && r.verdict !== 'SINGULAR'"),
  one('a hot spot not judged gets cycles', CORE, "r.verdict !== 'PASS'", "r.verdict === 'NOT_CONVERGED' || r.verdict === 'SINGULAR'"),
  one('a row with no verdict lets the screen fit', CORE, "out.some((r) => r.status === 'NO_VERDICT') ? 'NO_VERDICT' : 'OK'", "'OK'"),
  one('a row with no verdict hides one that fails', CORE, "out.some((r) => r.status === 'FAILS') ? 'FAILS'", "out.every((r) => r.status === 'FAILS') ? 'FAILS'"),
  one('the page calls it a fit', CARD, "NO_VERDICT: 'No verdict'", "NO_VERDICT: 'Fits'"),
  one('the page colours it as a fit', CARD, "NO_VERDICT: ''", "NO_VERDICT: 'shoe__verdict--ok'"),
  one('the branch table gives an allowed moment anyway', CARD, "u.verdict !== 'PASS' ? 'No verdict' : ", ''),
  one('the slope after the knee', CORE, 'slopeAfterKnee: 22', 'slopeAfterKnee: 5'),
  one('the knee', CORE, 'kneeCycles: 1e7', 'kneeCycles: 5e6'),
  one('the thickness exponent', CORE, 'exponent: 0.3', 'exponent: 0.2'),
  one('the edition read left off the page', CARD, '${esc(IIW_CURVE_BASIS)} ', ''),
];

if (isMain(import.meta.url)) {
  process.env.FATIGUE_QUICK = '1';
  runFalsifiers(CHECK, FALSIFIERS);
}
