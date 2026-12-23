import { ShellModelError } from './errors.js';
import { symmetricEigen3 } from './eigen3.js';
import {
  addMatrices,
  identity,
  multiply,
  scaleMatrix,
  transpose,
  zeros,
} from './matrix.js';
import { maxAbs, qualification, tolerance } from './numeric.js';
import { cross, dot, subtract } from './vector.js';

/**
 * Where an element takes the part of a node's rotation that the node's two tangent rotations do not hold: the part
 * about the node's director (5 DOF per node carry no such rotation).
 *  - NODAL_FIT (the default here, so the MITC elements are unchanged; the shell elements of element.js use DISPLACEMENT
 *    since 2026-12-22): a rigid turn fitted by least squares to the element's nodal tangent rotations.
 *    On a curved wall part of a real twist is read as a turn about the normal: stiffness that is not there, on any mesh.
 *  - DISPLACEMENT (three-node elements): the element's own rotation from its nodal translations (the plane through its
 *    three moved nodes, and the constant-strain in-plane rotation (dv/dx - du/dy)/2). Exact for a rigid motion.
 * Evidence: docs/SHELL-NORMAL-ROTATION.md.
 */
export const NORMAL_ROTATION = Object.freeze({ NODAL_FIT: 'NODAL_FIT', DISPLACEMENT: 'DISPLACEMENT' });
export const DISPLACEMENT_ROTATION_FORMULA_ID = 'LAFEA4.DISPLACEMENT_NORMAL_ROTATION_FIVE_DOF_TRANSFORMATION/v1';

/**
 * Generalized to N nodes (spec §8: MITC4's 4-node quad reuses this same
 * per-node tangent-basis machinery, not a duplicate). Every dimension below
 * is `nodes.length`-derived rather than hardcoded 3, so this reduces to
 * byte-identical behavior for a 3-node element (CST/DKT, MITC3) — verified
 * by `lafea.4-shell-transformation-generalization-check.mjs`, which compares
 * this function's N=3 output against a frozen reference captured from the
 * pre-generalization implementation.
 */
export function fiveDofTransformation(nodes, frame, profile, { normalRotation = NORMAL_ROTATION.NODAL_FIT } = {}) {
  if (normalRotation === NORMAL_ROTATION.DISPLACEMENT) return displacementTransformation(nodes, frame, profile);
  if (normalRotation !== NORMAL_ROTATION.NODAL_FIT) throw new ShellModelError(`Unknown normal rotation rule: ${normalRotation}`);
  const nodeCount = nodes.length;
  const tangentSampling = buildTangentSampling(nodes);
  const desiredRigid = buildDesiredRigid(frame, nodeCount);
  const pseudo = samplingPseudoInverse(tangentSampling, profile);
  const rigidProjection = multiply(tangentSampling, pseudo.pseudoInverse);
  const direct = buildDirectMapping(nodes, frame);
  const residualProjection = addMatrices(identity(2 * nodeCount), scaleMatrix(rigidProjection, -1));
  const rotationMapping = addMatrices(
    multiply(desiredRigid, pseudo.pseudoInverse),
    multiply(direct, residualProjection),
  );
  const reproductionResidual = maxAbs(addMatrices(multiply(rotationMapping, tangentSampling), scaleMatrix(desiredRigid, -1)));
  const reproductionQualification = qualification(reproductionResidual, 1, profile.rigidRotation);
  if (!reproductionQualification.accepted) throw new ShellModelError('Nodal tangent-basis mapping failed rigid-rotation reproduction');
  return {
    matrix: assembleTransformation(frame, rotationMapping, nodeCount),
    rotationMapping,
    tangentSampling,
    desiredRigid,
    eigenvalues: pseudo.eigenvalues,
    rank: pseudo.rank,
    rankTolerance: pseudo.rankTolerance,
    rigidReproduction: reproductionQualification,
  };
}

/** The DISPLACEMENT rule: tangent rotations projected as they are, plus the element's own rotation about each director. */
function displacementTransformation(nodes, frame, profile) {
  if (nodes.length !== 3) throw new ShellModelError('The displacement normal rotation is for three-node elements');
  const tangentSampling = buildTangentSampling(nodes);
  const desiredRigid = buildDesiredRigid(frame, 3);
  const pseudo = samplingPseudoInverse(tangentSampling, profile);
  const rotationMapping = buildDirectMapping(nodes, frame);
  const matrix = assembleTransformation(frame, rotationMapping, 3);
  const rotation = elementRotationRows(nodes, frame);
  for (let node = 0; node < 3; node += 1) {
    const { director } = nodes[node];
    for (const [k, axis] of [frame.ex, frame.ey].entries()) {
      const share = dot(axis, director);
      for (let source = 0; source < 3; source += 1) {
        for (let j = 0; j < 3; j += 1) {
          const about = rotation.reduce((sum, row, component) => sum + director[component] * row[3 * source + j], 0);
          matrix[5 * node + 3 + k][5 * source + j] += share * about;
        }
      }
    }
  }
  const rigidReproduction = qualification(rigidRotationResidual(nodes, frame, matrix), 1, profile.rigidRotation);
  if (!rigidReproduction.accepted) throw new ShellModelError('Displacement normal rotation failed rigid-rotation reproduction');
  return {
    matrix, rotationMapping, tangentSampling, desiredRigid,
    eigenvalues: pseudo.eigenvalues, rank: pseudo.rank, rankTolerance: pseudo.rankTolerance, rigidReproduction,
  };
}

/** The element's rotation vector (global components, 3 rows) from its nine nodal translations. */
function elementRotationRows(nodes, frame) {
  const rows = zeros(3, 9);
  const [p1, p2, p3] = nodes.map((node) => node.position);
  const edges = [subtract(p3, p2), subtract(p1, p3), subtract(p2, p1)]; // edge opposite each node
  const doubleArea = dot(cross(subtract(p2, p1), subtract(p3, p1)), frame.ez);
  for (let node = 0; node < 3; node += 1) {
    const dx = -dot(edges[node], frame.ey) / doubleArea; // shape function derivatives in the element's plane
    const dy = dot(edges[node], frame.ex) / doubleArea;
    for (let j = 0; j < 3; j += 1) {
      const aboutX = dy * frame.ez[j];
      const aboutY = -dx * frame.ez[j];
      const aboutZ = 0.5 * (dx * frame.ey[j] - dy * frame.ex[j]);
      for (let i = 0; i < 3; i += 1) rows[i][3 * node + j] = aboutX * frame.ex[i] + aboutY * frame.ey[i] + aboutZ * frame.ez[i];
    }
  }
  return rows;
}

function rigidRotationResidual(nodes, frame, matrix) {
  let residual = 0;
  for (let axis = 0; axis < 3; axis += 1) {
    const omega = [0, 0, 0];
    omega[axis] = 1;
    const global = nodes.flatMap((node) => [
      ...cross(omega, subtract(node.position, nodes[0].position)), dot(omega, node.rotationBasis1), dot(omega, node.rotationBasis2),
    ]);
    for (let node = 0; node < nodes.length; node += 1) {
      for (const [k, direction] of [frame.ex, frame.ey].entries()) {
        const actual = matrix[5 * node + 3 + k].reduce((sum, value, i) => sum + value * global[i], 0);
        residual = Math.max(residual, Math.abs(actual - dot(omega, direction)));
      }
    }
  }
  return residual;
}

function buildTangentSampling(nodes) {
  const matrix = zeros(2 * nodes.length, 3);
  for (let node = 0; node < nodes.length; node += 1) {
    matrix[2 * node] = [...nodes[node].rotationBasis1];
    matrix[2 * node + 1] = [...nodes[node].rotationBasis2];
  }
  return matrix;
}

function buildDesiredRigid(frame, nodeCount) {
  const matrix = zeros(2 * nodeCount, 3);
  for (let node = 0; node < nodeCount; node += 1) {
    matrix[2 * node] = [...frame.ex];
    matrix[2 * node + 1] = [...frame.ey];
  }
  return matrix;
}

function buildDirectMapping(nodes, frame) {
  const matrix = zeros(2 * nodes.length, 2 * nodes.length);
  for (let node = 0; node < nodes.length; node += 1) {
    matrix[2 * node][2 * node] = dot(nodes[node].rotationBasis1, frame.ex);
    matrix[2 * node][2 * node + 1] = dot(nodes[node].rotationBasis2, frame.ex);
    matrix[2 * node + 1][2 * node] = dot(nodes[node].rotationBasis1, frame.ey);
    matrix[2 * node + 1][2 * node + 1] = dot(nodes[node].rotationBasis2, frame.ey);
  }
  return matrix;
}

function samplingPseudoInverse(sampling, profile) {
  const gram = multiply(transpose(sampling), sampling);
  const eigen = symmetricEigen3(gram);
  const scale = Math.max(1, ...eigen.values.map(Math.abs));
  const rankTolerance = tolerance(profile.rotationMappingRank, scale);
  const rank = eigen.values.filter((value) => value > rankTolerance).length;
  if (rank < 2) throw new ShellModelError('Nodal tangent bases do not span the element tangent rotations');
  let inverseGram = zeros(3, 3);
  for (let index = 0; index < 3; index += 1) {
    if (eigen.values[index] <= rankTolerance) continue;
    const vector = eigen.vectors[index];
    const contribution = vector.map((value) => vector.map((other) => value * other / eigen.values[index]));
    inverseGram = addMatrices(inverseGram, contribution);
  }
  return {
    pseudoInverse: multiply(inverseGram, transpose(sampling)),
    eigenvalues: eigen.values,
    rank,
    rankTolerance,
  };
}

function assembleTransformation(frame, rotationMapping, nodeCount) {
  const matrix = zeros(5 * nodeCount, 5 * nodeCount);
  for (let node = 0; node < nodeCount; node += 1) {
    const row = 5 * node;
    const column = 5 * node;
    matrix[row].splice(column, 3, ...frame.ex);
    matrix[row + 1].splice(column, 3, ...frame.ey);
    matrix[row + 2].splice(column, 3, ...frame.ez);
  }
  for (let localNode = 0; localNode < nodeCount; localNode += 1) {
    for (let globalNode = 0; globalNode < nodeCount; globalNode += 1) {
      matrix[5 * localNode + 3][5 * globalNode + 3] = rotationMapping[2 * localNode][2 * globalNode];
      matrix[5 * localNode + 3][5 * globalNode + 4] = rotationMapping[2 * localNode][2 * globalNode + 1];
      matrix[5 * localNode + 4][5 * globalNode + 3] = rotationMapping[2 * localNode + 1][2 * globalNode];
      matrix[5 * localNode + 4][5 * globalNode + 4] = rotationMapping[2 * localNode + 1][2 * globalNode + 1];
    }
  }
  return matrix;
}
