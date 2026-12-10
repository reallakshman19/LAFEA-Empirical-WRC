const plus=(a,b)=>a.map((x,i)=>x+b[i]),minus=(a,b)=>a.map((x,i)=>x-b[i]),scale=(a,s)=>a.map(x=>x*s);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v);if(!(n>0))throw Error('Degenerate interface local frame');return scale(v,1/n);};
/** Tributary line resultants on the ordered host reference loop.
 * Forces N/mm, moments N mm/mm; not a weld stress or code classification. */
export function interfaceLineResultants(nodes,group){
 const byId=new Map(nodes.map(n=>[n.nodeId,n])),rows=group.nodeReactions;
 if(rows.length<3)return {state:'unavailable',reason:'At least three ordered loop stations required'};
 try{
  const points=rows.map(r=>byId.get(r.host.nodeId).position);
  const lengths=points.map((p,i)=>Math.hypot(...minus(points[(i+1)%points.length],p)));
  if(lengths.some(l=>!(l>0)))throw Error('Degenerate interface station spacing');
  const values=rows.map((r,i)=>{
   const p=points[i],prev=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length];
   const normal=unit(byId.get(r.host.nodeId).director);
   const raw=minus(next,prev),tangent=unit(minus(raw,scale(normal,dot(raw,normal)))),across=unit(cross(normal,tangent));
   const L=(lengths[(i+lengths.length-1)%lengths.length]+lengths[i])/2;
   const basis=[tangent,across,normal],local=v=>basis.map(b=>dot(b,v)/L);
   const side=s=>{const m=plus(s.nodalMoment,cross(minus(byId.get(s.nodeId).position,p),s.force));return {nodeId:s.nodeId,forcePerMm:local(s.force),momentPerMm:local(m),force:s.force,momentAtStation:m};};
   return {station:i,position:p,tributaryLengthMm:L,basis,host:side(r.host),attachment:side(r.attachment)};
  });
  return {state:'recovered',lengthMm:lengths.reduce((s,x)=>s+x,0),basisMeaning:['ordered-tangent','host-in-plane-across','host-director'],units:{force:'N/mm',moment:'N mm/mm'},stations:values,meaning:'mesh-dependent line resultants on host trace; no weld throat or stress linearization'};
 }catch(e){return {state:'unavailable',reason:e.message};}
}
