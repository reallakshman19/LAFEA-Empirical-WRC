/** Advisory dimensions in mm and mm²; never used to accept a mesh. */
export function healthThresholds(meshSize) {
  if (meshSize === '') return {edgeMm: 0.5, faceMm2: 0.25};
  const size = Number(meshSize);
  const edgeMm = size / 2, faceMm2 = edgeMm ** 2;
  if (!Number.isFinite(size) || edgeMm <= 0 || !Number.isFinite(faceMm2) || faceMm2 <= 0) {
    throw Error('Enter a positive mesh size or leave it blank.');
  }
  return {edgeMm, faceMm2};
}
export function classifyGeometry(metrics, thresholds) {
  const {valid, solids, minEdgeMm, minFaceMm2} = metrics;
  const findings = [];
  if (!valid) findings.push('OpenCascade reports invalid geometry.');
  if (solids !== 1) findings.push('Expected one solid, found ' + solids + '.');
  if (minEdgeMm !== null && minEdgeMm < thresholds.edgeMm) findings.push('Shortest edge is below the length threshold.');
  if (minFaceMm2 !== null && minFaceMm2 < thresholds.faceMm2) findings.push('Smallest face is below the area threshold.');
  const state = !valid || solids !== 1 ? 'invalid' : findings.length ? 'warning' : 'ok';
  return {state, findings};
}
