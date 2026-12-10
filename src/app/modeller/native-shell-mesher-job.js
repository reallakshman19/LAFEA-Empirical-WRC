import {nativeJointMeshSettings} from './native-joint-mesh-settings.js';
/** One current-source CAD packet + mesher settings; Gmsh remains the existing external tool. */
export function buildShellMesherJob(workspace,observed,document,baseSizeMm,areaRelativeTolerance){
 if(!Number.isFinite(baseSizeMm)||baseSizeMm<=0||!Number.isFinite(areaRelativeTolerance)||areaRelativeTolerance<=0)throw Error('Explicit positive base shell size and mesh area tolerance required');
 const sourceBinding=JSON.stringify(document),sourceRevision=document.revision,bodySizes={},jointTraces={},warnings=[];
 for(const e of workspace.bodies){
  const b=e.bundle;
  if(b.sourceBinding!==sourceBinding||b.sourceRevision!==sourceRevision)throw Error('Assembly settings belong to a different CAD source; reopen current source or export fresh CAD geometry');
  if(e.targetMeshSizeMm!=null){if(!Number.isFinite(e.targetMeshSizeMm)||e.targetMeshSizeMm<=0)throw Error('Invalid per-body target mesh size');bodySizes[b.bodyId]=e.targetMeshSizeMm;}
 }
 for(const [i,j] of workspace.joints.entries()){
  if(!j.nativeTraceSettings){warnings.push('Joint '+i+' has no native curve settings; ordinary meshing retained.');continue;}
  const req=nativeJointMeshSettings(workspace,observed,i,j.nativeTraceSettings);
  if(!Number.isFinite(j.maxOffsetMm)||j.maxOffsetMm<=0)throw Error('Explicit joint offset required');
  for(const [id,rows] of Object.entries(req.jointTraces)){jointTraces[id]??=[];jointTraces[id].push(...rows);}
 }
 return {schema:'native-shell-mesher-job/1',baseSizeMm,areaRelativeTolerance,settings:{schema:'native-shell-mesh-settings/1',sourceBinding,sourceRevision,bodySizes,jointTraces},warnings};
}
export function shellMesherJobPacket(packet,job){
 if(packet.idealization!=='shell'||packet.sourceBinding!==job.settings.sourceBinding||packet.revision!==job.settings.sourceRevision)throw Error('Combined mesher job differs from current native CAD packet');
 const ids=new Set(packet.bodyIds);
 if([...Object.keys(job.settings.bodySizes),...Object.keys(job.settings.jointTraces)].some(id=>!ids.has(id)))throw Error('Mesher settings reference body outside current native packet');
 return {...packet,nativeShellJob:job,warnings:[...packet.warnings,...job.warnings]};
}
export function unpackShellReturns(files){
 const rows=[];
 for(const f of files){
  if(f.schema==='native-shell-return-index/1')throw Error('Select one shell-return batch listed in the density index; the index is not a mesh.');
  if(f.schema==='native-shell-return-batch/1'){
   if(!Array.isArray(f.bundles)||f.bundles.some(b=>b.schema!=='local-stress-shell-mesh-handoff/1'||b.sourceBinding!==f.sourceBinding||b.sourceRevision!==f.sourceRevision))throw Error('Invalid source-bound shell return batch');
   rows.push(...f.bundles);
  }else rows.push(f);
 }
 if(new Set(rows.map(b=>b.schema==='local-stress-shell-mesh-handoff/1'?b.bodyId:b.bundle?.bodyId)).size!==rows.length)throw Error('Select one mesh density per body; import different density variants separately.');
 return rows;
}
