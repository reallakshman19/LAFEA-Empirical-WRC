/** Match explicitly selected loop pairs. No weld or nearest-body discovery.
 * Nonmatching discretizations stay as draft interface intent. */
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const distance=(a,b)=>Math.hypot(...sub(a,b));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const bodyNodeId=(body,id)=>JSON.stringify([body,String(id)]);
export function nativeLoopPairs(a,b,joint,stationPairs=null){
 const {maxOffsetMm,directorSinTolerance}=joint;
 if(!Number.isFinite(maxOffsetMm)||maxOffsetMm<=0||!Number.isFinite(directorSinTolerance)||directorSinTolerance<=0||directorSinTolerance>=1)throw Error('Enter positive joint offset and director sine tolerances (sine < 1)');
 if(a.bodyId===b.bodyId||a.nodes.length!==b.nodes.length||a.nodes.length<3)throw Error('Joint requires different bodies and equally discretized loops');
 const nearest=(p,rows)=>{
  let best=Infinity,second=Infinity,index=-1;
  for(const [i,q] of rows.entries()){const d=distance(p.position,q.position);if(d<best){second=best;best=d;index=i;}else if(d<second)second=d;}
  if(best>maxOffsetMm||second-best<=Number.EPSILON*Math.max(1,best,second)*64)throw Error('Ambiguous or distant interface node correspondence');
  return index;
 };
 const n=a.nodes.length;
 let order;
 if(stationPairs!==null){
  const host=new Map(a.nodes.map((p,i)=>[p.id,i])),attachment=new Map(b.nodes.map((p,i)=>[p.id,i]));
  if(host.size!==n||attachment.size!==n||!Array.isArray(stationPairs)||stationPairs.length!==n||stationPairs.some(p=>!Array.isArray(p)||p.length!==2||!host.has(p[0])||!attachment.has(p[1])))throw Error('Native correspondence does not cover current joint identities');
  const byHost=new Map(stationPairs);if(byHost.size!==n)throw Error('Duplicate native host station');
  order=a.nodes.map(p=>attachment.get(byHost.get(p.id)));
  if(new Set(order).size!==n||order.some(i=>i===undefined))throw Error('Native correspondence is not one-to-one');
 }else{
  order=a.nodes.map(p=>nearest(p,b.nodes));
  if(new Set(order).size!==n||order.some((i,k)=>nearest(b.nodes[i],a.nodes)!==k))throw Error('Joint pairing is not mutually one-to-one');
 }
 const direction=(order[1]-order[0]+n)%n;
 if(![1,n-1].includes(direction)||order.some((i,k)=>(order[(k+1)%n]-i+n)%n!==direction))throw Error('Interface pairs do not preserve cyclic adjacency');
 return order.map((i,k)=>{
  const h=a.nodes[k],t=b.nodes[i],offset=sub(t.position,h.position),gap=Math.hypot(...offset);
  if(!Number.isFinite(gap)||gap>maxOffsetMm)throw Error('Native joint station offset exceeds declared limit');
  if(Math.hypot(...cross(h.director,t.director))<=directorSinTolerance)throw Error('Parallel directors need another joint formulation');
  return {hostNode:bodyNodeId(a.bodyId,h.id),attachmentNode:bodyNodeId(b.bodyId,t.id),offset};
 });
}
/** Finite geometric witness between old and new boundary polygons. */
function segmentDistance(p,a,b){
 const d=sub(b,a),v=sub(p,a),dd=d.reduce((s,x)=>s+x*x,0);
 const u=dd?Math.max(0,Math.min(1,v.reduce((s,x,i)=>s+x*d[i],0)/dd)):0;
 return distance(p,a.map((x,i)=>x+u*d[i]));
}
export function loopDistance(a,b){
 let worst=0;
 for(const [from,to] of [[a,b],[b,a]])for(let i=0;i<from.length;i++){
  const p=from[i],q=from[(i+1)%from.length];
  for(const x of [p,p.map((v,k)=>(v+q[k])/2)]){
   let nearest=Infinity;for(let j=0;j<to.length;j++)nearest=Math.min(nearest,segmentDistance(x,to[j],to[(j+1)%to.length]));
   worst=Math.max(worst,nearest);
  }
 }
 return worst;
}
export function reconcileLoopIds(oldLoops,newLoops,toleranceMm){
 if(!Number.isFinite(toleranceMm)||toleranceMm<=0)throw Error('Explicit positive remesh tolerance required');
 const proposals=oldLoops.map(a=>({oldId:a.id,candidates:newLoops.filter(b=>loopDistance(a.points,b.points)<=toleranceMm).map(b=>b.id)}));
 return proposals.map(p=>({oldId:p.oldId,newId:p.candidates.length===1&&proposals.filter(q=>q.candidates.includes(p.candidates[0])).length===1?p.candidates[0]:null,candidates:p.candidates}));
}
