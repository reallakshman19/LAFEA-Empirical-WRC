/** Recover actual kinematic-constraint reactions, not a local weld constitutive law. */
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sum=rows=>rows.reduce(add,[0,0,0]);
const vec=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
export function recoverInterfaceResultants(nodes,pairs,reaction){
 if(reaction.length!==5*nodes.length||!reaction.every(Number.isFinite))throw Error('Invalid full shell reaction vector');
 const byId=new Map(nodes.map((n,i)=>[n.nodeId,{n,i}])),groups=new Map(),seen=new Set();
 for(const p of pairs){
  if(!byId.has(p.hostNode)||!byId.has(p.attachmentNode)||p.hostNode===p.attachmentNode||seen.has(p.hostNode)||seen.has(p.attachmentNode))throw Error('Invalid or repeated reaction interface identity');
  seen.add(p.hostNode);seen.add(p.attachmentNode);
  const id=p.jointId??'physical-shell-joint';
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(p);
 }
 const nodal=(id,reference)=>{
  const {n,i}=byId.get(id),f=reaction.slice(5*i,5*i+3),m=add(mul(n.rotationBasis1,reaction[5*i+3]),mul(n.rotationBasis2,reaction[5*i+4]));
  return {nodeId:id,force:f,nodalMoment:m,moment:add(m,cross(sub(n.position,reference),f))};
 };
 return [...groups].map(([jointId,rows])=>{
  const specified=rows[0].resultReference;
  if((specified!=null&&!vec(specified))||rows.some(p=>JSON.stringify(p.resultReference??null)!==JSON.stringify(specified??null)))throw Error('Inconsistent interface resultant reference');
  const reference=specified??[0,0,0],host=rows.map(p=>nodal(p.hostNode,reference)),attachment=rows.map(p=>nodal(p.attachmentNode,reference));
  const totals=items=>({force:sum(items.map(x=>x.force)),moment:sum(items.map(x=>x.moment))});
  const h=totals(host),a=totals(attachment);
  return {jointId,reference,referenceBasis:specified?'designer-world-point':'global-origin',pairCount:rows.length,host:h,attachment:a,forceResidual:add(h.force,a.force),momentResidual:add(h.moment,a.moment),nodeReactions:rows.map((p,i)=>({host:host[i],attachment:attachment[i]})),meaning:'K u - f on each shell; ideal joint action/reaction, not weld stress'};
 });
}
export function recoverInterfaceStress(model,recovered,pairs){
 const sideByNode=new Map();
 for(const p of pairs){const id=p.jointId??'physical-shell-joint';sideByNode.set(p.hostNode,{id,side:'host'});sideByNode.set(p.attachmentNode,{id,side:'attachment'});}
 const result=new Map(),byElement=new Map(recovered.map(e=>[e.elementId,e]));
 const vm=s=>Math.sqrt(Math.max(0,s.sigmaX**2-s.sigmaX*s.sigmaY+s.sigmaY**2+3*s.tauXY**2));
 for(const e of model.elements){
  const memberships=new Map(e.nodeIds.map(id=>sideByNode.get(id)).filter(Boolean).map(m=>[JSON.stringify([m.id,m.side]),m]));
  const r=byElement.get(e.elementId);if(!r)continue;
  for(const [key,m] of memberships){
   if(!result.has(key))result.set(key,{jointId:m.id,side:m.side,facetCount:0,membranePeak:null,bendingPeak:null,surfacePeak:null});
   const out=result.get(key);out.facetCount++;
   const peak=(field,value,surface,point)=>{if(Number.isFinite(value)&&(!out[field]||value>out[field].vonMises))out[field]={elementId:e.elementId,surface,point,vonMises:value};};
   peak('membranePeak',vm(r.membraneStress),'MEMBRANE',null);
   for(const p of r.integrationPoints)for(const s of p.surfaces){peak('bendingPeak',vm(s.bendingStress),s.surface,p.integrationPointId);peak('surfacePeak',s.vonMises,s.surface,p.integrationPointId);}
  }
 }
 return [...result.values()];
}
