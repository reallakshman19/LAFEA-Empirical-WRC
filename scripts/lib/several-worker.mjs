/** One model at a time for wrc-several-attachments-check.mjs: what the check reads, and no more. */
import { solveVesselFe } from '../../src/app/vessel-mesh/vessel-fe.js';
import { APART, NOZZLE, PIPE } from '../../tools/calculix/cases/pair.mjs';
import { serveJobs } from './parallel.mjs';

const nozzle = (id, x, length = PIPE.length) => ({ id, kind: 'TUBE', station: length / 2 + x, angle: 0, ...NOZZLE });
const pair = (apart, shell = PIPE) => ({ shell, attachments: [nozzle('N1', -apart / 2, shell.length), nozzle('N2', apart / 2, shell.length)] });
const SMALL = { outsideDiameter: 205, wall: 5, length: 260 };
const small = (id, station) => ({ id, kind: 'TUBE', station, angle: 0, outsideDiameter: 40, wall: 4, arm: 50 });
const FAR = 320; const BOUND = 190; // 2.5·√(Rm·T) is 70 mm; the two weld toes, 1.5 walls on, reach 108 mm between them
const MODELS = {
  far: pair(FAR), single: { ...pair(FAR), attachments: [pair(FAR).attachments[0]] },
  bound: pair(BOUND), 'bound single': { ...pair(BOUND), attachments: [pair(BOUND).attachments[0]] },
  close: pair(APART), small: { shell: SMALL, attachments: [small('N1', 95), small('N2', 165)] },
};
serveJobs(([name]) => {
  const r = solveVesselFe(MODELS[name], { level: 0 });
  return { mesh: r.mesh, attachments: r.attachments.map(({ id, axes }) => ({ id, axes })), cases: r.cases };
});
