#!/usr/bin/env node
/**
 * The LAFEA result view draws its contour colours (ADV/FEA-73): the app gives the workbench three.js, and a colour scale says what the colours are.
 *  C1. What the renderer and the picker ask of three.js is in the namespace the app gives them, all of it from three.js itself; both places that start the app's workbench give it.
 *  C2. The scale: the field in words, its unit, its lowest and highest value, and at every stop the colour the mesh is drawn with there.
 *  C3. Mounted: one scale beside a drawn result, still one after a selection, none on a view that is blocked.
 *  C5. The coloured mesh lies under the drawing: the canvas takes the place and size of an unseen frame in the drawing, wherever the page puts it; the drawing fills the view, and the mesh lines are in it.
 *  C4. A browser without WebGL: the view says so and keeps the drawing; it does not stop the workbench.
 *  C6. The app's own example, built, meshed, solved and studied as the page does it, reaches the view as a drawn result; its source has two elements.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as three from 'three';
import { LAFEA_THREE } from '../src/lafea-app/three-namespace.js';
import { buildLafeaExample, lafeaExampleConvergenceRequest, lafeaExampleMeshProfile } from '../src/app/lafea/lafea-example.js';
import { createLafeaDiagnosticDisplay, createLafeaDiagnosticSafeVertexColors } from '../src/workspace/lafea-canvas/diagnostic-field-display.js';
import { layResultCanvasUnderDrawing } from '../src/workspace/lafea-canvas/result-canvas-place.js';
import { renderLafeaRetainedMeshOverlay } from '../src/workspace/lafea-canvas/retained-mesh-overlay.js';
import { resultColourScale } from '../src/workspace/lafea-canvas/result-colour-scale.js';
import { mountLafeaLiveWorkbenchViewport } from '../src/workspace/lafea-live-workbench-viewport.js';
import { LafeaWorkbenchController } from '../src/workspace/lafea-workbench-controller.js';
import { lafeaWorkbenchDisplayRenderPacket } from '../src/workspace/lafea-workbench-render-evidence.js';
import { FakeDocument, fakeThree, u4gCurrentBinding, u4gDocument, u4gQualifiedLifecycle, u4gRenderPacket } from './lafea-u4g-fixtures.mjs';

let checks = 0;
const ok = (name) => { checks += 1; console.log(`PASS ${name}`); };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

{
  const asked = new Set(['three-mesh-renderer-v2.js', 'three-primitive-picker.js'].flatMap((f) => [...read(`src/workspace/lafea-canvas/${f}`).matchAll(/THREE\??\.([A-Z][A-Za-z0-9]*)/gu)].map((m) => m[1])));
  assert.ok(asked.size >= 10); for (const name of asked) assert.ok(name in LAFEA_THREE, `C1 ${name}`);
  for (const [name, part] of Object.entries(LAFEA_THREE)) assert.equal(part, three[name], `C1 ${name} is three.js's own`);
  assert.match(read('src/lafea-app/main.js'), /new LafeaStandaloneController\(root, \{ THREE: LAFEA_THREE \}\)/u, 'C1 lafea.html');
  const view = read('src/app/lafea/lafea-view.js'); assert.equal(view.match(/new LafeaStandaloneController\(/gu).length, view.match(/THREE: LAFEA_THREE/gu).length, 'C1 the LAFEA tab, every time it starts the workbench');
  ok('C1 the app gives the workbench the parts of three.js it draws with');
}
const packet = u4gRenderPacket(7);
{
  const field = { fieldId: 'DISPLACEMENT_MAGNITUDE/LC1', units: 'mm', bounds: { minimum: 0, maximum: 0.4 }, colorMapId: packet.field.colorMapId };
  const scale = resultColourScale(field); assert.equal(scale.title, 'Displacement, load case LC1'); assert.equal(scale.unit, 'mm');
  assert.deepEqual(scale.ticks.map((t) => [t.share, t.text]), [[0, '0'], [0.25, '0.1'], [0.5, '0.2'], [0.75, '0.3'], [1, '0.4']]);
  // The mesh's own colours at the same values.
  const n = scale.stops.length; const made = { ...packet, fieldValues: new Float32Array(n).map((_, i) => (0.4 * i) / (n - 1)), qualityFlags: new Uint8Array(n), field: { ...packet.field, bounds: { ...packet.field.bounds, minimum: 0, maximum: 0.4 } } };
  const mesh = createLafeaDiagnosticSafeVertexColors(made, createLafeaDiagnosticDisplay(made));
  scale.stops.forEach((stop, i) => stop.match(/\d+/gu).map(Number).forEach((v, k) => assert.ok(Math.abs(v - 255 * mesh[3 * i + k]) <= 0.6, `C2 stop ${i}: ${stop}`)));
  assert.ok(new Set(scale.stops).size > 15, 'C2 the colours differ'); assert.equal(resultColourScale({ ...field, bounds: { minimum: 2, maximum: 2 } }).ticks.length, 1, 'C2 one value where the field is flat');
  ok('C2 the scale has the field, its unit, its range and the mesh\'s own colours');
}
const SCALE = '[data-role="lafea-result-colour-scale"]';
const mount = (THREE) => {
  const root = new FakeDocument().createElement('div');
  const input = { stageId: 'LAFEA.3', document: u4gDocument(), lifecycle: u4gQualifiedLifecycle(), lifecycleBinding: u4gCurrentBinding(), sceneRevision: 7, selection: null, cssWidth: 760, cssHeight: 440, devicePixelRatio: 1, renderPacket: packet, THREE };
  return { root, view: mountLafeaLiveWorkbenchViewport(root, input) };
};
{
  const { root, view } = mount(fakeThree(true)); assert.equal(view.getState().status, 'READY'); assert.equal(root.querySelectorAll(SCALE).length, 1);
  view.selectSource('N2'); view.refresh(); assert.equal(root.querySelectorAll(SCALE).length, 1, 'C3 still one'); view.destroy();
  const none = mount(null); assert.equal(none.view.getState().status, 'BLOCKED'); assert.equal(none.root.querySelectorAll(SCALE).length, 0, 'C3 none without colours');
  ok('C3 one scale beside a drawn result, none on a blocked view');
}
{
  const THREE = { ...fakeThree(true), WebGLRenderer: class { constructor() { throw new Error('Error creating WebGL context.'); } } };
  let shown = null; assert.doesNotThrow(() => { shown = mount(THREE); }, 'C4 the workbench goes on'); const { root, view } = shown; const state = view.getState();
  assert.deepEqual([state.status, state.renderer, state.blockingReasons], ['BLOCKED', 'SVG', ['LAFEA_HYBRID_RESULT_WEBGL_UNAVAILABLE']]); assert.equal(root.querySelectorAll(SCALE).length, 0);
  ok('C4 without WebGL the view says so and keeps the drawing');
}
{
  const canvas = { style: {} }; const rect = (left, top, width, height) => ({ getBoundingClientRect: () => ({ left, top, width, height }) });
  const root = { ...rect(100, 50, 900, 440), clientLeft: 1, clientTop: 1, querySelector: (what) => (what === '[data-role="lafea-drawing-frame"]' ? rect(121, 61, 1140, 660) : null) };
  assert.equal(layResultCanvasUnderDrawing(root, canvas), true); assert.deepEqual(canvas.style, { inset: 'auto', left: '20px', top: '10px', width: '1140px', height: '660px' }, 'C5');
  for (const none of [{ querySelector: () => null }, { ...root, querySelector: () => rect(0, 0, 0, 0) }]) assert.equal(layResultCanvasUnderDrawing(none, canvas), false); assert.equal(layResultCanvasUnderDrawing(root, null), false);
  const { root: shown, view } = mount(fakeThree(true)); const frames = () => shown.querySelectorAll('[data-role="lafea-drawing-frame"]'); assert.equal(frames().length, 1, 'C5 one frame in the drawing');
  assert.deepEqual(['x', 'y', 'width', 'height', 'fill'].map((name) => frames()[0].getAttribute(name)), ['0', '0', '760', '440', 'none']); view.selectSource('N2'); assert.equal(frames().length, 1, 'C5 still one');
  const layer = shown.querySelector('[data-layer="engineering-overlay"]'); assert.deepEqual([layer.style.width, layer.style.height], ['100%', '100%'], 'C5 the SVG around the drawing is as large as the view'); view.destroy();
  // The mesh and the glyphs go into the drawing itself, so that they are scaled with it: beside it, in the SVG around it, they are not.
  const documentRef = new FakeDocument(); const [around, drawing] = ['svg', 'svg'].map((tag) => documentRef.createElement(tag)); const find = (inner) => (what) => (what === 'svg' ? inner : null);
  around.querySelector = find(drawing); drawing.querySelector = find(null); const nodes = [[0, 0], [1, 0], [1, 1]].map(([x, y], i) => ({ nodeId: `n${i}`, x, y }));
  const add = (target) => renderLafeaRetainedMeshOverlay({ target, evidence: { mesh: { nodes, elements: [{ elementId: 'e', elementType: 'T3', nodeIds: ['n0', 'n1', 'n2'] }] } }, viewport: { cssWidth: 760, cssHeight: 440, worldBounds: { minimum: { x: 0, y: 0 }, maximum: { x: 1, y: 1 } } } });
  for (const target of [{ querySelector: find(around) }, around]) { drawing.replaceChildren(); add(target); assert.deepEqual([around.children.length, drawing.children.length], [0, 1], 'C5 the mesh is in the drawing'); }
  ok('C5 the coloured mesh lies under the drawing');
}
{
  // The app's own example, from its source to the drawn result, with the page left out: the viewport is mounted here on what the workbench holds.
  const built = buildLafeaExample(); const controller = new LafeaWorkbenchController(new FakeDocument().createElement('main'), { THREE: fakeThree(true), initialStage: 'LAFEA.3', initialDocument: built.source, initialSourceHash: built.authority.sourceHash });
  const stage = () => controller.getState().stages['LAFEA.3']; let revision = null;
  controller.view.render = () => { const s = stage(); revision = controller.view.nextSceneRevision('LAFEA.3', s.document, s.lifecycle, s.lifecycleBinding); controller.view.activeViewport = { scene: { sourceSemanticHash: 'none' }, getState: () => ({ stageId: 'LAFEA.3', sceneRevision: revision }), destroy() {} }; };
  if (controller.benchmarkPanel) controller.benchmarkPanel.render = () => {};
  controller.init(); controller.store.activateDomainFirstProfile(); controller.store.registerAnalysisDomain(built.domain); controller.store.registerAnalysisGeometryEvidence(built.geometryEvidence);
  controller.bindAnalysisMeshProfile(lafeaExampleMeshProfile()); controller.generateAnalysisMesh(); controller.store.prepareContinuumForRun(); controller.run();
  assert.equal(controller.runContinuumConvergenceStudy(lafeaExampleConvergenceRequest()).status, 'CURRENT_PASS');
  const drawn = lafeaWorkbenchDisplayRenderPacket(controller, 'LAFEA.3'); assert.ok(drawn, 'C6 the example\'s result reaches the view'); assert.deepEqual([...new Set(drawn.pickMap.entries.map((e) => e.sourceEntityId))].sort(), ['E1', 'E2']);
  const s = stage(); const root = new FakeDocument().createElement('div');
  const view = mountLafeaLiveWorkbenchViewport(root, { stageId: 'LAFEA.3', document: s.document, lifecycle: s.lifecycle, lifecycleBinding: s.lifecycleBinding, sceneRevision: revision, renderPacket: drawn, selection: null, THREE: fakeThree(true), cssWidth: 760, cssHeight: 440, devicePixelRatio: 1, retainedMeshEvidence: s.retainedAnalysisMeshEvidenceV2 });
  assert.deepEqual([view.getState().status, view.getState().renderer], ['READY', 'THREE_WEBGL']); assert.equal(root.querySelectorAll(SCALE).length, 1);
  ok('C6 the app\'s own example is drawn in colours once it is solved');
}
console.log(`lafea-result-colours-check: ${checks} pass`);
