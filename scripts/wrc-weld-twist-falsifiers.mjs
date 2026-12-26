/** Falsifiers for scripts/wrc-weld-twist-check.mjs (docs/FATIGUE.md section 11): each break must fail the check. */
import { isMain } from './lib/falsify.mjs';
import { runFalsifiersInParallel } from './lib/falsify-parallel.mjs';

const FE = 'src/app/trunnion/trunnion-fe.js';
const TRANSFORM = 'src/app/shoe/shoe-fe.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-weld-twist-check.mjs';
export const FALSIFIERS = [
  one('the solver does not get the turns', FE, 'groupTransform(mNodes, mGroups, fixed, place, mTwist)', 'groupTransform(mNodes, mGroups, fixed, place)'),
  one('they are given to the wrong nodes', FE, '[nodeAt.get(nodes[i].nodeId), axis]', '[nodeAt.get(nodes[i].nodeId) + 1, axis]'),
  one('the two at the intersection turn as well', FE, 'groups[q].slice(2)', 'groups[q].slice(1)'),
  one('only the toe on the pipe turns', FE, 'groups[q].slice(2)', 'groups[q].slice(2, 3)'),
  one('the turn is about the line round the joint', TRANSFORM, 'return flat.map((v) => v / Math.hypot(...flat));', 'const unit = flat.map((v) => v / Math.hypot(...flat)); return cross(node.director, unit);'),
  one('the direction is not laid in the surface', TRANSFORM, 'arm.map((v, k) => v - out * node.director[k])', 'arm.map((v, k) => v - 0.5 * out * node.director[k] + 1e-3 * node.director[k])'),
  one('a node\'s turn moves its other rotation only', TRANSFORM, 'if (c !== 0) rows[5 * i + j].push([size, c]);', 'if (j === 4) rows[5 * i + j].push([size, c]);'),
  one('one turn for the whole cross-section', TRANSFORM, '        blockOf.get(gi).dofs.push(size);\n        size += 1;\n', '        if (i === groups[gi].at(-1)) { blockOf.get(gi).dofs.push(size); size += 1; }\n'),
];
if (isMain(import.meta.url)) await runFalsifiersInParallel(CHECK, FALSIFIERS);
