/** Raw trace-adjacent FE samples in a common world frame, not extrapolated weld stress. */
const key=(a,b)=>JSON.stringify([a,b].sort());
const finite3=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const coords=[[0,0],[1,1],[2,2],[0,1],[1,2],[2,0]];
export function worldShellStress(s,frame){
 const {ex,ey}=frame,{sigmaX,sigmaY,tauXY}=s;
 if(!finite3(ex)||!finite3(ey)||![sigmaX,sigmaY,tauXY].every(Number.isFinite))throw Error('Invalid signed shell tensor or frame');
 return coords.map(([i,j])=>sigmaX*ex[i]*ex[j]+sigmaY*ey[i]*ey[j]+tauXY*(ex[i]*ey[j]+ey[i]*ex[j]));
}
export function recoverInterfaceTraceSamples(model,recovered,pairs,elements){
 if(!pairs.length)return [];
 const groups=new Map(),edges=new Map(),nodes=new Map(model.nodes.map(n=>[n.nodeId,n.position])),byRecovery=new Map(recovered.map(r=>[r.elementId,r]));
 for(const p of pairs){const id=p.jointId??'physical-shell-joint';if(!groups.has(id))groups.set(id,[]);groups.get(id).push(p);}
 const profiles=[];
 for(const [jointId,rows] of groups)for(const side of ['host','attachment']){
  const ids=rows.map(p=>p[side+'Node']);
  const profile={jointId,side,state:'recovered',tensorOrder:['xx','yy','zz','xy','yz','zx'],units:'MPa',positionUnits:'mm',meaning:'Raw adjacent facet integration samples; not stress extrapolation to the trace, structural stress linearization or weld stress.',edges:[]};
  if(ids.length<3||new Set(ids).size!==ids.length||ids.some(id=>!finite3(nodes.get(id)))){profile.state='unavailable';profile.reason='Invalid trace cycle';profiles.push(profile);continue;}
  for(let i=0;i<ids.length;i++){
   const a=ids[i],b=ids[(i+1)%ids.length],p=nodes.get(a),q=nodes.get(b);
   const edge={station:i,nodeIds:[a,b],midpointMm:p.map((v,k)=>(v+q[k])/2),lengthMm:Math.hypot(...p.map((v,k)=>v-q[k])),facets:[]};
   profile.edges.push(edge);const k=key(a,b),list=edges.get(k)??[];list.push({profile,edge});edges.set(k,list);
  }
  profiles.push(profile);
 }
 for(const e of elements){
  const matches=e.nodeIds.flatMap((id,i)=>edges.get(key(id,e.nodeIds[(i+1)%e.nodeIds.length]))??[]);
  if(!matches.length)continue;
  try{
   const r=byRecovery.get(e.elementId),frame=e.localFrame,points=e.nodeIds.map(id=>nodes.get(id)),weights=new Map(e.dktIntegrationPoints.map(p=>[p.integrationPointId,p.weight]));
   if(!r||!finite3(frame.ez)||points.some(p=>!finite3(p)))throw Error('Missing facet recovery coordinates');
   const facet={elementId:e.elementId,normal:frame.ez,membraneWorldMPa:worldShellStress(r.membraneStress,frame),samples:r.integrationPoints.map(p=>{
    const weight=weights.get(p.integrationPointId);
    if(!finite3(p.barycentric)||!Number.isFinite(weight)||weight<=0)throw Error('Invalid integration coordinates or weight');
    const position=points[0].map((_,k)=>points.reduce((s,v,i)=>s+v[k]*p.barycentric[i],0));
    return {pointId:p.integrationPointId,referencePositionMm:position,weight,surfaces:p.surfaces.map(s=>({surface:s.surface,offsetMm:s.z,worldStressMPa:worldShellStress(s.combinedStress,frame),vonMisesMPa:s.vonMises}))};
   })};
   for(const {edge} of matches)edge.facets.push(facet);
  }catch(e){for(const {profile} of matches){profile.state='partial';profile.reason=String(e.message??e);}}
 }
 for(const profile of profiles){
  profile.missingEdges=profile.edges.filter(e=>!e.facets.length).length;
  profile.facetIncidences=profile.edges.reduce((n,e)=>n+e.facets.length,0);
  if(profile.missingEdges&&profile.state==='recovered'){profile.state='partial';profile.reason='Missing adjacent facet samples';}
 }
 return profiles;
}
