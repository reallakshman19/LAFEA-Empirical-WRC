/**
 * A rectangular lug on a pad, with its fillet weld all round: CalculiX solids (lug-weld.mjs, the pad one piece with the pipe) against the app's plate with its weld on
 * shell and pad together (src/app/wrc/lug-weld.js), which the WRC 537 tab's fatigue screen reads. See README.md and docs/FATIGUE.md section 12.
 *   node tools/calculix/solid/lugs-pad.mjs     every size, both codes; exit 1 on any failure
 *   --write   also write tools/calculix/solid/lugs-pad.json   --app   only the app's side again, the solids as the file has them
 *   --out <folder> (default reports/calculix-solid/lugs-pad, not committed)   --jobs <n> (default 2)
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH.
 *
 * For each load: the largest hot-spot range across the toe (hot-spot-range.js toeRange), MPa per 1 kN (FA) or 1 kN·m, on the pad, on the lug, and on the pipe past the
 * pad's edge. The app's is the screen's own reading (roundToeRanges) on its three meshes, coarsest first, with the convergence verdict of each.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FE_LEVELS } from '../../../src/app/convergence/convergence-view.js';
import { judgedRanges, roundToeRanges } from '../../../src/app/fatigue/fatigue-ranges.js';
import { toeRange } from '../../../src/app/fatigue/hot-spot-range.js';
import { solveLugWeld } from '../../../src/app/wrc/lug-weld.js';
import { weldRunModel } from '../../../src/app/wrc/wrc-weld-run.js';
import { ccxVersion } from '../lib/ccx.mjs';
import { answer, option, runJobs } from './jobs.mjs';
import { solidWeldedLug } from './lug-weld.mjs';

const PAGE = join(dirname(fileURLToPath(import.meta.url)), 'lugs-pad.json');
const MESH = 0.03; const NU = 0.3; const RM = 120; const LENGTH = 8 * RM; const LOADS = ['FA', 'ML', 'MC', 'MT']; const PLACES = { WELD: 'pad', WELD_TUBE: 'lug', PAD_EDGE: 'edge' };
const FINE = [{}, { fine: 0.17, wall: 3, side: 0.55, turn: 6, coarse: 0.8 }];
/** The solid lug's height, and the radius of its own corners ÷ the pipe's wall. */
const HEIGHT = 130; const CORNER = 0.2;
/** Mean radius ÷ the pipe's own wall, the lug's half width round the pipe and half length along it ÷ mean radius, the weld's leg ÷ wall, the pad's thickness ÷ wall and how far
 * it reaches past the weld ÷ the two thicknesses together. */
const MODELS = Object.fromEntries([
  [10, 0.1, 0.25, 0.5, 0.5, 1.6], [10, 0.1, 0.25, 0.5, 1, 1.6], [20, 0.1, 0.25, 0.5, 0.5, 1.6], [20, 0.1, 0.25, 0.5, 1, 1.6], [20, 0.1, 0.25, 0.5, 1, 3], [20, 0.25, 0.1, 0.5, 1, 1.6], [20, 0.2, 0.2, 0.5, 1, 1.6],
  [20, 0.05, 0.25, 0.5, 1, 1.6],
].map(([radius, round, along, leg, pad, reach]) => [`${radius} ${round} ${along} leg ${leg} pad ${pad} by ${reach}`, { radius, round, along, leg, pad, reach }]));
/** Solved again on a finer mesh. */
const AGAIN = ['10 0.1 0.25 leg 0.5 pad 0.5 by 1.6', '20 0.2 0.2 leg 0.5 pad 1 by 1.6'];
const each = (f) => Object.fromEntries(LOADS.map((load) => [load, f(load)]));

const SIDES = {
  solid({ radius, round, along, leg, pad, reach }, root, mesh) {
    const T = RM / radius;
    const r = solidWeldedLug(root, `lug-pad-${radius}-${round}-${along}-${pad}-${reach}-${mesh}`, { Rm: RM, T, halfRound: round * RM, halfAlong: along * RM, leg: leg * T, corner: CORNER * T, height: HEIGHT, L: LENGTH, pad: { width: reach * (1 + pad) * T, thickness: pad * T } }, { nu: NU, mesh: FINE[mesh] });
    const top = (list) => Math.max(...list.map((p) => toeRange(p).range));
    return { elements: r.elements, pad: each((l) => top(r.run[l])), lug: each((l) => top(r.lug[l])), edge: each((l) => top(r.edge[l])) };
  },
  /** From a case as the tab has it: the footprint typed has the weld in it. */
  app({ radius, round, along, leg, pad, reach }) {
    const T = RM / radius; const size = (half) => 2 * (half * RM + leg * T);
    const { input, needs } = weldRunModel({ attachmentType: 'RECTANGULAR', shellType: 'CYLINDER', shellOutsideDiameter: 2 * RM + T, shellThickness: T, corrosionAllowance: 0, attachmentWidth: size(round), attachmentLength: size(along), padWidth: size(round) + 2 * reach * (1 + pad) * T, padLength: size(along) + 2 * reach * (1 + pad) * T, padThickness: pad * T, weldLeg: leg * T, cylinderLength: LENGTH, attachmentStation: LENGTH / 2 });
    if (!input) throw new Error(needs.join(' '));
    const results = FE_LEVELS.map((level) => solveLugWeld(input, { level }));
    const rows = each((l) => judgedRanges(results, (r) => roundToeRanges(r, { [l]: 1 }), 1));
    return { unknowns: results.map((r) => r.mesh.unknowns), ...Object.fromEntries(Object.entries(PLACES).map(([place, name]) => [name, each((l) => { const { judged, verdict } = rows[l].find((r) => r.id === `fatigue-${place}`); return { meshes: results.map((r) => roundToeRanges(r, { [l]: 1 }).find((x) => x.id === `fatigue-${place}`).range), verdict: verdict ?? judged.verdict }; })])) };
  },
};

async function main() {
  const again = process.argv.includes('--app'); const kept = again ? JSON.parse(readFileSync(PAGE, 'utf8')) : null;
  const version = again ? kept.calculix : ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const root = resolve(option('--out', 'reports/calculix-solid/lugs-pad')); mkdirSync(root, { recursive: true });
  const names = Object.keys(MODELS);
  const got = await runJobs(fileURLToPath(import.meta.url), [...(again ? [] : [...AGAIN.map((n) => [n, 'solid', root, 1]), ...names.map((n) => [n, 'solid', root, 0])]), ...names.map((n) => [n, 'app', root, 0])], Number(option('--jobs', '2')));
  const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1];
  const problems = [];
  const rows = names.map((name) => {
    const old = kept?.rows.find((r) => r.name === name); const solid = old?.solid ?? find(name, 'solid'); const finer = find(name, 'solid', 1);
    const moved = old?.finer ?? (finer && Object.fromEntries(['pad', 'lug', 'edge'].map((k) => [k, each((l) => finer[k][l] / solid[k][l] - 1)])));
    for (const [k, by] of Object.entries(moved ?? {})) for (const [l, v] of Object.entries(by)) if (!(Math.abs(v) <= MESH)) problems.push(`${name}, ${k}, ${l}: a finer mesh moves it by ${(100 * v).toFixed(1)} %.`);
    return { name, ...MODELS[name], solid, app: find(name, 'app'), ...(moved ? { finer: moved } : {}) };
  });
  const over = (r, l, places) => (Math.max(...places.map((p) => r.app[p][l].meshes[1])) / Math.max(...places.map((p) => r.solid[p][l]))).toFixed(2).padStart(6);
  for (const r of rows) console.log(`${r.name.padEnd(38)} app over solid, the higher side ${LOADS.map((l) => over(r, l, ['pad', 'lug', 'edge'])).join('')}  pad ${LOADS.map((l) => over(r, l, ['pad'])).join('')}  lug ${LOADS.map((l) => over(r, l, ['lug'])).join('')}  edge ${LOADS.map((l) => over(r, l, ['edge'])).join('')}`);
  const record = { schema: 'solid-lugs-pad/1', date: kept?.date ?? new Date().toISOString().slice(0, 10), calculix: version, rows };
  if (process.argv.includes('--write')) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled.');
  if (problems.length) process.exit(1);
}

if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  answer(SIDES[side](MODELS[name], root, Number(mesh)));
} else await main();
