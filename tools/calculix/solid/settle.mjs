/**
 * How the app's readings beside a weld settle over its three meshes, and what the 2 % swing (src/core/mesh-convergence/verdict.js,
 * SWING_LIMIT) lets pass: every joint that has a solid model (more.json's 30 with their rigid weld, lugs-weld.json's 13 lugs), under each
 * load by itself, at every place the fatigue screens read, beside the solid's stress there. No CalculiX is needed: the solids' numbers are read from the files.
 *   node tools/calculix/solid/settle.mjs   [--write: tools/calculix/solid/settle.json]   [--jobs <n>, default 3]
 * It judges nothing about the app. Each row: [joint, load, place, the three meshes' ranges, verdict, trend, app over solid or null].
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { roundToeRanges } from '../../../src/app/fatigue/fatigue-ranges.js';
import { meshesOf } from '../../../src/app/convergence/series.js';
import { judgeConvergence } from '../../../src/core/mesh-convergence/index.js';
import { solveTrunnionFe } from '../../../src/app/trunnion/trunnion-fe.js';
import { answer, option, runJobs } from './jobs.mjs';
import { weldInputs } from './more.mjs';

const at = (name) => new URL(name, import.meta.url);
const LOADS = ['FA', 'ML', 'MC', 'MT'];
const PLACES = { 'fatigue-WELD': 'round', 'fatigue-WELD_TUBE': 'tube', 'fatigue-PAD_EDGE': 'pad edge' };
const three = (v) => Number(v.toPrecision(6));

if (process.argv[2] === '--one') {
  const [name, level] = process.argv.slice(3);
  const run = solveTrunnionFe(weldInputs().find((m) => m.name === name).input, { level: Number(level), poissonRatio: 0.3 });
  answer({ unknowns: run.mesh.unknowns, ranges: Object.fromEntries(LOADS.map((l) => [l, Object.fromEntries(roundToeRanges(run, { [l]: 1 }).map((r) => [PLACES[r.id], r.range]))])) });
} else {
  const joints = JSON.parse(readFileSync(at('more.json'), 'utf8')); const lugs = JSON.parse(readFileSync(at('lugs-weld.json'), 'utf8'));
  const got = await runJobs(fileURLToPath(import.meta.url), weldInputs().flatMap(({ name }) => [2, 1, 0].map((level) => [name, level])), Number(option('--jobs', '3')));
  const readings = joints.rows.flatMap(({ name, solid }) => {
    const runs = [0, 1, 2].map((level) => got.find(([a]) => a[0] === name && a[1] === level)[1]);
    return LOADS.flatMap((l) => Object.keys(runs[0].ranges[l]).map((place) => ({ name, l, place, unknowns: runs.map((r) => r.unknowns), meshes: runs.map((r) => r.ranges[l][place]), solid: solid[place]?.[l] ?? null })));
  }).concat(lugs.rows.flatMap(({ name, solid, app }) => LOADS.flatMap((l) => ['pipe', 'lug'].map((place) => ({ name: `lug ${name}`, l, place, unknowns: app.unknowns, meshes: app[place][l].meshes, solid: solid[place][l] })))));
  const rows = readings.map(({ name, l, place, unknowns, meshes, solid }) => {
    const j = judgeConvergence({ values: meshes, meshSizes: meshesOf(unknowns).sizes, quantity: 'WELD_STRUCTURAL_STRESS' });
    return [name, l, place, meshes.map(three), j.verdict, j.trend, solid ? Number((meshes[1] / solid).toFixed(3)) : null];
  });
  const passes = rows.filter((r) => r[4] === 'PASS'); const swung = passes.filter((r) => r[5] === 'OSCILLATORY');
  for (const [name, l, place, m, , , over] of swung) console.log(`${name.padEnd(28)} ${l} ${place.padEnd(9)} ${m.map((v) => v.toFixed(3).padStart(9)).join('')}  swings ${(100 * (Math.max(...m) - Math.min(...m)) / m[2]).toFixed(2)} %  app/solid ${over ?? '–'}`);
  console.log(`${passes.length} of ${rows.length} readings pass; ${swung.length} of them only since the 2 % swing.`);
  if (process.argv.includes('--write')) writeFileSync(at('settle.json'), `{\n "schema": "solid-settle/1",\n "rows": [\n  ${rows.map((r) => JSON.stringify(r)).join(',\n  ')}\n ]\n}\n`);
}
