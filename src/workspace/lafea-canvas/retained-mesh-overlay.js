/** Read-only SVG overlays for canonical retained analysis-mesh evidence. */
import { lafeaRetainedMeshDisplayBoundary } from './retained-mesh-display-topology.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The drawing to add to: in a view it is an SVG inside the view's own SVG, scaled to fit, and what is added must be scaled with it. */
function drawingIn(target) {
  const svg = target?.querySelector?.('svg');
  return svg?.querySelector?.('svg') ?? svg;
}

export function renderLafeaRetainedMeshOverlay(input) {
  const svg = drawingIn(input?.target);
  if (!svg || !input.evidence || !input.viewport) return null;
  const mesh = input.evidence.mesh;
  if (!Array.isArray(mesh?.nodes) || !Array.isArray(mesh?.elements)) throw new TypeError('LAFEA_RETAINED_MESH_OVERLAY_EVIDENCE_INVALID');
  const transform = viewportTransform(input.viewport);
  const nodeMap = new Map(mesh.nodes.map((node) => [node.nodeId, node]));
  const warning = new Set(input.evidence.quality?.warningElementIds ?? []);
  const blocking = new Set(input.evidence.quality?.blockingElementIds ?? []);
  const focused = input.focusedElementId == null ? null : String(input.focusedElementId);
  svg.querySelector?.('[data-role="lafea-retained-mesh-overlay"]')?.remove();
  const group = svg.ownerDocument.createElementNS(SVG_NS, 'g');
  group.setAttribute('class', 'lafea-retained-mesh'); group.dataset.role = 'lafea-retained-mesh-overlay';
  group.dataset.custodyState = input.custodyState ?? 'UNKNOWN'; group.setAttribute('aria-label', 'Retained authorized analysis mesh');
  group.setAttribute('role', 'group');
  // One Tab stop for the whole mesh (roving tabindex): a fine mesh would otherwise need thousands of
  // Tab presses to get past. Arrow keys move between elements, Home/End jump to the first/last one.
  const tabStopId = mesh.elements.some((element) => String(element.elementId) === focused)
    ? focused : String(mesh.elements[0]?.elementId ?? '');
  for (const element of mesh.elements) {
    const boundary = lafeaRetainedMeshDisplayBoundary(element, nodeMap);
    const shape = createBoundaryShape(svg.ownerDocument, boundary, transform);
    const id = String(element.elementId), classes = ['lafea-retained-mesh__element'];
    if (warning.has(element.elementId)) classes.push('lafea-retained-mesh__element--warning');
    if (blocking.has(element.elementId)) classes.push('lafea-retained-mesh__element--block');
    if (id === focused) classes.push('lafea-retained-mesh__element--focused');
    shape.setAttribute('class', classes.join(' ')); shape.dataset.meshElementId = id;
    shape.dataset.meshElementType = element.elementType ?? '';
    shape.setAttribute('tabindex', id === tabStopId ? '0' : '-1'); shape.setAttribute('role', 'button'); shape.setAttribute('aria-label', `Analysis mesh element ${id}`);
    const focus = () => input.onFocusElement?.(element.elementId);
    shape.addEventListener('click', (event) => { event.stopPropagation(); focus(); });
    shape.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); focus(); return; }
      const next = meshKeyTarget(group, shape, event.key);
      if (!next) return;
      event.preventDefault();
      moveMeshTabStop(group, next);
      next.focus?.({ preventScroll: true });
    });
    group.append(shape);
  }
  svg.append(group); return group;
}

const MESH_KEY_STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** The element a navigation key moves to, or null for other keys. */
function meshKeyTarget(group, shape, key) {
  const shapes = [...group.querySelectorAll('[data-mesh-element-id]')];
  if (key === 'Home') return shapes[0] ?? null;
  if (key === 'End') return shapes.at(-1) ?? null;
  const step = MESH_KEY_STEP[key];
  if (!step) return null;
  const index = shapes.indexOf(shape);
  return shapes[Math.min(shapes.length - 1, Math.max(0, index + step))] ?? null;
}

function moveMeshTabStop(group, target) {
  group.querySelectorAll('[data-mesh-element-id]').forEach((node) => node.setAttribute('tabindex', node === target ? '0' : '-1'));
}

export function renderLafeaBcLoadGlyphOverlay(input) {
  const svg = drawingIn(input?.target), projection = input?.projection, mesh = input?.evidence?.mesh;
  if (!svg || !projection || !Array.isArray(mesh?.nodes) || !Array.isArray(mesh?.elements)) return null;
  if (projection.executionHash !== input.executionHash) throw new TypeError('LAFEA_BC_LOAD_GLYPH_EXECUTION_MISMATCH');
  const nodeMap = new Map(mesh.nodes.map((node) => [node.nodeId, node]));
  const elementMap = new Map(mesh.elements.map((element) => [element.elementId, element]));
  const transform = viewportTransform(input.viewport);
  svg.querySelector?.('[data-role="lafea-bc-load-glyph-overlay"]')?.remove();
  const group = svg.ownerDocument.createElementNS(SVG_NS, 'g');
  group.dataset.role = 'lafea-bc-load-glyph-overlay'; group.dataset.executionHash = projection.executionHash;
  group.dataset.canonicalInputHash = projection.canonicalExecutionInputHash;
  group.setAttribute('class', 'lafea-bc-load-glyphs'); group.setAttribute('aria-label', 'Canonical restraints and loads used by the solved execution');
  for (const glyph of projection.glyphs ?? []) {
    const world = glyphLocation(glyph, nodeMap, elementMap); if (!world) continue;
    const [x, y] = screenPoint(world, transform), node = svg.ownerDocument.createElementNS(SVG_NS, glyph.kind === 'RESTRAINT' ? 'rect' : 'circle');
    if (glyph.kind === 'RESTRAINT') { node.setAttribute('x', x - 5); node.setAttribute('y', y - 5); node.setAttribute('width', '10'); node.setAttribute('height', '10'); }
    else { node.setAttribute('cx', x); node.setAttribute('cy', y); node.setAttribute('r', '5'); }
    node.setAttribute('class', `lafea-bc-load-glyph lafea-bc-load-glyph--${glyph.kind.toLowerCase()}`);
    node.dataset.glyphId = glyph.glyphId; node.dataset.glyphKind = glyph.kind;
    node.dataset.loadCaseId = glyph.loadCaseId ?? ''; node.dataset.authority = glyph.authority;
    node.dataset.canonicalInputHash = projection.canonicalExecutionInputHash;
    node.setAttribute('aria-label', `${glyph.kind} ${glyph.glyphId}`); group.append(node);
  }
  svg.append(group); return group;
}

export function focusLafeaRetainedMeshElement(target, elementId) {
  const id = String(elementId), nodes = target?.querySelectorAll?.('[data-mesh-element-id]') ?? []; let found = null;
  nodes.forEach((node) => { const selected = node.dataset.meshElementId === id; node.classList.toggle('lafea-retained-mesh__element--focused', selected); if (selected) found = node; });
  if (found) nodes.forEach((node) => node.setAttribute?.('tabindex', node === found ? '0' : '-1'));
  found?.focus?.({ preventScroll: true }); return found !== null;
}

function createBoundaryShape(documentRef, boundary, transform) {
  if (boundary.kind === 'QUADRATIC_LOOP') {
    const shape = documentRef.createElementNS(SVG_NS, 'path');
    shape.setAttribute('d', quadraticLoopPath(boundary, transform));
    return shape;
  }
  const shape = documentRef.createElementNS(SVG_NS, boundary.kind === 'POLYGON' ? 'polygon' : 'polyline');
  shape.setAttribute('points', boundary.points.map((point) => screenPoint(point, transform).join(',')).join(' '));
  return shape;
}

function quadraticLoopPath(boundary, transform) {
  const first = screenPoint(boundary.edges[0].start, transform);
  const commands = [`M ${first[0]},${first[1]}`];
  for (const edge of boundary.edges) {
    const control = screenPoint(edge.control, transform);
    const end = screenPoint(edge.end, transform);
    commands.push(`Q ${control[0]},${control[1]} ${end[0]},${end[1]}`);
  }
  commands.push('Z');
  return commands.join(' ');
}

function glyphLocation(glyph, nodes, elements) {
  if (glyph.nodeId && nodes.has(glyph.nodeId)) return nodes.get(glyph.nodeId);
  const edge = glyph.payload?.edgeNodeIds;
  if (Array.isArray(edge) && edge.length >= 2) return centroid(edge.map((id) => nodes.get(id)).filter(Boolean));
  const element = elements.get(glyph.elementId); return element ? centroid(element.nodeIds.map((id) => nodes.get(id)).filter(Boolean)) : null;
}
function centroid(points) { if (!points.length) return null; return { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length }; }
function viewportTransform(viewport) {
  const bounds = viewport.worldBounds, width = viewport.cssWidth, height = viewport.cssHeight;
  const minX = bounds?.minimum?.x, maxX = bounds?.maximum?.x, minY = bounds?.minimum?.y, maxY = bounds?.maximum?.y;
  if (![width, height, minX, maxX, minY, maxY].every(Number.isFinite) || width <= 0 || height <= 0 || maxX <= minX || maxY <= minY) throw new TypeError('LAFEA_RETAINED_MESH_OVERLAY_VIEWPORT_INVALID');
  return { x: (value) => (value - minX) * width / (maxX - minX), y: (value) => height - (value - minY) * height / (maxY - minY) };
}
function screenPoint(node, transform) { if (!Number.isFinite(node?.x) || !Number.isFinite(node?.y)) throw new TypeError('LAFEA_RETAINED_MESH_OVERLAY_NODE_INVALID'); return [transform.x(node.x), transform.y(node.y)]; }
