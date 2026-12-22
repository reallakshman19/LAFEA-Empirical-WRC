/**
 * Pipe trunnion, the hand check (src/app/trunnion/trunnion-kellogg.js, trunnion-case.js).
 *  1. The round weld line's line loads are Kellogg's f = M·c / I for a ring of lines: the shoe's own weld-outline code
 *     (outlineProperties, lineLoads, checked against Kellogg 3810) on a 720-sided polygon gives the same to 1e-4.
 *  2. The owner's CRF trunnion workbook ("Pipe Trunnion Calculation, Rev A", CRF-4-1/Extended calc2), its example:
 *     a. the app's line loads at the trunnion and the pad's edge, and the trunnion's stress, are the workbook's exactly;
 *     b. the workbook's own conventions, written out here (W1 Lamé pressure with half the pad at the trunnion, W2
 *        f2 = 1.5·(fR + fA) with fR = √(fL² + fC²), W3 the pipe-plus-pad wall at the pad's edge too, W4 pressure only
 *        on the hoop row), reproduce all 16 of its results to 1e-9: so the reading of the workbook is right;
 *     c. the app follows Kellogg where they differ (the app's own SL, SC by hand), and the differences are as stated
 *        in docs/PIPE-TRUNNION.md.
 *  3. Pressure, thermal, the allowable cap, a solid trunnion, no pad, torsion, refusals.
 * Numbers only from the workbook (its inputs and cached results); none of its names.
 */
import assert from 'node:assert/strict';
import { circleLineLoads, junctionMoments, kelloggTrunnionCheck, trunnionSection, KELLOGG_ALLOWABLE_CAP } from '../src/app/trunnion/trunnion-kellogg.js';
import { DEFAULT_TRUNNION_CASE, trunnionFieldStates, kelloggInput, normalizeTrunnionCase, pipeAllowable, runTrunnionCase } from '../src/app/trunnion/trunnion-case.js';
import { lineLoads, outlineProperties } from '../src/app/shoe/weld-outline.js';

const close = (a, b, what, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };

// 1. The circle against the shoe's weld-outline code.
{
  const r = 84.1375;
  const N = 720;
  const pts = Array.from({ length: N }, (_, k) => [r * Math.cos((2 * Math.PI * k) / N), r * Math.sin((2 * Math.PI * k) / N)]);
  const lines = pts.map((p, k) => ({ x1: p[0], y1: p[1], x2: pts[(k + 1) % N][0], y2: pts[(k + 1) % N][1] }));
  const poly = lineLoads(outlineProperties(lines), { ML: 2.4e6, MC: 3e6, W: 10000 });
  const circle = circleLineLoads(r, { ML: 2.4e6, MC: 3e6, FA: 10000 });
  assert.ok(poly.ok, 'the polygon outline solves');
  for (const k of ['fL', 'fC', 'fA']) close(poly[k], circle[k], `${k}: circle vs 720-gon`, 1e-4);
  ok('1. round weld line = the shoe\'s weld-outline line loads (720-gon, 1e-4)');
}

// 2. The CRF workbook's example.
const WB = Object.freeze({
  inputs: { od: 168.275, ttrun: 10.97, W: 88, tpad: 13, OD: 228.7, tnom: 35.2, c: 3, MTOL: 12.5, P: 58.4, Sh: 137.93, factor: 1.5, FA: 10000, FC: 10000, LC: 300, FL: 10000, LL: 240 },
  results: {
    tmin: 27.800000000000004, SA: 206.895, ID: 173.09999999999997, TA: 5421.244909131177, ZA: 200267.95452817538,
    weld: { fa: 18.91605325709646, fl: 107.91508617924589, fc: 134.89385772405734, f1: 136.2891660648906, sb1: 6.542971607587786, f2: 230.7148664717307, sb2: 11.076161549438217, f3: 287.49671884776365, sb3: 13.802145269565568, sbp: 195.19336686358955, spa: 61.495610797011985, sph: 181.391221594024 },
    pad: { fa: 9.24580309879575, fl: 25.78163089054948, fc: 32.22703861318685, f1: 39.65033553874311, sb1: 1.9035336934837777, f2: 62.209262567973894, sb2: 2.9865428813133117, f3: 75.77482426162794, sb3: 3.6377984988016348, sbp: 218.69568190835068, spa: 78.32894170477451, sph: 215.05788340954905 },
    trunnion: 21.028265723644694,
    verdicts: { weld: 'ACCEPTABLE', pad: 'OVERSTRESSED', trunnion: 'ACCEPTABLE' },
  },
});
const ex = normalizeTrunnionCase(DEFAULT_TRUNNION_CASE);
{
  // The tab's starting case is the workbook's example, its two arms made one: FL·300 = the workbook's FL·LL.
  const w = WB.inputs;
  assert.equal(ex.pipe.outsideDiameter, w.OD); assert.equal(ex.pipe.wall, w.tnom); assert.equal(ex.pipe.corrosionAllowance, w.c);
  assert.equal(ex.pipe.millTolerance.value, w.MTOL); assert.equal(ex.trunnion.outsideDiameter, w.od); assert.equal(ex.trunnion.wall, w.ttrun);
  assert.equal(ex.pad.width, w.W); assert.equal(ex.pad.thickness, w.tpad); assert.equal(ex.design.pressure, w.P); assert.equal(ex.design.Sh, w.Sh);
  const m = junctionMoments(kelloggInput(ex).loads, ex.trunnion.arm);
  close(m.ML, w.FL * w.LL, 'ML = the workbook\'s FL·LL'); close(m.MC, w.FC * w.LC, 'MC = FC·LC'); close(m.FA, w.FA, 'FA');
  const k = runTrunnionCase(ex).kellogg;
  assert.ok(k.ok);
  const [weld, pad] = k.places;
  for (const [mine, theirs] of [[weld, WB.results.weld], [pad, WB.results.pad]]) {
    close(mine.lineLoads.fA, theirs.fa, `${mine.id} fA`); close(mine.lineLoads.fL, theirs.fl, `${mine.id} fL`); close(mine.lineLoads.fC, theirs.fc, `${mine.id} fC`);
  }
  close(weld.T, WB.results.tmin, 'T = tnom·(1 − mill) − c');
  close(weld.t, WB.results.tmin + w.tpad, 't at the weld = T + pad');
  close(k.trunnion.S, WB.results.trunnion, 'the trunnion\'s own stress');
  close(k.trunnion.A, WB.results.TA, 'trunnion area'); close(k.trunnion.Z, WB.results.ZA, 'trunnion section modulus');
  ok('2a. line loads at both places and the trunnion stress = the workbook\'s (1e-9)');

  // b. The workbook's own conventions, written out, reproduce every one of its results.
  const Ro = w.OD / 2;
  const tmin = w.tnom * (1 - w.MTOL / 100) - w.c;
  const tb = tmin + w.tpad; // W3: the workbook bends on pipe + pad at both places
  const ri = Ro - tmin;
  const sb = (f) => (1.17 * f * Math.sqrt(Ro)) / tb ** 1.5;
  const lame = (ro) => ({ spa: (w.P * ri ** 2) / (ro ** 2 - ri ** 2), sph: (w.P * (ro ** 2 + ri ** 2)) / (ro ** 2 - ri ** 2) }); // W1
  for (const [id, r, ro] of [['weld', w.od / 2, Ro + w.tpad / 2], ['pad', w.od / 2 + w.W, Ro]]) {
    const R = WB.results[id];
    const f = circleLineLoads(r, { ML: w.FL * w.LL, MC: w.FC * w.LC, FA: w.FA });
    const fr = Math.hypot(f.fL, f.fC);
    const f1 = 1.5 * f.fA + f.fL;
    const f2 = 1.5 * (f.fC + f.fA);
    const f3 = 1.5 * (fr + f.fA); // W2
    const p = lame(ro);
    close(f1, R.f1, `${id} f1`); close(sb(f1), R.sb1, `${id} sb1`);
    close(f2, R.f2, `${id} f2`); close(sb(f2), R.sb2, `${id} sb2`);
    close(f3, R.f3, `${id} f3`); close(sb(f3), R.sb3, `${id} sb3`);
    close(p.spa, R.spa, `${id} axial pressure`); close(p.sph, R.sph, `${id} hoop pressure`);
    close(sb(f3) + p.sph, R.sbp, `${id} bending + pressure (W4: hoop only)`);
  }
  close(w.Sh * w.factor, WB.results.SA, 'the workbook\'s allowable 1.5·Sh');
  assert.equal(WB.results.weld.sbp <= WB.results.SA, true); assert.equal(WB.results.pad.sbp > WB.results.SA, true);
  ok('2b. the workbook\'s conventions (W1–W4) reproduce its 16 results and 3 verdicts');

  // c. The app is Kellogg's: SL, SC by hand at both places.
  const shape = (t) => Math.sqrt(Ro) / t ** 1.5;
  for (const place of k.places) {
    const f = place.lineLoads;
    const SL = 1.17 * (f.fL + 1.5 * f.fA) * shape(place.t) + (w.P * Ro) / (2 * tmin);
    const SC = 1.17 * (Math.hypot(f.fL, 1.5 * f.fC) + 1.5 * f.fA) * shape(place.t) + (w.P * Ro) / tmin;
    close(place.SL, SL, `${place.id} SL by hand`); close(place.SC, SC, `${place.id} SC by hand`);
  }
  close(pad.t, tmin, 'the app bends on the pipe alone at the pad\'s edge (Kellogg p. 1), not pipe + pad (W3)');
  // The stated differences (docs/PIPE-TRUNNION.md): the app's SC at the weld is above the workbook's (thin-wall pressure
  // on T); the app's bending at the pad's edge is the workbook's × (tb/tmin)^1.5 × its own fR rule.
  assert.ok(weld.SC > WB.results.weld.sbp, 'W1: thin-wall P·R/T on T is above the workbook\'s Lamé hoop');
  close((w.P * Ro) / tmin, 240.217, 'P·R/T on T', 1e-5);
  assert.ok(k.worst.ratio > 1 && !k.pass, 'the example fails Kellogg, as the workbook\'s pad edge does');
  ok('2c. the app\'s SL and SC are Kellogg\'s by hand; the differences from the workbook are the stated ones');
}

// 3. Variants.
{
  const a = pipeAllowable({ Sh: 137.93, factor: 1.5, cap: true });
  assert.equal(a.capped, true); assert.equal(a.value, KELLOGG_ALLOWABLE_CAP);
  const b = pipeAllowable({ Sh: 137.93, factor: 1.5, cap: false });
  assert.equal(b.capped, false); close(b.value, 206.895, 'no cap');
  const base = kelloggInput(ex);
  const noPressure = kelloggTrunnionCheck({ ...base, pressure: 0 });
  const withPressure = kelloggTrunnionCheck(base);
  for (const [i, p] of withPressure.places.entries()) {
    close(p.SL - noPressure.places[i].SL, (58.4 * 114.35) / (2 * p.T), `${p.id} pressure along = P·R/2T`);
    close(p.SC - noPressure.places[i].SC, (58.4 * 114.35) / p.T, `${p.id} pressure around = P·R/T`);
  }
  const thermal = kelloggTrunnionCheck({ ...base, thermal: true });
  const f = thermal.places[0].lineLoads;
  close(thermal.places[0].SC, 1.17 * (Math.hypot(f.fL, f.fC) + 1.5 * f.fA) * (Math.sqrt(114.35) / thermal.places[0].t ** 1.5) + (58.4 * 114.35) / 27.8, 'thermal: no 1.5 on fC', 1e-9);
  const noPad = kelloggTrunnionCheck({ ...base, pad: null });
  assert.equal(noPad.places.length, 1); close(noPad.places[0].t, 27.8, 'no pad: t = T', 1e-12);
  const solid = trunnionSection(100, 0);
  assert.equal(solid.solid, true); close(solid.Z, (Math.PI * 100 ** 3) / 32, 'solid Z = πD³/32');
  const torsion = kelloggTrunnionCheck({ ...base, loads: { ...base.loads, MT: 5e6 } });
  assert.deepEqual(torsion.places.map((p) => p.SC), withPressure.places.map((p) => p.SC), 'torsion is not in Kellogg');
  assert.equal(torsion.notes.length, 1, 'and the note says so');
  ok('3a. pressure terms, thermal rule, cap, no pad, solid section, torsion note');

  const refuse = (input, text) => { const r = kelloggTrunnionCheck(input); assert.equal(r.ok, false); assert.ok(r.reasons.some((x) => x.includes(text)), `${text}: ${r.reasons}`); };
  refuse({ ...base, pipe: { ...base.pipe, outsideDiameter: '' } }, 'outside diameter');
  refuse({ ...base, trunnion: { ...base.trunnion, outsideDiameter: 300 } }, 'larger than the pipe');
  refuse({ ...base, pipe: { ...base.pipe, corrosionAllowance: 40 } }, 'mill tolerance and corrosion');
  refuse({ ...base, pad: { width: 0, thickness: 10 } }, 'pad width');
  refuse({ ...base, allowable: 0 }, 'allowable');
  ok('3b. refusals in plain words');

  const src = (c) => Object.fromEntries(Object.entries(trunnionFieldStates(normalizeTrunnionCase(c))).map(([path, s]) => [path, s.state]));
  assert.equal(src(ex)['pipe.outsideDiameter'], 'example');
  const typed = src({ ...ex, pipe: { ...ex.pipe, outsideDiameter: 219.1 } });
  assert.equal(typed['pipe.outsideDiameter'], 'typed'); assert.equal(typed['pipe.wall'], 'example');
  assert.equal(src({ ...ex, loads: { ...ex.loads, MT: '' } })['loads.MT'], 'required');
  ok('3c. each input says where its value came from');
}

// 4. WRC 537 beside it: refused past β 0.5 with the calculator's reason, and the calculator's own numbers within it.
{
  const big = runTrunnionCase(ex);
  assert.equal(big.wrc.ok, false);
  assert.ok(big.wrc.reasons.some((r) => r.text.includes('β')), 'the example (β 0.75) is refused on β');
  close(big.size.beta, (0.875 * 168.275) / 2 / ((228.7 - 32.2) / 2), 'β = 0.875·ro/Rm on the corroded wall (mill tolerance kept, as WRC 537\'s calculator)', 1e-12);
  const small = runTrunnionCase({ ...ex, pipe: { outsideDiameter: 323.85, wall: 10.31, corrosionAllowance: 0, millTolerance: { value: 0, unit: '%' } }, trunnion: { outsideDiameter: 114.3, wall: 6.02, arm: 300 }, design: { ...ex.design, pressure: 2 } });
  assert.equal(small.wrc.ok, true, 'a 4 in trunnion on a 12 in pipe is in WRC 537\'s range');
  assert.ok(small.wrc.governing.stressIntensity > 0);
  ok('4. WRC 537 beside it: refused past β 0.5 with its reason, calculated within it');
}

console.log(`wrc-pipe-trunnion-kellogg-check: ${checks} checks passed`);
