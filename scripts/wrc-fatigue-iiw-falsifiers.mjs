/**
 * Falsifiers for scripts/wrc-fatigue-iiw-check.mjs (roadmap 3.2, docs/FATIGUE.md): each breaks one thing the fatigue
 * screen says. Run on the quick part (no FE solves) once each.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const CORE = 'src/app/fatigue/iiw-fatigue.js';
const CARD = 'src/app/fatigue/fatigue-card.js';
const RANGE = 'src/app/fatigue/hot-spot-range.js';
const RANGES = 'src/app/fatigue/fatigue-ranges.js';
const RINGS = 'src/app/lafea/ring-hot-spots.js';
const WRC = 'src/app/wrc/wrc-fatigue.js';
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
  one('the branch table gives an allowed moment anyway', CARD, "u.status === 'NO_VERDICT' ? 'No verdict' : ", ''),
  one('the slope after the knee', CORE, 'kneeCycles: 1e7, slopeAfterKnee: 22', 'kneeCycles: 1e7, slopeAfterKnee: 5'),
  one('the knee', CORE, 'kneeCycles: 1e7', 'kneeCycles: 5e6'),
  one('the thickness exponent', CORE, 'exponent: 0.3', 'exponent: 0.2'),
  one('mixed sizes keep slope 22', CORE, 'slopeAfterKnee: 5, damageLimit: 0.5', 'slopeAfterKnee: 22, damageLimit: 0.5'),
  one('mixed sizes keep a sum of 1', CORE, 'damageLimit: 0.5', 'damageLimit: 1'),
  one('one class for every hot spot', CORE, 'settings[`class:${id}`] || ', ''),
  one('only the stress straight across the toe counts', RANGE, 'angle <= TOE_ANGLE_LIMIT + 1e-9 && ', 'false && '),
  one('a principal stress along the toe counts', RANGE, 'angle <= TOE_ANGLE_LIMIT + 1e-9 && ', ''),
  one('the signs of the loads are kept where each cycles alone', RANGE, 'i > 0 && (mask >> (i - 1)) & 1 ? -1 : 1', '1'),
  one('the second load state is added, not taken away', RANGES, 'scaled(other[i], -1)', 'scaled(other[i], 1)'),
  one('the difference of two states takes the worst signs', RANGES, '(signed ? signedRange : worstSignRange)', '(worstSignRange)'),
  one('the toe turned a quarter round on the rings', RINGS, "label === 'A' || label === 'B'", "label === 'C' || label === 'D'"),
  one('a hot spot read past the rings', RINGS, 'samples.length < 2 || far > samples.at(-1).d', 'false'),
  one('another case\'s missing result is taken as none', WRC, 'if (chosen !== NO_LOAD) {', 'if (chosen !== NO_LOAD && runs.cases.some((c) => c.id === chosen && c.result)) {'),
  one('the states\' fields drawn again for every key', CARD, "statesHtml({ mode: 'STATES' }) : ''", "statesHtml(settings) : ''"),
  one('the edition read left off the page', CARD, '${esc(IIW_CURVE_BASIS)} ', ''),
];

if (isMain(import.meta.url)) {
  process.env.FATIGUE_QUICK = '1';
  runFalsifiers(CHECK, FALSIFIERS);
}
