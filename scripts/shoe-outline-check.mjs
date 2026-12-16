/**
 * Decision 25, batch 2a (SHOE-B2-AC1): the weld outline's line properties against closed forms.
 *
 *  1. One line: I across it = L³/12, none along it; its centroid is its middle.
 *  2. A rectangle of lines b (along the pipe) × d (around it): I_L = b³/6 + d·b²/2, so I_L / c_L = b²/3 + b·d, the
 *     published weld-line section modulus (Blodgett) that the workbook uses for the pad's edge.
 *  3. A sloping segment: the exact integral equals a fine numerical one; moving an outline changes nothing; turning it
 *     by 90° swaps I_L and I_C.
 *  4. The eleven arrangements A–K: each equals its hand formula from its own geometry (L1 web length, L2 gusset
 *     length), written out below independently of the engine.
 *  5. Line loads: f = M·c / I, W / length; a moment across a lone line is refused with a reason.
 *  6. Plate problems are named; the input is never changed.
 */
import assert from 'node:assert/strict';
import { lineLoads, outlineProperties } from '../src/app/shoe/weld-outline.js';
import { SHOE_TYPES, plateProblems, plateSegments, shoeOutline, shoePreset } from '../src/app/shoe/shoe-model.js';

const close = (a, b, what, rel = 1e-12) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
const seg = (x1, y1, x2, y2) => ({ x1, y1, x2, y2 });

// 1. One line.
{
  const o = outlineProperties([seg(-40, 7, 260, 7)]);
  close(o.length, 300, 'length'); close(o.xBar, 110, 'x̄'); close(o.yBar, 7, 'ȳ');
  close(o.IL, 300 ** 3 / 12, 'I across a line'); close(o.IC, 0, 'I along a line'); close(o.cL, 150, 'c'); close(o.cC, 0, 'c along');
}
// 2. A rectangle of lines: the published section modulus.
for (const [b, d] of [[350, 1290], [350, 295], [200, 200], [80, 600]]) {
  const o = outlineProperties([seg(0, 0, b, 0), seg(0, d, b, d), seg(0, 0, 0, d), seg(b, 0, b, d)]);
  close(o.IL, b ** 3 / 6 + d * b ** 2 / 2, `rectangle ${b}×${d}: I_L`);
  close(o.IL / o.cL, b ** 2 / 3 + b * d, `rectangle ${b}×${d}: section modulus b²/3 + b·d`);
  close(o.IC / o.cC, d ** 2 / 3 + b * d, `rectangle ${b}×${d}: the other way`);
}
// 3. A sloping segment, moving and turning.
{
  const s = seg(10, -20, 130, 70);
  const o = outlineProperties([s, seg(0, 0, 0, 50)]);
  const n = 200000;
  let IL = 0; let IC = 0;
  for (const p of [s, seg(0, 0, 0, 50)]) {
    const l = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
    for (let i = 0; i < n; i += 1) {
      const u = (i + 0.5) / n;
      IL += (l / n) * (p.x1 + u * (p.x2 - p.x1) - o.xBar) ** 2;
      IC += (l / n) * (p.y1 + u * (p.y2 - p.y1) - o.yBar) ** 2;
    }
  }
  close(o.IL, IL, 'sloping: I_L exact vs numerical', 1e-8); close(o.IC, IC, 'sloping: I_C exact vs numerical', 1e-8);
  const moved = outlineProperties([s, seg(0, 0, 0, 50)].map((p) => seg(p.x1 + 999, p.y1 - 321, p.x2 + 999, p.y2 - 321)));
  close(moved.IL, o.IL, 'moved: I_L'); close(moved.IC, o.IC, 'moved: I_C'); close(moved.cL, o.cL, 'moved: c_L');
  const turned = outlineProperties([s, seg(0, 0, 0, 50)].map((p) => seg(p.y1, -p.x1, p.y2, -p.x2)));
  close(turned.IL, o.IC, 'turned: I_L becomes I_C'); close(turned.IC, o.IL, 'turned: I_C becomes I_L');
}
// 4. The eleven arrangements, by hand from each geometry.
for (const [L1, L2, t] of [[300, 110, 8], [300, 620, 16], [250, 80, 6.4]]) {
  const p = (type) => shoeOutline(shoePreset(type, { webLength: L1, gussetLength: L2, thickness: t }));
  const T = (xBar) => ({ cL: Math.max(xBar, L1 - xBar), IL: (xBar ** 3 + (L1 - xBar) ** 3) / 3 });
  const hand = {
    A: { length: 2 * L1, IL: 2 * L1 ** 3 / 12, IC: 2 * L1 * (t / 2) ** 2, cL: L1 / 2, cC: t / 2 },
    B: (() => { const x = (L1 ** 2 / 2 + L2 * L1) / (L1 + L2); const y = (L2 ** 2 / 2 + L1 * L2) / (L1 + L2);
      return { length: L1 + L2, IL: T(x).IL + L2 * (L1 - x) ** 2, cL: T(x).cL, IC: (y ** 3 + (L2 - y) ** 3) / 3 + L1 * (L2 - y) ** 2, cC: Math.max(y, L2 - y) }; })(),
    C: (() => { const x = (L1 ** 2 / 2 + L2 * L1) / (L1 + L2);
      return { length: L1 + L2, IL: T(x).IL + L2 * (L1 - x) ** 2, cL: T(x).cL, IC: L2 ** 3 / 12, cC: L2 / 2 }; })(),
    D: (() => { const y = (L2 ** 2 + L1 * L2) / (2 * L2 + L1);
      return { length: L1 + 2 * L2, IL: L1 ** 3 / 12 + L2 * L1 ** 2 / 2, cL: L1 / 2, IC: 2 * (y ** 3 + (L2 - y) ** 3) / 3 + L1 * (L2 - y) ** 2, cC: Math.max(y, L2 - y) }; })(),
    E: { length: L1 + 2 * L2, IL: L1 ** 3 / 12 + L2 * L1 ** 2 / 2, cL: L1 / 2, IC: L2 ** 3 / 6, cC: L2 / 2 },
    F: { length: 3 * L1 + L2, IL: 3 * L1 ** 3 / 12, cL: L1 / 2, IC: 2 * L1 * (L2 / 2) ** 2 + L2 ** 3 / 12, cC: L2 / 2 },
    G: { length: 2 * L1 + 2 * L2, IL: L1 ** 3 / 6 + L2 * L1 ** 2 / 2, cL: L1 / 2, IC: L2 ** 3 / 6 + L1 * L2 ** 2 / 2, cC: L2 / 2 },
    H: { length: 2 * L1 + 3 * L2, IL: L1 ** 3 / 6 + L2 * L1 ** 2 / 2, cL: L1 / 2, IC: L2 ** 3 / 4 + L1 * L2 ** 2 / 2, cC: L2 / 2 },
    I: { length: L1 + L2, IL: L1 ** 3 / 12, cL: L1 / 2, IC: L2 ** 3 / 12, cC: L2 / 2 },
    J: { length: 4 * L1 + L2, IL: 4 * L1 ** 3 / 12, cL: L1 / 2, IC: L1 * L2 ** 2 * (2 * (1 / 2) ** 2 + 2 * (1 / 6) ** 2) + L2 ** 3 / 12, cC: L2 / 2 },
    K: (() => { const x = (L1 ** 2 + L2 * L1) / (2 * L1 + L2);
      return { length: 2 * L1 + L2, IL: 2 * T(x).IL + L2 * (L1 - x) ** 2, cL: T(x).cL, IC: L2 ** 3 / 12, cC: L2 / 2 }; })(),
  };
  assert.deepEqual(Object.keys(hand).sort(), Object.keys(SHOE_TYPES).sort(), 'every arrangement has a hand formula');
  for (const [type, h] of Object.entries(hand)) {
    const o = p(type);
    for (const k of ['length', 'IL', 'IC', 'cL', 'cC']) close(o[k], h[k], `type ${type} (L1 ${L1}, L2 ${L2}): ${k}`, 1e-11);
  }
}
// 5. Line loads.
{
  const o = shoeOutline(shoePreset('E', { webLength: 300, gussetLength: 110 }));
  const f = lineLoads(o, { ML: 3.48e6, MC: -1.2e6, W: 29400 });
  assert.equal(f.ok, true);
  close(f.fL, 3.48e6 * o.cL / o.IL, 'fL'); close(f.fC, 1.2e6 * o.cC / o.IC, 'fC uses |MC|'); close(f.fA, 29400 / o.length, 'fA');
  const lone = outlineProperties([seg(0, 0, 300, 0)]);
  const r = lineLoads(lone, { MC: 1e6 });
  assert.equal(r.ok, false); assert.match(r.reasons[0], /no width around the pipe/u);
  assert.equal(lineLoads(lone, { ML: 1e6, W: 100 }).ok, true, 'a lone line still carries ML and W');
  assert.throws(() => outlineProperties([]), /no weld line/u);
}
// 6. Problems, and nothing changed.
{
  assert.deepEqual(plateProblems(shoePreset('H', { webLength: 300, gussetLength: 110 })), []);
  assert.match(plateProblems([]).join(' '), /at least one/u);
  const bad = shoePreset('E', { webLength: 300, gussetLength: 110 });
  bad[1].length = 0; bad[2] = { ...bad[0] };
  const text = plateProblems(bad).join(' ');
  assert.match(text, /Gusset 2: its length must be more than 0/u); assert.match(text, /lies exactly on another plate/u);
  const plates = shoePreset('D', { webLength: 300, gussetLength: 110 });
  const before = JSON.stringify(plates);
  plateSegments(plates); shoeOutline(plates);
  assert.equal(JSON.stringify(plates), before);
}
console.log('PASS shoe-outline: one line, the rectangle section modulus b²/3 + b·d, exact sloping integral, moving and turning, all 11 arrangements against their hand formulas, line loads and refusals, plate problems');
