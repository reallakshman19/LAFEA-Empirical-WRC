/**
 * What sizes.mjs leaves out: joints with a pad and their weld, torsion, the whole way round the toe, the tube's side of the
 * weld, and hollow nozzles against the WRC tab's plate. See README.md.
 *   node tools/calculix/solid/more.mjs     every model, both codes; exit 1 on any failure
 *   --write   also write tools/calculix/solid/more.json   --out <folder> (default reports/calculix-solid/more, not committed)   --jobs <n> (default 3)
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH.
 *
 * For each load: the largest hot-spot range across the toe as the fatigue screen takes it (hot-spot-range.js toeRange), in MPa
 * per 1 kN (FA) or 1 kN·m, of the solid at the four axis points, the whole way round the toe, and on the tube a leg up; and of the app
 * at its axis points: its main run (no weld), the weld-line joint and the rigid weld; and of the rigid weld the whole way round on both sides (`round`, `tube`),
 * as the Branch and Trunnion tabs' fatigue screens read it since 2026-12-24, and the WRC 537 tab's for a nozzle or pipe trunnion solved with its weld. A nozzle's `edge` is that
 * tab's cross-check, a stiff plug, at its axis points.
 *   --app   keep the solids' numbers in more.json and run only the app's side again
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { branchFeInput } from '../../../src/app/branch/branch-fe.js';
import { toeRange } from '../../../src/app/fatigue/hot-spot-range.js';
import { solveNozzleShell, wrcLoadsToShell } from '../../../src/app/lafea/nozzle-shell.js';
import { solveTrunnionFe } from '../../../src/app/trunnion/trunnion-fe.js';
import { ROUND_FE_OPTIONS } from '../../../src/app/wrc/vessel-fe.js';
import { ccxVersion } from '../lib/ccx.mjs';
import { isMain } from '../../../scripts/lib/falsify.mjs';
import { answer, option, runJobs } from './jobs.mjs';
import { solidTee } from './tee.mjs';

const PAGE = join(dirname(fileURLToPath(import.meta.url)), 'more.json');
const MESH = 0.03; const NU = 0.3; const LOADS = ['FA', 'ML', 'MC', 'MT'];
const PIPE = { outsideDiameter: 254, length: 990.6 }; const ARM = 355.6; // as sizes.mjs: only the ratios matter
const FINE = [{ side: 6, wall: 3, pad: 2, tube: 2, fine: 0.15, coarse: 1.5, blend: 0.12 }, { side: 8, wall: 4, pad: 3, tube: 3, fine: 0.1, coarse: 1.3, blend: 0.12 }];

/** radius: mean radius ÷ the whole wall; size: d/D; tube: its wall ÷ the pipe's; pad: its share of the whole wall; leg: ÷ the pipe's wall. */
const joint = (family, [radius, size, pad = 0], more = {}) => ({ family, radius, size, pad, tube: 0.5, leg: 0.5, ...more });
const PADDED = [[5, 0.55, 0.33], [10, 0.35, 0.33], [10, 0.55, 0.33], [10, 0.55, 0.5], [10, 0.75, 0.33], [20, 0.55, 0.33]];
const BARE = [[10, 0.35], [10, 0.55], [10, 0.75], [20, 0.55]];
const NOZZLES = [[10, 0.35], [20, 0.35], [20, 0.5], [40, 0.35], [40, 0.5]];
const LIST = [
  ...PADDED.map((s) => joint('branch', s)), ...PADDED.map((s) => joint('trunnion', s)),
  ...BARE.map((s) => joint('branch', s)), ...BARE.map((s) => joint('trunnion', s)),
  ...NOZZLES.flatMap((s) => [0.5, 1].map((tube) => joint('nozzle', s, { tube }))),
];
const nameOf = (s) => [s.family, s.radius, s.size, s.tube !== 0.5 || s.family === 'nozzle' ? `wall ${s.tube}` : '', s.pad ? `pad ${s.pad}` : ''].filter(Boolean).join(' ');
const MODELS = Object.fromEntries(LIST.map((s) => [nameOf(s), s]));
/** Solved again on a finer mesh. */
const AGAIN = ['branch 10 0.55 pad 0.33', 'branch 10 0.75 pad 0.33', 'trunnion 10 0.55 pad 0.33', 'trunnion 5 0.55 pad 0.33', 'branch 10 0.55', 'trunnion 10 0.55', 'nozzle 20 0.35 wall 0.5', 'nozzle 40 0.5 wall 1'];
/** Recorded misses of the settle rule. Here the stresses settle but the range does not: its largest is where the two principal stresses cross 60° to
 * the toe, where toeRange goes from one to the other, so it moves with the columns of the mesh. README.md has the figures. */
const RECORDED = ['branch 10 0.75 pad 0.33, round, ML'];

function inputOf({ family, radius, size, tube, pad, leg }) {
  const D = PIPE.outsideDiameter; const whole = D / 2 / (radius + 0.5); const T = whole * (1 - pad); const d = size * D;
  const more = { weldLeg: leg * T, ...(pad ? { pad: { width: 1.6 * whole + 20 + leg * T, thickness: whole * pad } } : {}) };
  if (family === 'trunnion') return { pipeOutsideDiameter: D, pipeWall: T, pipeLength: PIPE.length, trunnionOutsideDiameter: d, trunnionWall: T * tube, arm: ARM, ...more };
  return { ...branchFeInput({ runOutsideDiameter: D, runWall: T, branchOutsideDiameter: d, branchWall: T * tube, branchLength: 1.2 * d, runLength: PIPE.length }), ...more };
}

const top = (list) => list.reduce((best, r) => { const { range } = toeRange(r); return range > best.range ? { range, angle: r.angle } : best; }, { range: 0, angle: null });
const each = (f) => Object.fromEntries(LOADS.map((load) => [load, f(load)]));

/** The app's run with the rigid weld, and its largest range on the outside at one side of the weld, the whole way round. */
const weldRun = (s) => solveTrunnionFe({ ...inputOf(s), weldLink: 'RIGID' }, { level: 1, poissonRatio: NU });
const roundOf = (run, place) => each((l) => top(run.cases[l].round.filter((p) => p.place === place && p.face === 'outside')).range);

const SIDES = {
  solid(s, root, mesh) {
    const { round } = solidTee(root, 'more', inputOf(s), { L: PIPE.length, nu: NU, points: true, round: true, mesh: FINE[mesh] });
    const axis = (list) => list.filter((r) => r.angle < 1e-6 || r.angle > 90 - 1e-6);
    return { axis: each((l) => top(axis(round.run[l])).range), round: each((l) => top(round.run[l]).range), at: each((l) => top(round.run[l]).angle), tube: each((l) => top(round.tube[l]).range) };
  },
  app(s) {
    if (s.family === 'nozzle') {
      const { pipeOutsideDiameter: D, pipeWall: T, trunnionOutsideDiameter: d } = inputOf(s);
      const r = solveNozzleShell({ meanRadius: (D - T) / 2, thickness: T, attachmentRadius: d / 2, length: PIPE.length, station: PIPE.length / 2 },
        { FA: wrcLoadsToShell({ P: -1000 }), ML: wrcLoadsToShell({ Ml: -1e6 }), MC: wrcLoadsToShell({ Mc: 1e6 }), MT: wrcLoadsToShell({ Mt: 1e6 }) }, { ...ROUND_FE_OPTIONS });
      const run = weldRun(s);
      return { round: roundOf(run, 'WELD'), tube: roundOf(run, 'WELD_TUBE'), edge: each((l) => Math.max(...r.cases.find((c) => c.loadCaseId === l).points.filter((p) => p.location.endsWith('u')).map((p) => toeRange(/^[AB]/.test(p.location) ? { across: p.longitudinal, along: p.circumferential, shear: p.shear } : { across: p.circumferential, along: p.longitudinal, shear: p.shear }).range))) };
    }
    const solve = (more) => solveTrunnionFe({ ...inputOf(s), ...more }, { level: 1, poissonRatio: NU });
    const read = (r) => each((l) => {
      const ranges = r.cases[l].points.filter((p) => p.place === 'WELD' && p.location.endsWith('u')).map((p) => toeRange(/^[AB]/.test(p.location) ? { across: p.totalLongitudinal, along: p.circumferential, shear: p.shear } : { across: p.circumferential, along: p.totalLongitudinal, shear: p.shear }).range);
      return ranges.every(Number.isFinite) ? Math.max(...ranges) : null;
    });
    const rigid = weldRun(s);
    return { main: read(solve({ weldLeg: undefined })), line: read(solve({ weldLink: 'LINE' })), rigid: read(rigid), round: roundOf(rigid, 'WELD'), tube: roundOf(rigid, 'WELD_TUBE') };
  },
};

async function main() {
  const kept = process.argv.includes('--app') ? JSON.parse(readFileSync(PAGE, 'utf8')) : null;
  const version = kept?.calculix ?? ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const only = option('--only', ''); const names = Object.keys(MODELS).filter((n) => n.includes(only));
  const root = resolve(option('--out', 'reports/calculix-solid/more')); mkdirSync(root, { recursive: true });
  const folder = (name, mesh) => join(root, `${name.replaceAll(' ', '_')}-${mesh}`);
  const queue = [...(kept ? [] : [...AGAIN.filter((n) => names.includes(n)).map((n) => [n, 'solid', folder(n, 1), 1]), ...names.map((n) => [n, 'solid', folder(n, 0), 0])]), ...names.map((n) => [n, 'app', root, 0])];
  const got = await runJobs(fileURLToPath(import.meta.url), queue, Number(option('--jobs', '3')));
  const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1];
  const problems = []; const recorded = [];
  const rows = names.map((name) => {
    const was = kept?.rows.find((r) => r.name === name);
    const [solid, app, finer] = [was?.solid ?? find(name, 'solid'), find(name, 'app'), find(name, 'solid', 1)];
    const moved = was ? was.finer : finer && Object.fromEntries(['axis', 'round', 'tube'].map((k) => [k, each((l) => finer[k][l] / solid[k][l] - 1)]));
    for (const [k, by] of Object.entries(moved ?? {})) for (const [l, v] of Object.entries(by)) if (!(Math.abs(v) <= MESH)) (RECORDED.includes(`${name}, ${k}, ${l}`) ? recorded : problems).push(`${name}, ${k}, ${l}: a finer mesh moves it by ${(100 * v).toFixed(1)} %.`);
    return { name, ...MODELS[name], solid, app, ...(moved ? { finer: moved } : {}) };
  });
  const pct = (a, b) => (a === null ? 'none' : `${((a / b - 1) * 100).toFixed(0)}`).padStart(5);
  for (const r of rows) console.log(`${r.name.padEnd(26)} ${Object.entries(r.app).map(([k, v]) => `${k} ${LOADS.map((l) => pct(v[l], r.solid[k === 'tube' ? 'tube' : 'round'][l])).join('')}`).join('  ')}  | round/axis ${LOADS.map((l) => pct(r.solid.round[l], r.solid.axis[l])).join('')}  tube/run ${LOADS.map((l) => pct(r.solid.tube[l], r.solid.round[l])).join('')}`);
  console.log(`(% against the solid the whole way round, ${LOADS.join(', ')})`);
  if (recorded.length) console.log(`Recorded misses:\n${recorded.join('\n')}`);
  const record = { schema: 'solid-more/1', date: kept?.date ?? new Date().toISOString().slice(0, 10), calculix: version, pipe: PIPE, plate: ROUND_FE_OPTIONS.plugFactor, rows };
  writeFileSync(join(root, 'more.json'), `${JSON.stringify(record, null, 1)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled, but for the recorded misses.');
  if (process.argv.includes('--write') && names.length === LIST.length) writeFileSync(PAGE, `${JSON.stringify(record, null, 1)}\n`);
  if (problems.length) process.exit(1);
}

/** The same models of other joints, for thick.mjs. */
export { LOADS, MESH, NU, PIPE, SIDES, each, joint, nameOf };

/** A model's input for the app's rigid weld, for settle.mjs. */
export const weldInputs = () => LIST.map((s) => ({ name: nameOf(s), input: { ...inputOf(s), weldLink: 'RIGID' } }));

if (!isMain(import.meta.url)) { /* read by settle.mjs and thick.mjs */ } else if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3);
  answer(SIDES[side](MODELS[name], root, Number(mesh)));
} else await main();
