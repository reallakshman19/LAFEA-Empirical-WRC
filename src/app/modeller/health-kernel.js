import {measureArea} from 'replicad';
import {classifyGeometry} from './health-rules.js';

function minimum(shapes, measure) {
  let min = null;
  try {
    for (const shape of shapes) {
      const value = measure(shape);
      if (!Number.isFinite(value) || value < 0) throw Error('Native subshape measurement unavailable.');
      if (min === null || value < min) min = value;
    }
    return min;
  } finally {
    for (const shape of shapes) shape.delete();
  }
}
function countSolids(oc, shape) {
  const {TopAbs_SOLID, TopAbs_SHAPE} = oc.TopAbs_ShapeEnum;
  if (shape.wrapped.ShapeType() === TopAbs_SOLID) return 1;
  const explorer = new oc.TopExp_Explorer_2(shape.wrapped, TopAbs_SOLID, TopAbs_SHAPE);
  try {
    let count = 0;
    for (; explorer.More(); explorer.Next()) count++;
    return count;
  } finally { explorer.delete(); }
}
export function inspectGeometry(oc, request, current, diagnostics) {
  const errors = new Map(diagnostics);
  const {thresholds, bodyIds} = request;
  const results = bodyIds.map(id => {
    const shape = current.get(id)?.shape;
    const unavailable = reason => ({id, state:'unavailable', findings:[reason]});
    if (!shape) return unavailable(errors.get(id) ?? 'No current native body was built.');
    let analyzer;
    try {
      analyzer = new oc.BRepCheck_Analyzer(shape.wrapped, true, false);
      const valid = analyzer.IsValid_2(), solids = countSolids(oc, shape);
      const metrics = {valid, solids,
        minEdgeMm:minimum(shape.edges, edge => edge.length),
        minFaceMm2:minimum(shape.faces, measureArea)};
      return {id, metrics, ...classifyGeometry(metrics, thresholds)};
    } catch (error) {
      return unavailable(String(error?.message ?? error));
    } finally { analyzer?.delete(); }
  });
  return {id:request.id, thresholds, results};
}
