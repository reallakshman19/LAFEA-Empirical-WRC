#!/usr/bin/env node
/**
 * Checks the LAFEA.3 qualified-result display producer (ADV/FEA-36).
 *
 * The producer builds the display render packet from a qualified, current run so the result
 * view and its BC/load glyph overlay can show. This check builds a small qualified stage
 * (one T6 element), then confirms:
 *  - the plan is ELIGIBLE and the packet passes the V2 packet contract and the render intake (READY);
 *  - the field is the nodal displacement magnitude, unchanged, with its true bounds;
 *  - the packet binds only to the display profiles it names (another display profile BLOCKS);
 *  - anything stale, mismatched or ambiguous gives no packet (NOT_ELIGIBLE), so the viewport
 *    stays in source authoring.
 */
import assert from 'node:assert/strict';
import { applyLafeaLifecycleEvent, createLafeaLifecycleEvent } from '../src/workspace/lafea-lifecycle.js';
import { sealRenderPacketV2 } from '../src/workspace/lafea-canvas/render-packet-v2-contract.js';
import { evaluateLafeaRenderEvidenceIntake } from '../src/workspace/lafea-render-evidence-intake.js';
import {
  LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF,
  createLafeaQualifiedResultDisplayPacket,
  planQualifiedResultDisplay,
} from '../src/workspace/lafea-qualified-result-display-producer.js';
import { U4G_LINEAGE, u4gCurrentBinding, u4gQualifiedLifecycle } from './lafea-u4g-fixtures.mjs';

const NODES = [
  ['N1', 0, 0], ['N2', 2, 0], ['N3', 0, 2], ['N4', 1, 0], ['N5', 1, 1], ['N6', 0, 1],
];
const DISPLACEMENTS = {
  N1: [0, 0], N2: [0.003, -0.004], N3: [0.001, 0], N4: [0.0015, -0.002], N5: [0.002, -0.001], N6: [0.0005, 0],
};

function qualifiedStage(overrides = {}) {
  const stage = {
    domainFirstProfileActive: true,
    document: { elements: [{ elementId: 'E1' }] },
    lifecycle: u4gQualifiedLifecycle(),
    lifecycleBinding: u4gCurrentBinding(),
    lifecycleReadiness: { meshQualified: true, resultReady: true, convergenceReady: true },
    continuumConvergenceProjection: { state: 'CURRENT_PASS', usableForResultPublication: true },
    execution: {
      status: 'QUALIFIED',
      route: 'DOMAIN_FIRST_COMPILED_SOLVER_MODEL',
      sourceHash: U4G_LINEAGE.sourceHash,
      meshHash: U4G_LINEAGE.meshHash,
      compiledExecutionHash: U4G_LINEAGE.executionHash,
      result: {
        meshEvidence: { units: { length: 'mm' } },
        loadCaseResults: [{
          loadCaseId: 'L1',
          nodalDisplacements: Object.entries(DISPLACEMENTS).map(([nodeId, [ux, uy]]) => ({ nodeId, ux, uy })),
        }],
      },
    },
    retainedAnalysisMeshEvidenceV2: {
      meshHash: U4G_LINEAGE.meshHash,
      mesh: {
        nodes: NODES.map(([nodeId, x, y]) => ({ nodeId, x, y, z: 0 })),
        elements: [{ elementId: 'E000001', elementType: 'T6', nodeIds: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6'] }],
      },
    },
  };
  return { ...stage, ...overrides };
}

function withDisplayProfiles(lifecycle, plan) {
  let value = applyLafeaLifecycleEvent(lifecycle, createLafeaLifecycleEvent({
    eventId: 'CHECK-DISPLAY-GEOMETRY', stageId: 'LAFEA.3', changeClass: 'DISPLAY_MESH_DENSITY',
    profileHash: plan.displayGeometryHash, originRef: 'CHECK',
  }));
  value = applyLafeaLifecycleEvent(value, createLafeaLifecycleEvent({
    eventId: 'CHECK-RENDER-PROFILE', stageId: 'LAFEA.3', changeClass: 'CONTOUR_PALETTE',
    profileHash: plan.renderProfileHash, originRef: 'CHECK',
  }));
  return value;
}

// 1. Qualified stage: plan, packet contract and intake READY.
const stage = qualifiedStage();
const plan = planQualifiedResultDisplay(stage);
assert.equal(plan.status, 'ELIGIBLE', JSON.stringify(plan.reasons));
const packet = createLafeaQualifiedResultDisplayPacket(plan, 7);
const sealed = sealRenderPacketV2(packet);
assert.equal(sealed.sourceElementType, 'T6');
assert.equal(sealed.drawTriangleIndices.length / 3, 4, 'a T6 element is drawn as 4 triangles');
assert.deepEqual([...sealed.drawTriangleElementIndices], [0, 0, 0, 0]);
assert.deepEqual(sealed.sourceElementIds, ['E000001']);
assert.equal(sealed.pickMap.entries.length, 1);
assert.equal(sealed.pickMap.entries[0].sourceEntityId, 'E1');
assert.equal(sealed.lineage.producerRef, LAFEA_QUALIFIED_RESULT_DISPLAY_PRODUCER_REF);
assert.equal(sealed.lineage.executionHash, U4G_LINEAGE.executionHash);
assert.equal(sealed.lineage.recoveryHash, U4G_LINEAGE.recoveryHash);
assert.equal(sealed.field.valueRole, 'PRODUCER_PROJECTED_DISPLAY_ONLY');
assert.equal(sealed.field.units, 'mm');
const expected = NODES.map(([nodeId]) => Math.hypot(...DISPLACEMENTS[nodeId]));
expected.forEach((value, index) => assert.ok(Math.abs(sealed.fieldValues[index] - value) <= 1e-7 * Math.max(1, value)));
assert.equal(sealed.field.bounds.minimum, Math.min(...expected));
assert.equal(sealed.field.bounds.maximum, Math.max(...expected));

const ready = evaluateLafeaRenderEvidenceIntake({
  stageId: 'LAFEA.3', sceneRevision: 7, packet,
  lifecycle: withDisplayProfiles(stage.lifecycle, plan), lifecycleBinding: stage.lifecycleBinding,
});
assert.equal(ready.status, 'READY', JSON.stringify(ready.blockingReasons));

// 2. The packet is tied to the display profiles it names and to the scene revision.
const otherProfiles = evaluateLafeaRenderEvidenceIntake({
  stageId: 'LAFEA.3', sceneRevision: 7, packet, lifecycle: stage.lifecycle, lifecycleBinding: stage.lifecycleBinding,
});
assert.equal(otherProfiles.status, 'BLOCKED');
assert.ok(otherProfiles.blockingReasons.includes('LAFEA_RENDER_DISPLAY_GEOMETRY_HASH_MISMATCH'));
const staleScene = evaluateLafeaRenderEvidenceIntake({
  stageId: 'LAFEA.3', sceneRevision: 8, packet,
  lifecycle: withDisplayProfiles(stage.lifecycle, plan), lifecycleBinding: stage.lifecycleBinding,
});
assert.ok(staleScene.blockingReasons.includes('LAFEA_RENDER_PACKET_SCENE_REVISION_MISMATCH'));

// A source of several elements, as the app's own plates are: each mesh element goes to the one its centre lies in, or lies nearest to.
{
  const nodes = [['A', 0, 0], ['B', 2, 0], ['C', 2, 2], ['D', 0, 2], ['E', 9, 0], ['F', 9, 2]].map(([nodeId, x, y]) => ({ nodeId, x, y }));
  const source = (list) => ({ nodes, elements: list.map(([elementId, elementType, ...nodeIds]) => ({ elementId, elementType, nodeIds })) });
  const owner = (document) => planQualifiedResultDisplay(qualifiedStage({ document })).sourceEntityIds;
  assert.deepEqual(owner(source([['E1', 'T3', 'B', 'C', 'D'], ['E2', 'T3', 'A', 'B', 'D']])), ['E2'], 'inside');
  assert.deepEqual(owner(source([['E1', 'Q8', 'B', 'E', 'F', 'C'], ['E2', 'T3', 'B', 'C', 'D']])), ['E2'], 'nearest');
}

// 3. Anything not qualified, not current, mismatched or ambiguous gives no packet.
const refusals = {
  convergenceStale: [qualifiedStage({ continuumConvergenceProjection: { state: 'STALE', usableForResultPublication: false } }), 'CONVERGENCE_NOT_CURRENT_AND_QUALIFIED'],
  resultNotReady: [qualifiedStage({ lifecycleReadiness: { meshQualified: true, resultReady: false, convergenceReady: true } }), 'RESULT_NOT_READY'],
  bindingStale: [qualifiedStage({ lifecycleBinding: { ...u4gCurrentBinding(), status: 'STALE_DOCUMENT_REVISION' } }), 'LIFECYCLE_BINDING_NOT_CURRENT'],
  executionHashMismatch: [qualifiedStage({ execution: { ...qualifiedStage().execution, compiledExecutionHash: 'sha256:other' } }), 'EXECUTION_HASH_MISMATCH'],
  meshHashMismatch: [qualifiedStage({ retainedAnalysisMeshEvidenceV2: { ...qualifiedStage().retainedAnalysisMeshEvidenceV2, meshHash: 'sha256:other' } }), 'MESH_HASH_MISMATCH'],
  mixedElements: [qualifiedStage({ retainedAnalysisMeshEvidenceV2: { meshHash: U4G_LINEAGE.meshHash, mesh: {
    nodes: NODES.map(([nodeId, x, y]) => ({ nodeId, x, y, z: 0 })),
    elements: [
      { elementId: 'E000001', elementType: 'T6', nodeIds: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6'] },
      { elementId: 'E000002', elementType: 'T3', nodeIds: ['N4', 'N2', 'N5'] },
    ] } } }), 'ANALYSIS_MESH_ELEMENT_TYPES_MIXED'],
  missingDisplacement: [qualifiedStage({ execution: { ...qualifiedStage().execution, result: {
    meshEvidence: { units: { length: 'mm' } },
    loadCaseResults: [{ loadCaseId: 'L1', nodalDisplacements: [{ nodeId: 'N1', ux: 0, uy: 0 }] }] } } }), 'NODAL_DISPLACEMENT_NOT_FINITE'],
  sourceElementsWithNoPlace: [qualifiedStage({ document: { elements: [{ elementId: 'E1' }, { elementId: 'E2' }] } }), 'SOURCE_ELEMENTS_NOT_KNOWN'],
  noSourceElement: [qualifiedStage({ document: { elements: [] } }), 'SOURCE_ELEMENTS_NOT_KNOWN'],
  notDomainFirst: [qualifiedStage({ domainFirstProfileActive: false }), 'DOMAIN_FIRST_PROFILE_NOT_ACTIVE'],
};
for (const [name, [candidate, reason]] of Object.entries(refusals)) {
  const refused = planQualifiedResultDisplay(candidate);
  assert.equal(refused.status, 'NOT_ELIGIBLE', name);
  assert.ok(refused.reasons.includes(reason), `${name}: ${JSON.stringify(refused.reasons)}`);
  assert.throws(() => createLafeaQualifiedResultDisplayPacket(refused, 7), /PLAN_NOT_ELIGIBLE/u);
}

console.log(JSON.stringify({
  check: 'lafea-qualified-result-display-producer',
  status: 'PASS',
  intakeReady: true,
  t6TrianglesPerElement: 4,
  fieldIsNodalDisplacementMagnitude: true,
  otherDisplayProfilesBlock: true,
  staleSceneBlocks: true,
  refusals: Object.keys(refusals),
  engineeringArtifactsChanged: false,
}));
