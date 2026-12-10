/** Native interior joint trace must be a real two-sided edge cycle of the returned shell.
 * No proximity-based welding or conversion of an exterior opening into an interior trace. */
const key=(a,b)=>a<b?a+':'+b:b+':'+a;
export function inspectInteriorTraces(bundle){
 const rows=(bundle.nativeJointTraces??[]).filter(t=>t.traceTopology==='interior');
 if(!rows.length)return [];
 const counts=new Map(),boundaryNodes=new Set(),points=new Map(bundle.nodes.map(([id,...p])=>[id,p]));
 const dirs=new Map(bundle.nodeProperties.map(p=>[p.nodeId,p.director]));
 for(const tri of bundle.triangles)for(let i=0;i<3;i++){
  const a=tri[i],b=tri[(i+1)%3],k=key(a,b),r=counts.get(k)??{a,b,count:0};r.count++;counts.set(k,r);
 }
 for(const r of counts.values())if(r.count===1){boundaryNodes.add(r.a);boundaryNodes.add(r.b);}
 const valid=[];
 for(const t of rows){
  const ids=t.nodeIds,stations=t.stations,tol=t.toleranceMm;
  if(t.state!=='native-trace-meshed'||!t.commonStationPlan||typeof t.jointId!=='string'||!t.jointId||
     typeof t.attachmentBodyId!=='string'||t.attachmentBodyId===bundle.bodyId||
     rows.filter(r=>r.jointId===t.jointId).length!==1||
     !Array.isArray(ids)||ids.length<3||new Set(ids).size!==ids.length||!Array.isArray(stations)||stations.length!==ids.length||
     t.actualSegments!==ids.length||t.requestedSegments!==ids.length||!Number.isFinite(tol)||tol<=0)continue;
  if(stations.some(p=>!Array.isArray(p)||p.length!==4||!Number.isSafeInteger(p[0])))continue;
  const byId=new Map(stations.map(([id,...p])=>[id,p]));
  if(byId.size!==ids.length||ids.some((id,i)=>{
   const p=points.get(id),q=byId.get(id),d=dirs.get(id);
   return boundaryNodes.has(id)||counts.get(key(id,ids[(i+1)%ids.length]))?.count!==2||
    !p||!d||q?.length!==3||!q.every(Number.isFinite)||Math.hypot(...p.map((v,k)=>v-q[k]))>tol;
  }))continue;
  const ps=ids.map(id=>points.get(id));
  const midLengthMm=ps.reduce((n,p,i)=>n+Math.hypot(...p.map((v,k)=>v-ps[(i+1)%ps.length][k])),0);
  if(!Number.isFinite(midLengthMm)||midLengthMm<=0)continue;
  valid.push({id:'interior-trace:'+t.jointId,kind:'interior',nativeJointId:t.jointId,attachmentBodyId:t.attachmentBodyId,
   nodeIds:[...ids],points:ps,nodes:ids.map(id=>({id,position:points.get(id),director:dirs.get(id)})),midLengthMm});
 }
 return valid;
}
export function hostJointTraces(observation){
 return [...(observation?.loops??[]),...(observation?.interiorTraces??[])];
}
export function validateJointTraceKinds(joint,host,attachment){
 if(!host||!attachment||attachment.kind==='interior')throw Error('Joint requires current host trace and attachment boundary');
 if(host.kind==='interior'){
  if(joint.hostTraceKind!=='interior'||host.attachmentBodyId!==joint.bBody)throw Error('Explicit interior host trace and matching attachment body required');
  return 'interior';
 }
 if(joint.hostTraceKind==='interior')throw Error('Interior host joint cannot use an exterior boundary');
 return 'boundary';
}
