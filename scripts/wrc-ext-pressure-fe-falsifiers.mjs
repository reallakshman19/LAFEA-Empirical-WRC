/**
 * Falsifiers for scripts/wrc-ext-pressure-fe-check.mjs: each breaks the buckling FE or the theory beside it in memory
 * (scripts/lib/falsify.mjs); the check, in its quick part (EXT_PRESSURE_QUICK), must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const FE = 'src/app/extpressure/extpressure-fe.js';
const THEORY = 'src/app/extpressure/extpressure-theory.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-ext-pressure-fe-check.mjs';
export const FALSIFIERS = [
  one('no load stiffness: the pressure keeps its direction', FE, '(useLoad ? Kl[3 * i + a][3 * j + b] : 0)', '0'),
  one('the load stiffness with the wrong sign', FE, 'Kl[3 * i + r][3 * j + k] = (p / 6) * cols[j][r][k];', 'Kl[3 * i + r][3 * j + k] = -(p / 6) * cols[j][r][k];'),
  one('the geometric stiffness on one displacement component only', FE, 'for (let c = 0; c < 3; c += 1) Kg[3 * i + c][3 * j + c] = s;', 'Kg[3 * i][3 * j] = s;'),
  one('the membrane force from one surface only', FE, "for (const surface of ['TOP', 'BOTTOM'])", "for (const surface of ['TOP'])"),
  one('the membrane force without the thickness', FE, 'const share = t / (2 * r.integrationPoints.length);', 'const share = 1 / (2 * r.integrationPoints.length);'),
  one('the lobe\'s image line turned by half the angle', FE, 'const alpha = fe.span;', 'const alpha = fe.span / 2;'),
  {
    name: 'the end thrust pulling instead of pushing',
    mutations: [
      { file: FE, find: 'if (n.j === 0) fullLoad[5 * nodeAt.get(n.nodeId)] += share;', replace: 'if (n.j === 0) fullLoad[5 * nodeAt.get(n.nodeId)] -= share;' },
      { file: FE, find: 'if (n.j === nx - 1) fullLoad[5 * nodeAt.get(n.nodeId)] -= share;', replace: 'if (n.j === nx - 1) fullLoad[5 * nodeAt.get(n.nodeId)] += share;' },
    ],
  },
  one('the pressure on the wall halved', FE, 'fullLoad[5 * nodeAt.get(id) + d] -= area[d] / 6;', 'fullLoad[5 * nodeAt.get(id) + d] -= area[d] / 12;'),
  one('the lobe search does not walk', FE, 'while (n + step >= 2 && at(n + step).pressure < at(n).pressure) n += step;', 'if (n + step >= 2) at(n + step);'),
  one('the lobes read without the model\'s count', FE, '(_, k) => (k + 1) * fe.lobes)', '(_, k) => k + 1)'),
  one('the far end ring not held round', FE, 'const end = n.j === 0 || n.j === nx - 1;', 'const end = n.j === 0;'),
  one('the mode shape read in the order the mesh was built', FE, 'new Map(mNodes.map((node, k) => [node.nodeId, dot(', 'new Map(nodes.map((node, k) => [node.nodeId, dot('),
  one('the end thrust doubled on the lobe\'s seam line', FE, '(n.edge ? 0.5 : 1)', '1'),
  one('Bresse with 4 for 3', THEORY, 'return (3 * flexuralRigidity(E, t, nu)) / Rm ** 3;', 'return (4 * flexuralRigidity(E, t, nu)) / Rm ** 3;'),
  one('Donnell without the end thrust', THEORY, "const den = n * n + (endLoad ? (lam * lam) / 2 : 0);", 'const den = n * n;'),
  one('Donnell\'s membrane term left out', THEORY, ' + (E * t * lam ** 4) / (Rm * den * s * s);', ';'),
];

if (isMain(import.meta.url)) {
  process.env.EXT_PRESSURE_QUICK = '1';
  runFalsifiers(CHECK, FALSIFIERS, { timeout: 300000 });
}
