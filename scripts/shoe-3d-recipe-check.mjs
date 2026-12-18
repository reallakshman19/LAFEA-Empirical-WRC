/**
 * Decision 25, batch 5a (SHOE-B5-AC1, the recipe half): a pipe shoe in the 3D modeller is the Pipe shoe tab's shoe.
 * Runs everywhere, CI included (the modeller's analytic evaluator; the solid kernel itself runs in the browser test
 * e2e/shoe-3d.spec.js).
 *
 *  1. Every arrangement A–K, with and without a pad, on a 10" pipe: one plate body per plate of the calculator's shoe,
 *     each exactly its footprint (length × thickness, a web along the pipe, a gusset around it) and the shoe's height
 *     plus the overlap; each at its own plan position, the shoe then moved so its footprint is centred at the placement; the plates joined, placed,
 *     trimmed and (with a pad) cut where the pad is; the model evaluates with no diagnostic.
 *  2. The overlap is the most the pipe falls away under the footprint plus 1 mm; the pad's flat width is the chord of
 *     its arc, so the wrapped band covers the calculator's width.
 *  3. The shoe from the Pipe shoe tab (modellerShoe) is the calculator's: its plates are shoePlates(), its pad the
 *     case's pad, its pipe the case's pipe.
 *  4. Refusals, each in plain words: a pipe of another size, no straight pipe, no plates, a pad as thick as the shoe,
 *     a station off the pipe, a shoe running past the pipe's end, a prefix in use; and the recipe changes no feature it did not create.
 */
import assert from 'node:assert/strict';
import { createDocument, createEvaluator } from '../src/app/modeller/document.js';
import { operations } from '../src/app/modeller/analytic-operations.js';
import { buildAssembly } from '../src/app/modeller/assembly-recipes.js';
import { pipeShoeAssembly, plateFootprint, sag } from '../src/app/modeller/pipe-shoe-recipe.js';
import { modellerShoe } from '../src/app/modeller/pipe-shoe-source.js';
import { DEFAULT_SHOE_CASE, normalizeShoeCase, shoePlates } from '../src/app/shoe/shoe-case.js';
import { SHOE_TYPES } from '../src/app/shoe/shoe-model.js';

const close = (a, b, what, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
const R = 323.85 / 2;
const hostFeatures = (outer = R) => [
  { id: 'pipe-section', op: 'annulus', params: { outerRadius: outer, thickness: 10.31 }, inputs: [] },
  { id: 'pipe-path', op: 'line-path', params: { length: 2000 }, inputs: [] },
  { id: 'pipe', op: 'sweep-annulus', params: {}, inputs: ['pipe-section', 'pipe-path'] },
];
const engine = createEvaluator(operations);
const evaluate = (features) => engine.evaluate(createDocument(features, 0));

// 1–3. Every arrangement, with and without a pad.
let built = 0;
for (const type of Object.keys(SHOE_TYPES)) {
  for (const padOn of [true, false]) {
    const c = normalizeShoeCase({ ...DEFAULT_SHOE_CASE, pipe: { ...DEFAULT_SHOE_CASE.pipe, outsideDiameter: 323.85 },
      pad: { ...DEFAULT_SHOE_CASE.pad, on: padOn, length: 500, width: 300, thickness: 10 },
      shoe: { ...DEFAULT_SHOE_CASE.shoe, type, webLength: 300, gussetLength: 150, plateThickness: 12, height: 200, plates: null } });
    const shoe = modellerShoe(c);
    const plates = shoePlates(c.shoe);
    assert.equal(shoe.plates.length, plates.length, `${type}: one plate each`);
    plates.forEach((p, i) => assert.deepEqual(shoe.plates[i], { kind: p.kind, x: p.x, y: p.y, length: p.length, thickness: p.thickness }, `${type}: plate ${i + 1} is the calculator's`));
    assert.equal(shoe.outsideDiameter, 323.85); assert.equal(shoe.height, 200);
    assert.deepEqual(shoe.pad, padOn ? { length: 500, width: 300, thickness: 10 } : null, `${type}: the pad is the case's`);

    const host = hostFeatures();
    const values = evaluate(host).values;
    let r;
    try { r = buildAssembly({ kind: 'pipe-shoe', host: 'pipe', prefix: 'S', station: 0.5, azimuth: 180, shoe }, host, values); } catch (error) { assert.fail(`${type}: the modeller offers the pipe-shoe recipe: ${error.message}`); }
    const byId = new Map(r.features.map((f) => [f.id, f]));
    // The footprint, its middle, and the overlap.
    const f = plates.map(plateFootprint);
    const x0 = Math.min(...f.map((b) => b.x0)); const x1 = Math.max(...f.map((b) => b.x1));
    const y0 = Math.min(...f.map((b) => b.y0)); const y1 = Math.max(...f.map((b) => b.y1));
    const xc = (x0 + x1) / 2; const yc = (y0 + y1) / 2;
    const overlap = R - Math.sqrt(R * R - Math.max(yc - y0, y1 - yc) ** 2) + 1;
    close(r.overlap, overlap, `${type}: the overlap`);
    plates.forEach((p, i) => {
      const body = byId.get(`S-plate-${i + 1}`);
      const pts = JSON.parse(body.params.points);
      const along = Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0]));
      const around = Math.max(...pts.map((q) => q[1])) - Math.min(...pts.map((q) => q[1]));
      const [wantAlong, wantAround] = p.kind === 'web' ? [p.length, p.thickness] : [p.thickness, p.length];
      close(along, wantAlong, `${type} plate ${i + 1}: along`); close(around, wantAround, `${type} plate ${i + 1}: around`);
      close(body.params.depth, 200 + overlap, `${type} plate ${i + 1}: the shoe's height plus the overlap`);
      const at = byId.get(`S-plate-${i + 1}-at`);
      assert.deepEqual(at.inputs, [`S-plate-${i + 1}`]);
      assert.deepEqual(at.params, { dx: p.x, dy: p.y, dz: 0 }, `${type} plate ${i + 1}: at its own plan position`);
    });
    assert.deepEqual(r.plates, plates.map((_, i) => `S-plate-${i + 1}-at`));
    const centred = byId.get('S-centred');
    close(centred.params.dx, -xc, `${type}: the footprint centred along`); close(centred.params.dy, -yc, `${type}: and around`); assert.equal(centred.params.dz, 0);
    assert.deepEqual(byId.get('S-placed').inputs, ['S-centred', 'pipe'], `${type}: the centred shoe is placed`);
    const placed = byId.get('S-placed');
    assert.deepEqual(placed.params, { station: 0.5, azimuth: 180, offset: -overlap, inclination: 0, roll: 0 }, `${type}: placed underneath, the overlap inside`);
    assert.equal(byId.get('S-attachment').op, 'trim-exterior');
    // The weld (5c2): a fillet of the shoe's weld leg, the plates' trim to the pipe.
    const weld = byId.get('S-weld');
    assert.deepEqual(weld && { op: weld.op, params: weld.params, inputs: weld.inputs }, { op: 'weld-interface', params: { intent: 'external', weldType: 'fillet', size: shoe.weldLeg, tolerance: 0.001 }, inputs: ['S-attachment', 'pipe'] }, `${type}: the weld, a fillet of the weld leg`);
    assert.equal(r.weld, 'S-weld');
    if (padOn) {
      const chord = 2 * R * Math.sin(300 / (2 * R));
      const pf = JSON.parse(byId.get('S-pad-footprint').params.points);
      close(Math.max(...pf.map((q) => q[0])) * 2, 500, `${type}: pad length`); close(Math.max(...pf.map((q) => q[1])) * 2, chord, `${type}: pad width is the chord of its arc`);
      close(byId.get('S-pad-position').params.offset, -(sag(R, chord / 2) + 1), `${type}: pad overlap`);
      assert.deepEqual(byId.get('S-reinforcement').params, { bandThickness: 10 });
      assert.equal(r.pad, 'S-reinforcement');
      assert.deepEqual(byId.get('S-on-pad')?.inputs, ['S-attachment', 'S-pad-cut'], `${type}: the plates stand on the pad`);
      assert.deepEqual(byId.get('S-pad-cut').params, { bandThickness: 10 }, `${type}: cut by a band as thick as the pad`);
      const cut = JSON.parse(byId.get('S-pad-cut-footprint').params.points);
      close(Math.max(...cut.map((q) => q[0])) * 2, x1 - x0 + 2, `${type}: the cut covers the plates along`);
      close(Math.max(...cut.map((q) => q[1])) * 2, 2 * Math.max(yc - y0, y1 - yc) + 2, `${type}: and around`);
      assert.ok(!r.features.some((x) => x.inputs.includes('S-reinforcement')), `${type}: the pad is used by nothing, so it stays a body of its own`);
      assert.equal(r.attachment, 'S-on-pad');
    } else {
      assert.equal(r.pad, null); assert.equal(r.attachment, 'S-attachment');
      assert.ok(![...byId.keys()].some((id) => id.includes('pad')), `${type}: no pad features without a pad`);
    }
    const all = [...host, ...r.features];
    const e = evaluate(all);
    assert.deepEqual([...e.diagnostics], [], `${type} pad ${padOn}: evaluates cleanly`);
    for (const id of r.features.map((x) => x.id)) assert.ok(e.values.has(id), `${type}: ${id} evaluates`);
    assert.deepEqual(r.updates, [], 'no feature it did not create is changed');
    built += 1;
  }
}

// 4. Refusals.
{
  const host = hostFeatures();
  const values = evaluate(host).values;
  const good = modellerShoe(DEFAULT_SHOE_CASE);
  const spec = { kind: 'pipe-shoe', host: 'pipe', prefix: 'S', station: 0.5, azimuth: 180, shoe: { ...good, outsideDiameter: 2 * R } };
  const refuse = (s, re, what, h = host, v = values) => assert.throws(() => pipeShoeAssembly(s, h, v), re, what);
  refuse({ ...spec, shoe: { ...spec.shoe, outsideDiameter: 219.1 } }, /host pipe's outside diameter is 323\.9 mm, the shoe's pipe 219\.1 mm/u, 'a pipe of another size');
  refuse({ ...spec, shoe: { ...spec.shoe, plates: [] } }, /no plates/u, 'no plates');
  refuse({ ...spec, shoe: { ...spec.shoe, pad: { length: 400, width: 300, thickness: 500 } } }, /as thick as the shoe is tall/u, 'a pad as thick as the shoe');
  refuse({ ...spec, station: 1.5 }, /station is from 0/u, 'off the pipe');
  refuse({ ...spec, station: 0.02 }, /would run past the end of the 2000 mm pipe at station 0\.02/u, 'past the end of the pipe');
  refuse({ ...spec, prefix: ' ' }, /prefix/u, 'no prefix');
  refuse({ ...spec, shoe: { ...spec.shoe, height: 0 } }, /height must be more than 0/u, 'no height');
  refuse({ ...spec, shoe: { ...spec.shoe, pad: { length: 50, width: 300, thickness: 10 } } }, /reach past the pad \(50 × 300 mm\)/u, 'a pad smaller than the shoe');
  const elbow = [
    { id: 'e-s', op: 'annulus', params: { outerRadius: R, thickness: 10 }, inputs: [] },
    { id: 'e-p', op: 'arc-path', params: { radius: 500, angle: 90 }, inputs: [] },
    { id: 'pipe', op: 'sweep-annulus', params: {}, inputs: ['e-s', 'e-p'] },
  ];
  refuse(spec, /straight pipe/u, 'an elbow host', elbow, evaluate(elbow).values);
  const first = pipeShoeAssembly(spec, host, values);
  refuse(spec, /already exists: S-plate-1/u, 'a prefix in use', [...host, ...first.features], values);
}
console.log(`PASS shoe-3d-recipe: ${built} shoes (arrangements A–K, with and without a pad) built as the calculator's plates, footprint, height, overlap, pad and weld, each evaluating cleanly; refusals in plain words`);
