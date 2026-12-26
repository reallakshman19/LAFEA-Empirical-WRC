/**
 * The stress at a pad's edge, or at a nozzle without a pad, of a CalculiX solid against WRC 537 and against the WRC 537 tab's shell FE. See README.md, section 7.
 *   node tools/calculix/solid/pad-edge.mjs     every model; exit 1 on any failure. Needs CalculiX   --write   also write tools/calculix/solid/pad-edge.json
 *   --app   keep the solids' numbers and run only the app's side again   --out <folder> (default reports/calculix-solid/pad-edge, not committed)   --jobs <n> (default 2)   --only <part of a name>
 * Not part of the gate and not run in CI. It judges nothing about the app; it fails when a finer mesh moves a solid's stress by more than MESH, or the far shell does not carry the pressure.
 *
 * Every stress is the wall's membrane and bending (the solid's from the stress through the wall at the weld's toe), as Tresca's intensity, for 1 kN or 1 kN·m; PR is 1 MPa inside.
 * `bar`: a rigid round bar of the pad's or the nozzle's size, welded to the shell. `plug`: the same with the shell's wall under it rigid too, which is what the FE takes the attachment to be. `apart`: the pad is joined to the shell at its two edges only.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { solveNozzleShell, wrcLoadsToShell } from '../../../src/app/lafea/nozzle-shell.js';
import { ROUND_FE_OPTIONS } from '../../../src/app/wrc/vessel-fe.js';
import { DEFAULT_CASE, calculateWrcAttachment } from '../../../src/app/wrc/wrc-calc.js';
import { isMain } from '../../../scripts/lib/falsify.mjs';
import { ccxVersion } from '../lib/ccx.mjs';
import { answer, option, runJobs } from './jobs.mjs';
import { LOADS, solidNozzle } from './nozzle-pad.mjs';

const PAGE = join(dirname(fileURLToPath(import.meta.url)), 'pad-edge.json');
export const MESH = 0.03; const LENGTH = 4000; const POINTS = ['A', 'B', 'C', 'D'];
const FINE = [{ side: 6, wall: 4, fine: 0.3, coarse: 0.4 }, { side: 8, wall: 5, fine: 0.2, coarse: 0.3 }];
const KEY = { P: 'P', VC: 'Vc', VL: 'Vl', MC: 'Mc', ML: 'Ml', MT: 'Mt' };
/** The review's case 1A, in kN and kN·m, for a nozzle of 219.1 mm; for another one the moments go with its radius. */
export const MIX = { P: 12, VC: 4, VL: 6, MC: 6, ML: 8, MT: 4 };

/** gamma: mean radius ÷ wall; beta: 0.875 × the edge's radius ÷ mean radius, as WRC 537 has it. ratio: the pad's diameter ÷ the nozzle's; plate, tube: the pad's and the nozzle's wall ÷ the shell's. */
const size = (gamma, beta, { ratio = 1.73, plate = 0.77, tube = 0.63 } = {}) => {
  const Rm = 600; const T = Rm / gamma; const edge = (beta * Rm) / 0.875; const wall = tube * T; const outside = (2 * edge) / (ratio || 1);
  return { shell: { outside: 2 * Rm + T, wall: T }, nozzle: { outside, wall, leg: 0.7 * wall }, pad: ratio ? { outside: 2 * edge, thickness: plate * T, leg: 0.7 * plate * T } : null };
};
const BARE = { ratio: 0 };
const LIST = [
  ['1A', { shell: { outside: 1219, wall: 13 }, nozzle: { outside: 219.1, wall: 8.18, leg: 6 }, pad: { outside: 380, thickness: 10, leg: 7 } }],
  ['273 no pad', { shell: { outside: 1219, wall: 13 }, nozzle: { outside: 273.05, wall: 9.27, leg: 7 }, pad: null }],
  ...[[15, 0.28], [30, 0.15], [30, 0.28], [30, 0.42], [46, 0.15], [46, 0.42], [75, 0.28], [100, 0.15], [100, 0.28]].map(([g, b]) => [`pad ${g} ${b}`, size(g, b)]),
  ['pad 46 0.28 narrow', size(46, 0.28, { ratio: 1.35 })], ['pad 46 0.28 wide', size(46, 0.28, { ratio: 2.2 })], ['pad 46 0.28 thin', size(46, 0.28, { plate: 0.5 })], ['pad 46 0.28 thick', size(46, 0.28, { plate: 1.25 })],
  ...[[15, 0.28], [30, 0.15], [30, 0.28], [30, 0.42], [46, 0.42], [75, 0.28], [100, 0.28]].map(([g, b]) => [`nozzle ${g} ${b}`, size(g, b, BARE)]),
  ['nozzle 46 0.28 thin', size(46, 0.28, { ...BARE, tube: 0.4 })], ['nozzle 46 0.28 thick', size(46, 0.28, { ...BARE, tube: 1 })],
];
export const MODELS = Object.fromEntries(LIST);
/** Solved again on a finer mesh; solved with the pad apart from the shell; and the rigid bar of the same size. */
const AGAIN = ['1A', '273 no pad', 'pad 100 0.28', 'nozzle 30 0.42']; const APART = ['1A', 'pad 30 0.42', 'pad 100 0.28']; const BARS = ['1A', '273 no pad', 'pad 30 0.42', 'pad 100 0.28'];

const SECTIONS = ['edge', 'neck', 'neckPad'];
const slim = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, SECTIONS.includes(k) ? Object.fromEntries(Object.entries(v).map(([l, list]) => [l, list.map((e) => ({ angle: e.angle, membrane: e.membrane.map(round), bending: e.bending.map(round) }))])) : v]));
const round = (v) => Number(v.toFixed(4));
const SIDES = {
  solid: (m, root, mesh) => slim(solidNozzle(root, 'solid', { ...m, length: LENGTH, mesh: FINE[mesh] })),
  apart: (m, root) => slim(solidNozzle(root, 'apart', { ...m, bonded: false, length: LENGTH, mesh: FINE[0] })),
  bar: (m, root) => slim(solidNozzle(root, 'bar', { shell: m.shell, bar: { outside: (m.pad ?? m.nozzle).outside }, length: LENGTH, mesh: FINE[0] })),
  plug: (m, root, mesh) => slim(solidNozzle(root, 'plug', { shell: m.shell, bar: { outside: (m.pad ?? m.nozzle).outside }, plug: true, length: LENGTH, mesh: FINE[mesh] })),
  app({ shell, nozzle, pad }) {
    const T = shell.wall; const unit = (l) => (/^[PV]/.test(l) ? 1000 : 1e6);
    const fe = solveNozzleShell({ meanRadius: (shell.outside - T) / 2, thickness: T, attachmentRadius: (pad ?? nozzle).outside / 2, length: LENGTH, station: LENGTH / 2 }, Object.fromEntries(LOADS.map((l) => [l, wrcLoadsToShell({ [KEY[l]]: unit(l) })])), { ...ROUND_FE_OPTIONS });
    const wrc = (l) => calculateWrcAttachment({ ...DEFAULT_CASE, shellOutsideDiameter: shell.outside, shellThickness: T, attachmentOutsideDiameter: nozzle.outside, attachmentThickness: nozzle.wall, ...(pad ? { padOutsideDiameter: pad.outside, padThickness: pad.thickness } : {}),
      cylinderLength: LENGTH, attachmentStation: LENGTH / 2, forceUnit: 'N', momentUnit: 'N·mm', loads: { ...Object.fromEntries(LOADS.map((k) => [KEY[k], 0])), [KEY[l]]: unit(l) } });
    /** The points' shear changes sign between A, B and C, D (WRC 537's convention); here it does not. */
    const sections = (rows, h, x, s) => Object.fromEntries(POINTS.map((p) => { const [u, w] = ['u', 'l'].map((f) => rows.find((r) => r.location === p + f)); const turn = p < 'C' ? 1 : -1; const at = (r) => [r[h], r[x], turn * r[s]]; return [p, { membrane: at(u).map((v, i) => round((v + at(w)[i]) / 2)), bending: at(u).map((v, i) => round((v - at(w)[i]) / 2)) }]; }));
    const by = (f) => Object.fromEntries(LOADS.map((l) => [l, f(l)])); const wrcs = by(wrc); const bad = Object.values(wrcs).find((r) => !r.ok); if (bad) throw new Error(`Error: WRC 537 ${JSON.stringify(bad.locations.flatMap((q) => q.reasons ?? []))}`);
    const of = (id) => by((l) => sections(wrcs[l].locations.find((q) => q.id === id).result.rows, 'circumferential', 'longitudinal', 'shear'));
    return { fe: by((l) => sections(fe.cases.find((c) => c.loadCaseId === l).points, 'circumferential', 'longitudinal', 'shear')), wrc: of(pad ? 'PAD_EDGE' : wrcs.P.locations.at(-1).id), ...(pad ? { wrcNeck: of(wrcs.P.locations[0].id) } : {}) };
  },
};

/** Tresca's intensity of a wall's two faces, the outside first. */
const tresca = ([h, x, s]) => { const c = (h + x) / 2; const r = Math.hypot((h - x) / 2, s); return Math.max(Math.abs(c + r), Math.abs(c - r), 2 * r); };
export const faces = (q) => [1, -1].map((u) => tresca(q.membrane.map((v, i) => v + u * q.bending[i])));
/** A solid's half at the four points. Its loads act the other way than WRC 537's in places: each is turned to agree with the FE's. */
export function fourPoints(half, fe) {
  return Object.fromEntries(LOADS.map((l) => {
    const beside = half[l][0]; const along = half[l].at(-1); const even = ['P', 'VL', 'ML'].includes(l); const level = ['P', 'VC', 'MC'].includes(l);
    const other = (q, same) => { const f = ([h, x, s]) => (same ? [h, x, -s] : [-h, -x, s]); return { membrane: f(q.membrane), bending: f(q.bending) }; };
    const at = { A: along, B: other(along, level), C: other(beside, even), D: beside };
    const agree = POINTS.reduce((sum, p) => sum + ['membrane', 'bending'].reduce((a, k) => a + at[p][k].reduce((b, v, i) => b + v * fe[l][p][k][i], 0), 0), 0); const turn = agree < 0 ? -1 : 1;
    return [l, Object.fromEntries(POINTS.map((p) => [p, { membrane: at[p].membrane.map((v) => turn * v), bending: at[p].bending.map((v) => turn * v) }]))];
  }));
}
/** The six loads of the mix together, and one alone: the highest intensity at the four points. */
export const mixOf = (model) => { const arm = model.nozzle.outside / 219.1; return Object.fromEntries(LOADS.map((l) => [l, MIX[l] * (l[0] === 'M' ? arm : 1) * (l === 'P' ? -1 : 1)])); };
export const together = (by, mix) => Object.fromEntries(POINTS.map((p) => [p, Object.fromEntries(['membrane', 'bending'].map((k) => [k, [0, 1, 2].map((i) => LOADS.reduce((sum, l) => sum + mix[l] * by[l][p][k][i], 0))]))]));
export const highest = (four) => Math.max(...POINTS.flatMap((p) => faces(four[p])));

async function main() {
  const kept = process.argv.includes('--app') ? JSON.parse(readFileSync(PAGE, 'utf8')) : null; const version = kept?.calculix ?? ccxVersion();
  if (!version) { console.error('CalculiX is not installed: nothing was run.'); process.exit(1); }
  const only = option('--only', ''); const names = Object.keys(MODELS).filter((n) => n.includes(only)); const root = resolve(option('--out', 'reports/calculix-solid/pad-edge')); mkdirSync(root, { recursive: true });
  const some = (list) => list.filter((n) => names.includes(n)); const folder = (n, m = 0) => join(root, `${n.replaceAll(' ', '_')}-${m}`);
  const queue = [...names.map((n) => [n, 'app', folder(n), 0]), ...(kept ? [] : [...names.map((n) => [n, 'solid', folder(n), 0]), ...some(BARS).map((n) => [n, 'bar', folder(n), 0]), ...some(BARS).map((n) => [n, 'plug', folder(n), 0]), ...some(APART).map((n) => [n, 'apart', folder(n), 0]), ...some(AGAIN).map((n) => [n, 'solid', folder(n, 1), 1])])];
  const got = await runJobs(fileURLToPath(import.meta.url), queue, Number(option('--jobs', '2'))); const find = (name, side, mesh = 0) => got.find(([a]) => a[0] === name && a[1] === side && a[3] === mesh)?.[1];
  const problems = [];
  const rows = names.map((name) => {
    const old = kept?.rows.find((r) => r.name === name); const model = MODELS[name]; const app = find(name, 'app'); const solid = old?.solid ?? find(name, 'solid'); const mix = mixOf(model);
    const finer = old ? old.finer : (() => { const f = find(name, 'solid', 1); if (!f) return undefined; const top = (r, l) => Math.max(...r.edge[l].flatMap(faces)); return Object.fromEntries([...LOADS, 'PR'].map((l) => [l, round(top(f, l) / top(solid, l) - 1)])); })();
    for (const [l, v] of Object.entries(finer ?? {})) if (!(Math.abs(v) <= MESH)) problems.push(`${name}, ${l}: a finer mesh moves it by ${(100 * v).toFixed(1)} %.`);
    const hoop = (model.shell.outside / 2 - model.shell.wall) / model.shell.wall; if (!(Math.abs(solid.far.membrane[0] / hoop - 1) < 0.02)) problems.push(`${name}: far from the nozzle the pressure gives ${solid.far.membrane[0].toFixed(2)}, not ${hoop.toFixed(2)}.`);
    const all = (by) => highest(together(by, mix)); const four = fourPoints(solid.edge, app.fe); const bar = old ? old.bar : find(name, 'bar'); const plug = old ? old.plug : find(name, 'plug'); const apart = old ? old.apart : find(name, 'apart');
    const say = (x) => x.toFixed(2).padStart(5); const each = (by) => ['P', 'MC', 'ML'].map((l) => say(highest(by[l]) / highest(four[l]))).join('');
    const each2 = (by, half) => { const q = fourPoints(half.edge, app.fe); return `${['P', 'MC', 'ML'].map((l) => say(highest(by[l]) / highest(q[l]))).join('')} ${say(all(by) / all(q))}`; };
    console.log(`${name.padEnd(20)} ÷ solid: WRC P MC ML ${each(app.wrc)}  all ${say(all(app.wrc) / all(four))} | FE ${each(app.fe)}  all ${say(all(app.fe) / all(four))}${bar ? ` | bar all ${say(all(fourPoints(bar.edge, app.fe)) / all(four))}` : ''}${plug ? ` | FE ÷ plug ${each2(app.fe, plug)}` : ''}${apart ? ` | apart all ${say(all(fourPoints(apart.edge, app.fe)) / all(four))}` : ''}`);
    return { name, ...model, solid, ...(finer ? { finer } : {}), ...(bar ? { bar } : {}), ...(plug ? { plug } : {}), ...(apart ? { apart } : {}), app };
  });
  /** The record keeps the two ends of every row of columns, where the four points are, and the pressure's all round. */
  const ends = (part) => (part ? Object.fromEntries(Object.entries(part).map(([k, v]) => [k, SECTIONS.includes(k) ? Object.fromEntries(Object.entries(v).map(([l, list]) => [l, l === 'PR' ? list : [list[0], list.at(-1)]])) : v])) : part);
  for (const r of rows) for (const k of ['solid', 'bar', 'plug', 'apart']) if (r[k]) r[k] = ends(r[k]);
  const record = { schema: 'solid-pad-edge/1', date: kept?.date ?? new Date().toISOString().slice(0, 10), calculix: version, length: LENGTH, plug: ROUND_FE_OPTIONS.plugFactor, mix: MIX, rows };
  writeFileSync(join(root, 'pad-edge.json'), `${JSON.stringify(record)}\n`); if (process.argv.includes('--write') && names.length === LIST.length) writeFileSync(PAGE, `${JSON.stringify(record)}\n`);
  console.log(problems.length ? `FAIL\n${problems.join('\n')}` : 'PASS: every solid that was solved again has settled, and the far shell carries the pressure.'); if (problems.length) process.exit(1);
}

if (!isMain(import.meta.url)) { /* read by a check */ } else if (process.argv[2] === '--one') {
  const [name, side, root, mesh] = process.argv.slice(3); answer(SIDES[side](MODELS[name], root, Number(mesh)));
} else await main();
