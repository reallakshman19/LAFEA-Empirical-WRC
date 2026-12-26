/**
 * Display render-packet producer for a qualified, current LAFEA.3 domain-first result.
 *
 * The result viewport shows a result only when a sealed V2 render packet is bound
 * and the render-evidence intake finds it READY against the current lifecycle.
 * This module builds that packet from evidence the workbench already holds:
 *
 * - geometry: the retained analysis mesh (V2) that the execution was solved on;
 * - field: the solved nodal displacement magnitude of the first load case;
 * - lineage: the CURRENT/PASS lifecycle artifact hashes for that execution.
 *
 * It is display-only. It never changes the source, the mesh, the solver model or
 * any engineering artifact. The only lifecycle change it makes is to record the
 * two display profiles (display geometry and contour palette) that the intake
 * requires, through the lifecycle's own display events. If anything is missing,
 * stale or not qualified, no packet is bound and the viewport stays in source
 * authoring, exactly as before.
 */
import { canonicalLafeaSha256 } from './lafea-canonical-sha256.js';
import {
  LAFEA_RENDER_FIELD_SCHEMA,
  LAFEA_RENDER_LINEAGE_SCHEMA,
  LAFEA_RENDER_PACKET_V2_SCHEMA,
} from './lafea-canvas/render-packet-v2-contract.js';
import { createLafeaLifecycleEvent } from './lafea-lifecycle.js';
import { lafeaWorkbenchDisplayRenderPacket } from './lafea-workbench-render-evidence.js';

export const LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF =
  'LAFEA3/QUALIFIED-RESULT-DISPLAY-PRODUCER/V1';
export const LAFEA_QUALIFIED_RESULT_DISPLAY_COLOR_MAP = 'AUTODESK_SIMULATION_RAINBOW';

const STAGE_ID = 'LAFEA.3';
const ROUTE = 'DOMAIN_FIRST_COMPILED_SOLVER_MODEL';
const DISPLAY_GEOMETRY_POLICY = 'ANALYSIS_MESH_CORNER_AND_MIDSIDE_TRIANGULATION_V1';
const LINEAGE_KINDS = Object.freeze([
  ['topologyHash', 'ANALYSIS_GEOMETRY'],
  ['meshHash', 'ANALYSIS_MESH'],
  ['executionHash', 'EXECUTION'],
  ['recoveryHash', 'RECOVERY'],
]);
const SYNCING = new WeakSet();

/**
 * Bind, refresh or clear this producer's packet for the active stage.
 * Returns a frozen summary of what happened; it never throws for an
 * ineligible state.
 */
export function syncLafeaQualifiedResultDisplay(controller) {
  if (SYNCING.has(controller)) return summary('SKIPPED_REENTRANT', []);
  SYNCING.add(controller);
  try {
    return syncOnce(controller);
  } finally {
    SYNCING.delete(controller);
  }
}

function syncOnce(controller) {
  const state = controller.getState();
  if (state.activeStageId !== STAGE_ID) return summary('NOT_APPLICABLE', ['STAGE_NOT_LAFEA3']);
  const plan = planQualifiedResultDisplay(state.stages[STAGE_ID]);
  const bound = lafeaWorkbenchDisplayRenderPacket(controller, STAGE_ID);
  const boundIsOurs = bound?.lineage?.producerRef === LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF;
  if (plan.status !== 'ELIGIBLE') {
    if (boundIsOurs) controller.clearDisplayRenderPacket(STAGE_ID);
    return summary(boundIsOurs ? 'CLEARED' : 'NOT_ELIGIBLE', plan.reasons);
  }
  if (bound && !boundIsOurs) return summary('FOREIGN_PACKET_BOUND', []);

  for (const [changeClass, key, profileHash] of [
    ['DISPLAY_MESH_DENSITY', 'displayMeshDensityHash', plan.displayGeometryHash],
    ['CONTOUR_PALETTE', 'contourPaletteHash', plan.renderProfileHash],
  ]) {
    const lifecycle = controller.getState().stages[STAGE_ID].lifecycle;
    if (lifecycle.display[key] === profileHash) continue;
    controller.applyLifecycleEvent(createLafeaLifecycleEvent({
      eventId: `${LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF}/${changeClass}/${profileHash.slice(7, 23)}`,
      stageId: STAGE_ID,
      changeClass,
      profileHash,
      originRef: LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF,
    }));
    if (controller.getState().stages[STAGE_ID].lifecycle.display[key] !== profileHash) {
      return summary('NOT_ELIGIBLE', ['DISPLAY_PROFILE_NOT_RECORDED']);
    }
  }

  const context = controller.getDisplayViewportContext();
  if (!context || context.stageId !== STAGE_ID) {
    return summary('NOT_ELIGIBLE', ['DISPLAY_VIEWPORT_NOT_ACTIVE']);
  }
  const current = lafeaWorkbenchDisplayRenderPacket(controller, STAGE_ID);
  if (current?.lineage?.producerRef === LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF
    && current.sceneRevision === context.sceneRevision
    && current.lineage.executionHash === plan.lineage.executionHash
    && current.lineage.displayGeometryHash === plan.displayGeometryHash) {
    return summary('ALREADY_BOUND', []);
  }
  controller.setDisplayRenderPacket(createLafeaQualifiedResultDisplayPacket(plan, context.sceneRevision));
  return summary('BOUND', []);
}

/**
 * Pure eligibility check and packet inputs for one LAFEA.3 stage state.
 * Exported for tests; does not touch the controller.
 */
export function planQualifiedResultDisplay(stage) {
  const reasons = [];
  const lifecycle = stage?.lifecycle ?? null;
  const readiness = stage?.lifecycleReadiness ?? null;
  const execution = stage?.execution ?? null;
  const evidence = stage?.retainedAnalysisMeshEvidenceV2 ?? null;
  if (stage?.domainFirstProfileActive !== true) reasons.push('DOMAIN_FIRST_PROFILE_NOT_ACTIVE');
  if (stage?.lifecycleBinding?.status !== 'CURRENT') reasons.push('LIFECYCLE_BINDING_NOT_CURRENT');
  if (readiness?.meshQualified !== true) reasons.push('MESH_NOT_QUALIFIED');
  if (readiness?.resultReady !== true) reasons.push('RESULT_NOT_READY');
  if (readiness?.convergenceReady !== true) reasons.push('CONVERGENCE_NOT_READY');
  const convergence = stage?.continuumConvergenceProjection ?? null;
  if (convergence?.state !== 'CURRENT_PASS' || convergence?.usableForResultPublication !== true) {
    reasons.push('CONVERGENCE_NOT_CURRENT_AND_QUALIFIED');
  }
  if (execution?.status !== 'QUALIFIED' || execution?.route !== ROUTE) {
    reasons.push('EXECUTION_NOT_QUALIFIED_DOMAIN_FIRST');
  }
  if (!lifecycle?.artifacts || lifecycle?.source?.status !== 'CURRENT') {
    reasons.push('LIFECYCLE_NOT_CURRENT');
  }
  if (reasons.length) return notEligible(reasons);

  const lineage = { sourceHash: lifecycle.source.sourceHash };
  for (const [key, kind] of LINEAGE_KINDS) {
    const artifact = lifecycle.artifacts[kind];
    if (artifact?.status !== 'CURRENT' || artifact?.qualification !== 'PASS') {
      reasons.push(`${kind}_NOT_CURRENT_PASS`);
    } else lineage[key] = artifact.artifactHash;
  }
  if (reasons.length) return notEligible(reasons);
  if (lineage.executionHash !== execution.compiledExecutionHash) reasons.push('EXECUTION_HASH_MISMATCH');
  if (evidence?.meshHash !== lineage.meshHash || execution.meshHash !== lineage.meshHash) {
    reasons.push('MESH_HASH_MISMATCH');
  }
  if (execution.sourceHash !== lineage.sourceHash) reasons.push('SOURCE_HASH_MISMATCH');
  if (reasons.length) return notEligible(reasons);

  const geometry = displayGeometry(evidence.mesh);
  if (geometry.reasons.length) return notEligible(geometry.reasons);
  const field = displacementField(
    execution.result?.loadCaseResults,
    geometry.vertexMeshNodeIds,
    execution.result?.meshEvidence?.units?.length,
  );
  if (field.reasons.length) return notEligible(field.reasons);
  const sourceEntityIds = sourceElementIds(stage.document, geometry);
  if (!sourceEntityIds) return notEligible(['SOURCE_ELEMENTS_NOT_KNOWN']);

  const displayGeometryHash = canonicalLafeaSha256({
    schema: 'lafea-qualified-result-display-geometry-hash-input/v1',
    policy: DISPLAY_GEOMETRY_POLICY,
    meshHash: lineage.meshHash,
    sourceElementType: geometry.sourceElementType,
  });
  const renderProfileHash = canonicalLafeaSha256({
    schema: 'lafea-qualified-result-render-profile-hash-input/v1',
    colorMapId: LAFEA_QUALIFIED_RESULT_DISPLAY_COLOR_MAP,
    fieldKind: 'PROJECTED_NODAL',
    valueRole: 'PRODUCER_PROJECTED_DISPLAY_ONLY',
  });
  return Object.freeze({
    status: 'ELIGIBLE',
    reasons: Object.freeze([]),
    geometry,
    field,
    sourceEntityIds,
    displayGeometryHash,
    renderProfileHash,
    lineage: Object.freeze({
      ...lineage,
      displayGeometryHash,
      renderProfileHash,
    }),
  });
}

/** Build the unsealed V2 render packet for an ELIGIBLE plan at one scene revision. */
export function createLafeaQualifiedResultDisplayPacket(plan, sceneRevision) {
  if (plan?.status !== 'ELIGIBLE') {
    const error = new TypeError('LAFEA_QUALIFIED_RESULT_DISPLAY_PLAN_NOT_ELIGIBLE');
    error.code = 'LAFEA_QUALIFIED_RESULT_DISPLAY_PLAN_NOT_ELIGIBLE';
    throw error;
  }
  const { geometry, field } = plan;
  const boundsHash = canonicalLafeaSha256({
    schema: 'lafea-qualified-result-field-bounds-hash-input/v1',
    fieldId: field.fieldId,
    executionHash: plan.lineage.executionHash,
    minimum: field.minimum,
    maximum: field.maximum,
  });
  const pickEntries = geometry.elementIds.map((elementId, index) => ({
    drawGroup: 'TRIANGLES',
    primitiveStart: geometry.elementTriangleStarts[index],
    primitiveEnd: geometry.elementTriangleStarts[index + 1],
    sourceEntityId: plan.sourceEntityIds[index],
    meshEntityId: elementId,
    entityRole: 'ELEMENT',
  }));
  return {
    schema: LAFEA_RENDER_PACKET_V2_SCHEMA,
    sceneRevision,
    stageId: STAGE_ID,
    sourceElementType: geometry.sourceElementType,
    positions: new Float32Array(geometry.positions),
    vertexMeshNodeIds: [...geometry.vertexMeshNodeIds],
    drawTriangleIndices: new Uint32Array(geometry.triangleIndices),
    drawTriangleElementIndices: new Uint32Array(geometry.triangleElementIndices),
    sourceElementIds: [...geometry.elementIds],
    fieldValues: new Float32Array(field.values),
    qualityFlags: new Uint8Array(field.values.length),
    field: {
      schema: LAFEA_RENDER_FIELD_SCHEMA,
      fieldId: field.fieldId,
      kind: 'PROJECTED_NODAL',
      units: field.units,
      sourcePath: field.sourcePath,
      valueRole: 'PRODUCER_PROJECTED_DISPLAY_ONLY',
      bounds: {
        minimum: field.minimum,
        maximum: field.maximum,
        source: 'QUALIFIED_EXECUTION_NODAL_DISPLACEMENT_BOUNDS',
        semanticHash: boundsHash,
      },
      colorMapId: LAFEA_QUALIFIED_RESULT_DISPLAY_COLOR_MAP,
    },
    pickMap: { schema: 'LafeaPickMap.v1', sceneRevision, entries: pickEntries },
    lineage: {
      schema: LAFEA_RENDER_LINEAGE_SCHEMA,
      ...plan.lineage,
      producerRef: LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF,
    },
  };
}

/** Split each mesh element into display triangles using its corner and midside nodes. */
function displayGeometry(mesh) {
  const reasons = [];
  if (!Array.isArray(mesh?.nodes) || !Array.isArray(mesh?.elements) || !mesh.elements.length) {
    return { reasons: ['ANALYSIS_MESH_MISSING'] };
  }
  const types = new Set(mesh.elements.map((element) => element.elementType));
  if (types.size !== 1) return { reasons: ['ANALYSIS_MESH_ELEMENT_TYPES_MIXED'] };
  const [sourceElementType] = types;
  const pattern = TRIANGULATION[sourceElementType];
  if (!pattern) return { reasons: ['ANALYSIS_MESH_ELEMENT_TYPE_NOT_DISPLAYABLE'] };
  const vertexIndex = new Map();
  const positions = [];
  const vertexMeshNodeIds = [];
  for (const node of mesh.nodes) {
    if (![node.x, node.y, node.z ?? 0].every(Number.isFinite) || vertexIndex.has(node.nodeId)) {
      return { reasons: ['ANALYSIS_MESH_NODE_INVALID'] };
    }
    vertexIndex.set(node.nodeId, vertexMeshNodeIds.length);
    vertexMeshNodeIds.push(node.nodeId);
    positions.push(node.x, node.y, node.z ?? 0);
  }
  const triangleIndices = [];
  const triangleElementIndices = [];
  const elementTriangleStarts = [0];
  const elementIds = [];
  const elementCentres = [];
  mesh.elements.forEach((element, elementIndex) => {
    const local = element.nodeIds.map((nodeId) => vertexIndex.get(nodeId));
    if (local.length !== pattern.nodeCount || local.some((index) => index === undefined)) {
      reasons.push('ANALYSIS_MESH_ELEMENT_INVALID');
      return;
    }
    for (const triangle of pattern.triangles) {
      triangleIndices.push(...triangle.map((corner) => local[corner]));
      triangleElementIndices.push(elementIndex);
    }
    elementIds.push(element.elementId);
    const corners = local.slice(0, sourceElementType.startsWith('Q') ? 4 : 3);
    elementCentres.push([0, 1].map((axis) => corners.reduce((sum, index) => sum + positions[3 * index + axis], 0) / corners.length));
    elementTriangleStarts.push(triangleElementIndices.length);
  });
  if (reasons.length) return { reasons: [...new Set(reasons)] };
  return Object.freeze({
    reasons: [],
    sourceElementType,
    positions,
    vertexMeshNodeIds,
    triangleIndices,
    triangleElementIndices,
    elementTriangleStarts,
    elementIds,
    elementCentres,
  });
}

// Corners come first, then midside nodes; midside i lies between corner i and corner i+1.
const TRIANGULATION = Object.freeze({
  T3: { nodeCount: 3, triangles: [[0, 1, 2]] },
  T6: { nodeCount: 6, triangles: [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]] },
  Q8: {
    nodeCount: 8,
    triangles: [[0, 4, 7], [4, 1, 5], [5, 2, 6], [6, 3, 7], [4, 5, 7], [5, 6, 7]],
  },
});

/** Nodal displacement magnitude of the first solved load case, one value per mesh node. */
function displacementField(loadCaseResults, vertexMeshNodeIds, lengthUnit) {
  if (typeof lengthUnit !== 'string' || !/^[\x21-\x7E]+$/u.test(lengthUnit)) {
    return { reasons: ['DISPLACEMENT_UNITS_MISSING'] };
  }
  const loadCase = Array.isArray(loadCaseResults) ? loadCaseResults[0] : null;
  if (!loadCase || typeof loadCase.loadCaseId !== 'string' || !Array.isArray(loadCase.nodalDisplacements)) {
    return { reasons: ['NODAL_DISPLACEMENTS_MISSING'] };
  }
  const byNode = new Map(loadCase.nodalDisplacements.map((row) => [row.nodeId, row]));
  const values = [];
  for (const nodeId of vertexMeshNodeIds) {
    const row = byNode.get(nodeId);
    const ux = row?.ux;
    const uy = row?.uy;
    if (!Number.isFinite(ux) || !Number.isFinite(uy)) return { reasons: ['NODAL_DISPLACEMENT_NOT_FINITE'] };
    values.push(Math.hypot(ux, uy));
  }
  return Object.freeze({
    reasons: [],
    loadCaseId: loadCase.loadCaseId,
    fieldId: `DISPLACEMENT_MAGNITUDE/${loadCase.loadCaseId}`,
    sourcePath: `execution.result.loadCaseResults[${loadCase.loadCaseId}].nodalDisplacements`,
    units: lengthUnit,
    values,
    minimum: values.reduce((low, value) => Math.min(low, value), Infinity),
    maximum: values.reduce((high, value) => Math.max(high, value), -Infinity),
  });
}

/**
 * The source element each mesh element belongs to: the only one there is, or the one its centre lies in, or lies nearest to (beside a curved edge a mesh element
 * can stand just outside the source's straight sides). Null when the source does not say where its elements are.
 */
function sourceElementIds(document, geometry) {
  const elements = Array.isArray(document?.elements) ? document.elements : [];
  if (!elements.length || elements.some((element) => typeof element?.elementId !== 'string')) return null;
  if (elements.length === 1) return Object.freeze(geometry.elementIds.map(() => elements[0].elementId));
  const nodes = new Map((Array.isArray(document.nodes) ? document.nodes : []).map((node) => [node.nodeId, [node.x, node.y]]));
  const outlines = elements.map((element) => {
    const corners = (element.nodeIds ?? []).slice(0, /^Q/u.test(element.elementType) ? 4 : 3).map((nodeId) => nodes.get(nodeId));
    return { elementId: element.elementId, corners };
  });
  if (outlines.some(({ corners }) => corners.length < 3 || corners.some((point) => !point?.every(Number.isFinite)))) return null;
  return Object.freeze(geometry.elementCentres.map((centre) => outlines.reduce((best, { elementId, corners }) => {
    const distance = distanceToPolygon(centre, corners);
    return distance < best.distance ? { elementId, distance } : best;
  }, { elementId: null, distance: Infinity }).elementId));
}

/** 0 inside the polygon, else how far its nearest side is. */
function distanceToPolygon([x, y], corners) {
  let inside = false;
  let nearest = Infinity;
  corners.forEach(([ax, ay], index) => {
    const [bx, by] = corners[(index + 1) % corners.length];
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
    const along = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    nearest = Math.min(nearest, Math.hypot(x - ax - along * (bx - ax), y - ay - along * (by - ay)));
  });
  return inside ? 0 : nearest;
}

function notEligible(reasons) {
  return Object.freeze({ status: 'NOT_ELIGIBLE', reasons: Object.freeze([...reasons]) });
}

function summary(status, reasons) {
  return Object.freeze({ status, reasons: Object.freeze([...reasons]) });
}
