/** Falsifiers for scripts/wrc-fatigue-not-read-check.mjs (docs/FATIGUE.md section 8): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const TEXT = 'src/app/fatigue/not-read.js';
const CORE = 'src/app/fatigue/iiw-fatigue.js';
const CARD = 'src/app/fatigue/fatigue-card.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-fatigue-not-read-check.mjs';
export const FALSIFIERS = [
  one('the branch\'s side said to be lower than it is', TEXT, "'6.4'", "'2.4'"),
  one('the branch\'s torsion said never to read low', TEXT, 'torsion: Object.freeze([-11, 20])', 'torsion: Object.freeze([0, 20])'),
  one('the nozzle with its weld said to read higher than it does', TEXT, 'bending: Object.freeze([2, 59])', 'bending: Object.freeze([12, 59])'),
  one('its torsion said never to read low', TEXT, 'openLow: Object.freeze([6, 20])', 'openLow: Object.freeze([0, 20])'),
  one('the trunnion\'s torsion said never to read low', TEXT, 'torsion: Object.freeze([-6, 17])', 'torsion: Object.freeze([0, 17])'),
  one('a branch as thick as the run said to read closer than it does', TEXT, 'bending: Object.freeze([6, 36])', 'bending: Object.freeze([6, 16])'),
  one('a thick trunnion\'s torsion said to read higher than it does', TEXT, 'torsion: Object.freeze([1, 20])', 'torsion: Object.freeze([10, 20])'),
  one('the lug\'s corner left out', TEXT, 'torsionLow: Object.freeze([59, 77])', 'torsionLow: Object.freeze([33, 54])'),
  one('a hot spot that would fit gets its cycles', CORE, "if (withhold && status !== 'FAILS')", 'if (false)'),
  one('a hot spot that fails is hidden too', CORE, "if (withhold && status !== 'FAILS')", 'if (withhold)'),
  one('the screen as a whole still fits', CORE, "withhold ? 'NOT_ALL_READ' : ", ''),
  one('the page calls it a fit', CARD, "NOT_ALL_READ: 'No verdict'", "NOT_ALL_READ: 'Fits'"),
  one('the page colours it as a fit', CARD, "NOT_ALL_READ: ''", "NOT_ALL_READ: 'shoe__verdict--ok'"),
  one('the allowed moment is given anyway', CARD, "withhold || u.held || u.status", "u.held || u.status"),
  one('the warning is not drawn', CARD, "put('fatigue-not-read', notReadHtml(name, missed));", "put('fatigue-not-read', '');"),
  one('the warning withholds nothing', CARD, 'withhold: Boolean(missed?.withhold)', 'withhold: false'),
  one('the warning is below the results', CARD, '    <div data-slot="fatigue-not-read"></div>\n    <div data-slot="fatigue-inputs"></div>\n    <div data-slot="fatigue-states"></div>\n    <div data-slot="fatigue-body"></div>', '    <div data-slot="fatigue-inputs"></div>\n    <div data-slot="fatigue-states"></div>\n    <div data-slot="fatigue-body"></div>\n    <div data-slot="fatigue-not-read"></div>'),
  one('the trunnion tab has no note', 'src/app/trunnion/trunnion-panel.js', '    notRead: () => trunnionNotRead(state),\n', ''),
  one('a solid trunnion is taken for a hollow one', TEXT, "? NOT_READ.solidTrunnion : NOT_READ.trunnion", '? NOT_READ.trunnion : NOT_READ.trunnion'),
  one('the trunnion\'s screen reads the weld-line joint', 'src/app/trunnion/trunnion-panel.js', "joint.runOf('rigid')", "joint.runOf('line')"),
  one('a blank load is taken as none', 'src/app/trunnion/trunnion-fatigue.js', 'if (blank.length)', 'if (false)'),
  one('state B is left out', 'src/app/trunnion/trunnion-fatigue.js', 'factors[k] - other[k]', 'factors[k]'),
  one('a trunnion\'s torsion can fit again', 'src/app/trunnion/trunnion-fatigue.js', 'factors.MT === 0', 'true'),
  one('its torsion that does not change is held too', 'src/app/trunnion/trunnion-fatigue.js', '...held(change)', '...held(factors)'),
  one('a lug gets the nozzle\'s warning', 'src/app/wrc/wrc-fatigue.js', "'halfWidth' in runs.run.result.geometry ? NOT_READ.lug : NOT_READ.nozzle", 'NOT_READ.nozzle'),
  one('the joint sentence sends them to the rigid weld again', 'src/app/branch/branch-joint-view.js', "Neither hot spot is the highest stress at the weld: both are on the run's side only.", 'Use the rigid-weld hot spot.'),
  one('a branch\'s torsion alone gets its allowed moment again', 'src/app/branch/branch-fatigue.js', "u.id === 'unit-MT'", "u.id === 'never'"),
  one('two states with torsion between them can fit again', 'src/app/branch/branch-fatigue.js', 'change.MT === 0', 'true'),
  one('only torsion on its own is held between two states', 'src/app/branch/branch-fatigue.js', 'change.MT === 0', '(change.MT === 0 || change.ML !== 0 || change.MC !== 0)'),
  one('a small torsion is let through', 'src/app/branch/branch-fatigue.js', 'change.MT === 0', 'Math.abs(change.MT) < 0.01'),
  one('a torsion that does not change is held too', 'src/app/branch/branch-fatigue.js', 'change.MT === 0', 'a.loads.MT === 0 && b.loads.MT === 0'),
  one('bending is held as well', 'src/app/branch/branch-fatigue.js', "u.id === 'unit-MT'", 'true'),
  one('the page overlooks a held range between two states', CARD, 'withhold: withhold || Boolean(group.held)', 'withhold'),
  one('the page overlooks a held moment', CARD, "withhold || u.held || u.status === 'NO_VERDICT'", "withhold || u.status === 'NO_VERDICT'"),
  one('the number of branches where torsion is low is wrong', TEXT, 'torsionLowOn: 5', 'torsionLowOn: 2'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
