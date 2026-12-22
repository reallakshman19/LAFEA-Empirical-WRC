/**
 * How a number behaves as the mesh is refined: the trend, the observed order, the Richardson value and the grid
 * convergence index (GCI). One classifier for the whole app.
 *
 *  - classifyConstantRatioSequence: the classifier of the core's runContinuumConvergenceStudy, moved here unchanged
 *    from src/workspace/lafea-continuum-probe-convergence.js, which now imports it. Every mesh finer than the one
 *    before by the same ratio.
 *  - classifySequence: the same rules for meshes whose ratios differ, as the shell FE tabs' do. With equal ratios it is
 *    the function above. With unequal ones the observed order p solves
 *        (r21^p − 1) / (1 − r32^−p) = |ε21 / ε32|,   ε21 = f1 − f2, ε32 = f2 − f3, r21 = h1/h2, r32 = h2/h3
 *    (1 the coarsest), which is f = f0 + C·h^p written for the three meshes: the general order equation of Celik et al.,
 *    "Procedure for estimation and reporting of uncertainty due to discretization in CFD applications", ASME J. Fluids
 *    Eng. 130(7) 078001 (2008), eq. 3. It has a root p > 0 only when |ε21/ε32| > ln r21 / ln r32 (the limit p → 0);
 *    otherwise the changes are not shrinking as fast as the mesh is, and the number is DIVERGENT.
 *
 * Values and mesh sizes run from the coarsest mesh to the finest. Pure.
 */

export const SEQUENCE_TRENDS = Object.freeze([
  'NEAR_ZERO_SCALE_LIMITED', 'NEAR_ZERO_FINE_DIFFERENCE', 'OSCILLATORY', 'DIVERGENT', 'PRE_ASYMPTOTIC',
  'MONOTONIC_CONVERGING', 'ASYMPTOTIC',
]);

const EQUAL_RATIO_TOLERANCE = 1e-10; // as the continuum study's own ratio check
const ORDER_CEILING = 64; // past this the fine change is round-off beside the coarse one

export function classifyConstantRatioSequence(values, definition) {
  if (values.every((value) => Math.abs(value) <= definition.nearZeroAbsolute)) {
    return emptySequence('NEAR_ZERO_SCALE_LIMITED');
  }
  const differences = [];
  for (let index = 0; index < values.length - 1; index += 1) {
    differences.push(values[index] - values[index + 1]);
  }
  if (differences.slice(-2).some((value) => Math.abs(value) <= definition.nearZeroAbsolute)) {
    return emptySequence('NEAR_ZERO_FINE_DIFFERENCE');
  }
  if (differences.some((value, index) => index > 0 && value * differences[index - 1] < 0)) {
    return emptySequence('OSCILLATORY');
  }
  if (Math.abs(differences.at(-1)) >= Math.abs(differences.at(-2))) {
    return emptySequence('DIVERGENT');
  }
  const observedOrders = [];
  for (let index = 0; index < differences.length - 1; index += 1) {
    const coarse = Math.abs(differences[index]);
    const fine = Math.abs(differences[index + 1]);
    if (!(coarse > 0) || !(fine > 0)) return emptySequence('PRE_ASYMPTOTIC');
    const order = Math.log(coarse / fine) / Math.log(definition.refinementRatio);
    if (!Number.isFinite(order) || !(order > 0)) return emptySequence('DIVERGENT');
    observedOrders.push(order);
  }
  return finish(values, observedOrders, definition.refinementRatio, definition);
}

/**
 * The same rules for any strictly refined meshes. meshSizes: h of each mesh, coarsest first (any unit; only the ratios
 * count). rules: { gciSafetyFactor, nearZeroAbsolute, orderStabilityRelativeTolerance }.
 */
export function classifySequence(values, meshSizes, rules) {
  if (values.length < 3 || values.length !== meshSizes.length) throw new RangeError('MESH_CONVERGENCE_NEEDS_THREE_MESHES');
  if (!values.every(Number.isFinite)) throw new RangeError('MESH_CONVERGENCE_VALUE_NOT_FINITE');
  const ratios = [];
  for (let index = 0; index < meshSizes.length - 1; index += 1) {
    const ratio = meshSizes[index] / meshSizes[index + 1];
    if (!(ratio > 1) || !Number.isFinite(ratio)) throw new RangeError('MESH_CONVERGENCE_MESHES_NOT_REFINED');
    ratios.push(ratio);
  }
  if (ratios.every((ratio) => Math.abs(ratio - ratios[0]) <= EQUAL_RATIO_TOLERANCE * ratios[0])) {
    return classifyConstantRatioSequence(values, { ...rules, refinementRatio: ratios[0] });
  }
  if (values.every((value) => Math.abs(value) <= rules.nearZeroAbsolute)) return emptySequence('NEAR_ZERO_SCALE_LIMITED');
  const differences = values.slice(1).map((value, index) => values[index] - value);
  if (differences.slice(-2).some((value) => Math.abs(value) <= rules.nearZeroAbsolute)) return emptySequence('NEAR_ZERO_FINE_DIFFERENCE');
  if (differences.some((value, index) => index > 0 && value * differences[index - 1] < 0)) return emptySequence('OSCILLATORY');
  const observedOrders = [];
  for (let index = 0; index < differences.length - 1; index += 1) {
    const order = observedOrderFor(Math.abs(differences[index] / differences[index + 1]), ratios[index], ratios[index + 1]);
    if (!(order > 0)) return emptySequence('DIVERGENT');
    observedOrders.push(order);
  }
  return finish(values, observedOrders, ratios.at(-1), rules);
}

/** The order p > 0 that makes f = f0 + C·h^p pass through three meshes, or NaN when there is none. */
export function observedOrderFor(changeRatio, coarseRatio, fineRatio) {
  if (!(changeRatio > Math.log(coarseRatio) / Math.log(fineRatio))) return NaN;
  const excess = (p) => (coarseRatio ** p - 1) / (1 - fineRatio ** -p) - changeRatio; // rises with p
  let low = 0;
  let high = 1;
  while (excess(high) < 0) {
    low = high;
    high *= 2;
    if (high > ORDER_CEILING) return ORDER_CEILING;
  }
  for (let step = 0; step < 200 && high - low > 1e-13 * high; step += 1) {
    const middle = (low + high) / 2;
    if (excess(middle) < 0) low = middle; else high = middle;
  }
  return (low + high) / 2;
}

function finish(values, observedOrders, fineRatio, rules) {
  const observedOrder = observedOrders.at(-1);
  let classification = 'MONOTONIC_CONVERGING';
  if (observedOrders.length > 1) {
    const minimum = Math.min(...observedOrders);
    const maximum = Math.max(...observedOrders);
    const scale = Math.max(Math.abs(observedOrder), 1e-15);
    classification = (maximum - minimum) / scale > rules.orderStabilityRelativeTolerance
      ? 'PRE_ASYMPTOTIC' : 'ASYMPTOTIC';
  }
  if (classification === 'PRE_ASYMPTOTIC') {
    return { ...emptySequence(classification), observedOrders, observedOrder };
  }
  const fine = values.at(-1);
  const medium = values.at(-2);
  const denominator = fineRatio ** observedOrder - 1;
  if (!(denominator > 0)) {
    return { ...emptySequence('PRE_ASYMPTOTIC'), observedOrders, observedOrder };
  }
  const correction = (fine - medium) / denominator;
  const gciFineAbsolute = rules.gciSafetyFactor * Math.abs(fine - medium) / denominator;
  return {
    classification,
    observedOrders,
    observedOrder,
    richardsonExtrapolatedValue: fine + correction,
    gciFineAbsolute,
    gciFinePercent: Math.abs(fine) > rules.nearZeroAbsolute
      ? 100 * gciFineAbsolute / Math.abs(fine) : null,
  };
}

function emptySequence(classification) {
  return {
    classification,
    observedOrders: [],
    observedOrder: null,
    richardsonExtrapolatedValue: null,
    gciFineAbsolute: null,
    gciFinePercent: null,
  };
}
