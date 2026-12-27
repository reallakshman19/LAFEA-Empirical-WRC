/** Falsifiers for scripts/wrc-possible-sizes-check.mjs (docs/TABS-2-TO-7-REVIEW.md): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const A = 'src/app';
const one = (name, file, find, replace) => ({ name, covers: ['WRC-POSSIBLE-SIZES'], mutations: [{ file: `${A}/${file}`, find, replace }] });

export const CHECK = 'scripts/wrc-possible-sizes-check.mjs';
export const FALSIFIERS = [
  one('a wall of exactly half the diameter passes', 'ui-kit/possible-size.js', 't < D / 2', 't <= D / 2'),
  one('the wall is held to the whole diameter', 'ui-kit/possible-size.js', 't < D / 2', 't < D'),
  one('the branch pipe\'s wall is not looked at', 'branch/branch-reinforcement.js', ", ['The branch pipe', b.D, b.T]", ''),
  one('i and k are still given for a pipe that cannot be', 'branch/branch-case.js', 'const okDims = possible && ', 'const okDims = '),
  one('a branch corroded away still adds area', 'branch/branch-reinforcement.js', 'if (!(Tb - cb > 0))', 'if (!(Tb > 0))'),
  one('a run corroded away still adds area', 'branch/branch-reinforcement.js', 'if (!(Th - ch > 0))', 'if (!(Th > 0))'),
  one('a pad inside the branch counts', 'branch/branch-reinforcement.js', 'pad.D <= b.D / sinB) reasons', 'pad.D <= 0) reasons'),
  one('the pad is held to the branch\'s diameter, not its length on the run', 'branch/branch-reinforcement.js', 'pad.D <= b.D / sinB) reasons', 'pad.D <= b.D) reasons'),
  one('a pad of no thickness is dropped without a word', 'branch/branch-reinforcement.js', "const pad = input.pad ? {", "const pad = input.pad && num(input.pad.T) > 0 ? {"),
  one('the shoe tab does not look at the wall', 'shoe/shoe-case.js', "  out.push(...wallProblems(['The pipe', c.pipe.outsideDiameter, c.pipe.wall]));\n", ''),
  one('Kellogg on its own does not either', 'shoe/shoe-kellogg.js', "  reasons.push(...wallProblems(['The pipe', pipe.outsideDiameter, pipe.wall]));\n", ''),
  one('a shoe on a small pad runs', 'shoe/shoe-case.js', 'if (!out.length && c.pad.on) out.push', 'if (!out.length && !c.pad.on) out.push'),
  one('only the pad\'s length counts', 'shoe/shoe-model.js', ' && Number(pad.width) >= around - 1e-9', ''),
  one('a pad that just covers the welds is refused', 'shoe/shoe-model.js', 'Number(pad.length) >= along - 1e-9', 'Number(pad.length) > along'),
  one('the bare pipe\'s radius is taken for its diameter', 'barepipe/barepipe-hand.js', "wallProblems(['The pipe', 2 * R, Tnom])", "wallProblems(['The pipe', 4 * R, Tnom])"),
  one('a pad shorter than the bearing counts', 'barepipe/barepipe-hand.js', 'num(size.length) >= L && ', ''),
  one('a skirt inside the vessel gets a stress', 'skirt/skirt-case.js', "  else if (skirtInsideVessel(v)) shellReasons.push(skirtInsideVessel(v));\n", ''),
  one('a flush skirt thicker than its shell is refused', 'skirt/skirt-case.js', '!(Rsi + thicknessMm <= Ri)', '!(Rsi <= Ri)'),
  one('the FE takes a wall as thick as the radius', 'skirt/skirt-fe.js', 'if (s[key] >= s.insideRadius) throw', 'if (s[key] > 2 * s.insideRadius) throw'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
