/** Oriented shell boundary connectivity and physical wall-side reconstruction.
 * No automatic fixed/free or weld assumption. */
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const length=(a,b)=>Math.hypot(...sub(a,b));
const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
export function shellBoundaryTopology(triangles,nodes,properties){
 const edges=new Map();
 for(const ids of triangles)for(let i=0;i<3;i++){
  const a=ids[i],b=ids[(i+1)%3],key=edgeKey(a,b),old=edges.get(key);
  if(old){if(old.count!==1)throw Error('Nonmanifold shell edge');if(old.a===a)throw Error('Inconsistent shell winding across interior edge');old.count++;}
  else edges.set(key,{a,b,count:1});
 }
 const boundary=[...edges.values()].filter(e=>e.count===1),out=new Map(),incoming=new Map();
 for(const {a,b} of boundary){
  if(out.has(a)||incoming.has(b))throw Error('Branched shell boundary');
  out.set(a,b);incoming.set(b,a);
 }
 if([...out.keys()].some(id=>!incoming.has(id)))throw Error('Open or disconnected shell boundary chain');
 const loops=[],seen=new Set();
 const offset=(id,side)=>{const p=nodes.get(id),r=properties.get(id);return p.map((x,i)=>x+r[side]*r.director[i]);};
 for(const first of out.keys()){
  if(seen.has(first))continue;
  const nodeIds=[];let id=first,midLengthMm=0,outerLengthMm=0,innerLengthMm=0;
  do{
   if(seen.has(id)||!out.has(id))throw Error('Invalid shell boundary loop');
   seen.add(id);nodeIds.push(id);const next=out.get(id);
   midLengthMm+=length(nodes.get(id),nodes.get(next));
   outerLengthMm+=length(offset(id,'outerOffsetMm'),offset(next,'outerOffsetMm'));
   innerLengthMm+=length(offset(id,'innerOffsetMm'),offset(next,'innerOffsetMm'));
   id=next;
  }while(id!==first);
  loops.push({id:'edge-loop-'+(loops.length+1),nodeIds,midLengthMm,outerLengthMm,innerLengthMm,role:'unassigned',condition:'unassigned'});
 }
 return {loops,boundaryEdges:boundary.length,termination:'offset-reconstructed; physical cut/weld role not inferred'};
}
