/** Falsifiers for scripts/wrc-whole-shell-check.mjs (roadmap 3.4b), on its quick part. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const M = 'src/app/vessel-mesh/whole-shell.js';
const LOADS = 'src/app/wrc/shell-loads.js';
const one = (name, find, replace, file = M) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-whole-shell-check.mjs';
export const FALSIFIERS = [
  one('P pulls', "FA: -v('P')", "FA: v('P')", LOADS),
  one('the sideways shear turned about', "FC: v('Vc')", "FC: -v('Vc')", LOADS),
  one('the shear along taken as the cross-check has it', "FL: -v('Vl')", "FL: v('Vl')", LOADS),
  one('Ml tips it towards the near end', "ML: v('Ml')", "ML: -v('Ml')", LOADS),
  one('the torsion turned about', "MT: v('Mt')", "MT: -v('Mt')", LOADS),
  one('the angle grows the model\'s way', 'angle: -Number(a.attachmentAngle)', 'angle: Number(a.attachmentAngle)'),
  one('A and B not changed over', "A: 'B', B: 'A'", "A: 'A', B: 'B'"),
  one('one plug for every shape', 'walls: feOptionsFor(first).plugFactor', 'walls: 10'),
  one('every attachment\'s first load case under every name', 'at.loads[id] = shellLoads(references[i].loadsBase)', 'at.loads[id] = shellLoads(references[0].loadsBase)'),
  one('two load cases of one name: the last is taken', 'if (at.loads[id]) {', 'if (false) {'),
  one('the change against the whole', 'whole.value / alone.value - 1', '1 - alone.value / whole.value'),
  one('alone, but from the whole shell\'s run', 'largest(single, { [id]: c.loads[id] }, id)', 'largest(wholes[WHOLE_SHELL_SHOWN] ?? single, { [id]: c.loads[id] }, id)'),
  one('an attachment without the case is shown as loaded', 'loaded: Boolean(c.loads[id])', 'loaded: true'),
  one('the loads are not in the key', 'model.cases.map(({ name, loads }) => [name, loads])', 'model.cases.map(({ name }) => [name])'),
];

if (isMain(import.meta.url)) {
  process.env.WHOLE_SHELL_QUICK = '1';
  await runFalsifiersInParallel(CHECK, FALSIFIERS);
}
