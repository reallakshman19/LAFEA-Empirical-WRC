/** Falsifiers for scripts/wrc-weld-run-check.mjs (docs/FATIGUE.md section 10): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const RUN = 'src/app/wrc/wrc-weld-run.js';
const SCREEN = 'src/app/wrc/wrc-fatigue.js';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-WELD-RUN'], mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-weld-run-check.mjs';
export const FALSIFIERS = [
  one('a trunnion opens the shell too', RUN, 'open: !isTrunnion(c)', 'open: true'),
  one('the place along the shell is lost', RUN, 'station: known ? g.x : 4 * g.Rm, tubeStep', 'station: g.L / 2, tubeStep'),
  one('the pad\'s width is taken from its whole diameter', RUN, '(Number(c.padOutsideDiameter) - d) / 2', 'Number(c.padOutsideDiameter) - d'),
  one('a blank leg is let through', RUN, "['weldLeg', 'Fillet weld leg at the shell'], ", ''),
  one('a solid bar is solved as a tube', RUN, " && !(isTrunnion(c) && c.trunnionConstruction !== 'HOLLOW')", ''),
  one('an attachment too near the end is solved anyway', 'src/app/trunnion/trunnion-fe.js', 'if (placed && !(', 'if (false && !('),
  one('a sideways force keeps the bending of its arm', RUN, '(s.MC + arm * s.FC)', 's.MC'),
  one('the arm\'s moment is added, not taken off', RUN, '(s.ML - arm * s.FL)', '(s.ML + arm * s.FL)'),
  one('P pulls where it should press', 'src/app/wrc/shell-loads.js', "FA: -v('P')", "FA: v('P')"),
  one('Ml bends the other way', 'src/app/wrc/shell-loads.js', "ML: v('Ml')", "ML: -v('Ml')"),
  one('a run is kept whatever its sizes', RUN, 'if (now?.key === key) return', 'if (now) return'),
  one('a run is shown before its last mesh', RUN, "if (mine.results.length === FE_LEVELS.length) end('done')", "if (mine.results.length) end('done')"),
  one('a stopped run goes on', RUN, "now.worker?.terminate(); now = { ...now, state,", "now = { ...now, state: state === 'stopped' ? 'done' : state,"),
  one('the cross-check is read although the run is there', SCREEN, 'if (readsWeld(runs)) return weldData(runs, settings);', ''),
  one('the cross-check gives a pass', SCREEN, ': NOT_READ.nozzle;', ': NOT_READ.nozzleWeld;'),
  one('a nozzle\'s torsion gets a pass', SCREEN, 'change.MT === 0', '(results[0].geometry.open || change.MT === 0)'),
  one('a trunnion\'s torsion gets a pass', SCREEN, 'change.MT === 0', '(!results[0].geometry.open || change.MT === 0)'),
  one('the loads\' signs are lost', SCREEN, 'roundToeRanges(r, change, { signed: true,', 'roundToeRanges(r, change, { signed: false,'),
  one('state B is left out', SCREEN, 'change[k] - other[k]', 'change[k]'),
  one('a blank load of state B is taken as none', SCREEN, 'if (missing(found.loads))', 'if (false)'),
];
if (isMain(import.meta.url)) { process.env.WELD_RUN_QUICK = '1'; runFalsifiers(CHECK, FALSIFIERS); }
