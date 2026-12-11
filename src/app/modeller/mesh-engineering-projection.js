import {returnedMeshes} from './mesh-return-format.js';
/** Explicit engineering intent mapped to returned mesh groups, not inferred solver properties. */
export function projectMeshEngineering(bundle,review,snapshot){
 const warnings=[],groups=[],loads=[],shellBoundaries=[];
 const current=review.currentSource&&snapshot.revision===review.currentRevision;
 const audits=new Map(review.results.map(r=>[r.id,r])),assignments=snapshot.assignments??[];
 for(const mesh of returnedMeshes(bundle)){
  const audit=audits.get(mesh.bodyId);
  for(const loop of audit?.audit?.termination?.loops??[])shellBoundaries.push({bodyId:mesh.bodyId,...loop,sourceRevision:snapshot.revision,state:audit.bound?'source-bound':'unbound'});
  const targets=[{id:mesh.bodyId,kind:'body',idealization:mesh.idealization??'solid',entityCount:mesh.tetrahedra?.length??mesh.triangles?.length??0},...(mesh.regions??[]).map(r=>({id:r.id,kind:'region',entityCount:r.triangles?.length??0,state:r.state}))];
  for(const target of targets){
   const found=assignments.filter(a=>a.target===target.id);
   const state=!current||!audit?.bound||(target.kind==='region'&&target.state!=='mapped')?'unbound':found.length===1?'explicit':found.length?'ambiguous':'unassigned';
   if(state==='ambiguous')warnings.push(target.id+': multiple assignments; no automatic precedence');
   if(state==='unassigned')warnings.push(target.id+': no explicit material/thickness assignment');
   groups.push({...target,bodyId:mesh.bodyId,state,assignmentIds:found.map(a=>a.id),...(state==='explicit'?{material:found[0].material,thicknessMm:found[0].thicknessMm,...(found[0].materialId&&found[0].properties?{materialId:found[0].materialId,properties:found[0].properties}:{})}:{}),physicalCorrespondence:audit?.correspondence?.state??'unavailable'});
  }
 }
 for(const l of snapshot.geometryTransfers??[]){
  const ids=[l.sourceIds?.host,l.sourceIds?.attachment],available=ids.every(id=>id&&audits.get(id)?.bound);
  loads.push({id:l.id,state:current&&available&&l.state==='mapped'?'nominal-input':'unbound',sourceIds:l.sourceIds,reference:l.reference,application:l.application,global:l.global,hostLocal:l.hostLocal,units:l.units,regions:l.regions,distribution:'not-applied'});
 }
 return {schema:'local-stress-mesh-engineering-projection/1',sourceRevision:snapshot.revision,groups,loads,shellBoundaries,warnings,solverReady:false,limitations:['Entity groups reference actual mesh body and region IDs; linked material definitions are retained when explicitly assigned; no solver properties inferred.','Nominal resultants only; no pressure, weld/contact law or nodal distribution inferred.']};
}
