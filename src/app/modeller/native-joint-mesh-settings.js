import {hostJointTraces} from './native-shell-interior-trace.js';
/** Native curve settings preserve the selected source loops, not transient OCC tags. */
export function nativeJointMeshSettings(workspace,observed,index,settings){
 const joint=workspace.joints[index],{segments,toleranceMm,witnessSamples}=settings;
 if(!joint||!Number.isSafeInteger(segments)||segments<3||!Number.isSafeInteger(witnessSamples)||witnessSamples<3||!Number.isFinite(toleranceMm)||toleranceMm<=0)throw Error('Select joint and explicit native curve segment/sample counts and tolerance');
 const bodies=[joint.aBody,joint.bBody].map(id=>workspace.bodies.find(e=>e.bundle.bodyId===id));
 if(bodies.some(b=>!b)||bodies[0].bundle.sourceBinding!==bodies[1].bundle.sourceBinding||bodies[0].bundle.sourceRevision!==bodies[1].bundle.sourceRevision)throw Error('Joint bodies must share exact CAD source');
 const requests={};
 for(const [bodyId,loopId] of [[joint.aBody,joint.aLoop],[joint.bBody,joint.bLoop]]){
  const o=observed.find(b=>b.bodyId===bodyId),loop=(bodyId===joint.aBody?hostJointTraces(o):o?.loops??[]).find(l=>l.id===loopId);
  if(!o?.review.results[0].bound||!loop)throw Error('Inspect both current joint loops');
  requests[bodyId]=[{jointId:'joint-'+index,loopId,points:loop.points,segments,toleranceMm,witnessSamples,...(loop.kind==='interior'?{traceTopology:'interior',attachmentBodyId:joint.bBody}:{}),...(Number.isFinite(joint.maxOffsetMm)&&joint.maxOffsetMm>0?{maxOffsetMm:joint.maxOffsetMm}:{})}];
 }
 const bodySizes=Object.fromEntries(workspace.bodies.filter(b=>b.targetMeshSizeMm!=null&&b.bundle.sourceBinding===bodies[0].bundle.sourceBinding&&b.bundle.sourceRevision===bodies[0].bundle.sourceRevision).map(b=>[b.bundle.bodyId,b.targetMeshSizeMm]));
 if(Object.values(bodySizes).some(v=>!Number.isFinite(v)||v<=0))throw Error('Invalid body mesh size');
 return {schema:'native-shell-mesh-settings/1',sourceBinding:bodies[0].bundle.sourceBinding,sourceRevision:bodies[0].bundle.sourceRevision,bodySizes,jointTraces:requests};
}
