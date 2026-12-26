/**
 * The WRC 537 tab's lug on a pad, solved with its weld for the fatigue screen (docs/FATIGUE.md section 12; vessel-mesh/vessel-fe.js BLOCK with a pad, wrc/lug-weld.js).
 *  D1. The mesh: shell and pad together from under the lug out to the pad's edge, the shell alone past it; the pad's edge is a line of the mesh, as far past the weld as the
 *      model says; the lug's own toe is a leg above the pad.
 *  D2. A pad of next to no thickness gives the lug without one, on both sides of the weld, within 6 % (the coarsest mesh, whose columns
 *      stand a little differently round the corners where there is a pad).
 *  D3. Solved from a case like one of tools/calculix/solid/lugs-pad.json, it gives that file's numbers beside the weld, on the lug and past the pad's edge, each with its own wall.
 *  D4. The file: every solid solved again has settled; the page's and the document's figures are the file's; and a lug on a pad gets no pass, because the pad's edge can read low.
 * What the model asks of the case and refuses: wrc-lug-weld-check.mjs L1.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roundToeRanges } from '../src/app/fatigue/fatigue-ranges.js';
import { AGAINST_SOLIDS, NOT_READ } from '../src/app/fatigue/not-read.js';
import { buildVesselFe } from '../src/app/vessel-mesh/vessel-fe.js';
import { solveLugWeld } from '../src/app/wrc/lug-weld.js';
import { DEFAULT_CASE } from '../src/app/wrc/wrc-calc.js';
import { wrcNotRead } from '../src/app/wrc/wrc-fatigue.js';
import { weldRunModel } from '../src/app/wrc/wrc-weld-run.js';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${what}: ${a} against ${b}`);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const file = JSON.parse(read('tools/calculix/solid/lugs-pad.json')); const FE = ['FA', 'ML', 'MC', 'MT'];
const row = file.rows.find((r) => r.radius === 10 && r.pad === 0.5); const T = 120 / row.radius; const leg = row.leg * T; const tp = row.pad * T; const width = row.reach * (T + tp);
const size = (half) => 2 * (half * 120 + leg);
const CASE = { ...DEFAULT_CASE, attachmentType: 'RECTANGULAR', shellOutsideDiameter: 240 + T, shellThickness: T, corrosionAllowance: 0, attachmentWidth: size(row.round), attachmentLength: size(row.along), weldLeg: leg, cylinderLength: 960, attachmentStation: 480,
  padWidth: size(row.round) + 2 * width, padLength: size(row.along) + 2 * width, padThickness: tp };
const { input, needs } = weldRunModel(CASE); assert.deepEqual(needs, []);

// D1.
{
  near(input.pad.width, width, 1e-9, 'D1 the pad'); assert.equal(input.pad.thickness, tp);
  const { shell, halfRound, halfAlong, weldLeg, arm, station, pad } = input;
  const fe = buildVesselFe({ shell, attachments: [{ id: 'L', kind: 'BLOCK', station, angle: 0, halfRound, halfAlong, weldLeg, arm, pad }] }, { level: 0 }); const [a] = fe.attachments;
  assert.ok(a.offsets.includes(pad.width), 'D1 the pad\'s edge is a line of the mesh');
  const thick = (name) => fe.elements.filter((e) => e.elementId.startsWith(name)).map((e) => e.thickness);
  a.offsets.slice(1).forEach((d, k) => assert.deepEqual([...new Set(thick(`RQ:L:${k}:`))], [d <= pad.width ? T + tp : T], `D1 ring ${k}, out to ${d}`));
  assert.deepEqual([...new Set(thick('PQ:'))], [T + tp], 'D1 under the lug'); assert.deepEqual([...new Set(thick('H:'))], [T], 'D1 the shell beyond');
  near(a.heights[a.weldLevel], T / 2 + tp + leg, 1e-9, 'D1 the lug\'s toe is a leg above the pad');
  ok('D1 the pad is on the mesh, under the lug and out to its edge');
}

const tops = (r) => Object.fromEntries(FE.map((l) => [l, Object.fromEntries(roundToeRanges(r, { [l]: 1 }).map((x) => [x.id.slice(8), x]))]));
// D2.
{
  const { pad, ...bare } = input; const none = tops(solveLugWeld({ ...bare, arm: input.arm - tp }, { level: 0 })); const thin = tops(solveLugWeld({ ...bare, arm: input.arm - tp, pad: { ...pad, thickness: 1e-4 * T } }, { level: 0 }));
  for (const l of FE) { assert.deepEqual([Object.keys(none[l]), Object.keys(thin[l])], [['WELD', 'WELD_TUBE'], ['WELD', 'WELD_TUBE', 'PAD_EDGE']]); near(thin[l].WELD.range, none[l].WELD.range, 0.06, `D2 ${l} on the shell`); near(thin[l].WELD_TUBE.range, none[l].WELD_TUBE.range, 0.06, `D2 ${l} on the lug`); }
  ok('D2 a pad with no thickness is no pad');
}

// D3.
{
  const got = tops(solveLugWeld(input, { level: 0 }));
  for (const l of FE) {
    for (const [place, name] of [['WELD', 'pad'], ['WELD_TUBE', 'lug'], ['PAD_EDGE', 'edge']]) near(got[l][place].range, row.app[name][l].meshes[0], 1e-3, `D3 ${l} ${name}`);
    assert.deepEqual([got[l].WELD.thickness, got[l].WELD_TUBE.thickness, got[l].PAD_EDGE.thickness], [T + tp, 2 * Math.min(row.round, row.along) * 120, T], 'D3 each with the wall it stands on'); assert.match(got[l].PAD_EDGE.label, /At the pad's edge/u); assert.match(got[l].PAD_EDGE.location, /beside the lug|beyond the end of the lug/u);
  }
  ok('D3 a case gives the numbers compared with the solids, at three places');
}

// D4.
{
  const F = AGAINST_SOLIDS.lugPad; const pct = (v) => Math.round(100 * (v - 1)); const PLACES = ['pad', 'lug', 'edge']; const top = (of, l, places) => Math.max(...places.map((p) => of[p][l].meshes?.[1] ?? of[p][l]));
  const over = (r, l, places) => top(r.app, l, places) / top(r.solid, l, places); const all = (places) => file.rows.flatMap((r) => FE.map((l) => over(r, l, places)));
  for (const r of file.rows) for (const by of Object.values(r.finer ?? {})) for (const v of Object.values(by)) assert.ok(Math.abs(v) <= 0.03, `D4 ${r.name}: a finer solid moves it by ${v}`);
  assert.equal(file.rows.filter((r) => r.finer).length, 2);
  assert.deepEqual({ models: file.rows.length, low: -pct(Math.min(...all(PLACES))), high: pct(Math.max(...all(PLACES))), edgeLow: -pct(Math.min(...all(['edge']))) }, { ...F }, 'D4 the figures on the page');
  const highest = (r, l) => PLACES.find((p) => r.solid[p][l] === top(r.solid, l, PLACES)); assert.ok(file.rows.filter((r) => highest(r, 'MC') === 'edge').length >= 5, 'D4 the pad\'s edge is often the highest under a moment round the shell');
  const run = (Tpad) => ({ weld: { run: { state: 'done', results: [{ geometry: { lug: true, T: 10, Tpad } }] } } });
  assert.deepEqual([wrcNotRead(run(15)), wrcNotRead(run(10))], [NOT_READ.lugPad, NOT_READ.lugWeld], 'D4 a lug on a pad has its own note'); assert.equal(NOT_READ.lugPad.withhold, true, 'D4 what reads low gets no pass');
  const doc = read('docs/FATIGUE.md'); const list = (r, places) => FE.map((l) => over(r, l, places).toFixed(2)).join(' / ');
  for (const r of file.rows) { const line = `| ${r.radius}, ${r.round}, ${r.along} | ${r.pad}, ${r.reach} | ${list(r, PLACES)} | ${list(r, ['pad'])} | ${list(r, ['lug'])} | ${list(r, ['edge'])} |`; assert.ok(doc.includes(line), `D4 the document: ${line}`); }
  ok('D4 a lug on a pad gets no pass, and the figures are the file\'s');
}
console.log(`wrc-lug-pad-check: ${checks} pass`);
