/** Exact kinematic elimination for disjoint, nonparallel five-DOF shell node pairs.
 * Shared translation and spatial rotation are interface variables, not drilling stiffness.
 * q_full = T q_reduced. Supports are eliminated exactly; no penalty springs.
 */
import {DOFS} from './constants.js';
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const axes=[[1,0,0],[0,1,0],[0,0,1]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export function buildOffsetTransform(nodes,pairs,fixedIds,tolerance,constraints=[]){
  const byId=new Map(nodes.map((n,i)=>[n.nodeId,{n,i}]));
  if(byId.size!==nodes.length||(pairs.length>0&&(!Number.isFinite(tolerance)||tolerance<=0)))throw Error('Invalid coupling source');
  const fixed=new Set(fixedIds),used=new Set(),rows=Array.from({length:5*nodes.length},()=>[]);
  if([...fixed].some(id=>!byId.has(id)))throw Error('Unknown support node');
  const prescribed=new Map();
  for(const c of constraints){if(!byId.has(c.nodeId)||!DOFS.includes(c.dof)||c.value!==0)throw Error('Unsupported prescribed offset-shell DOF');const set=prescribed.get(c.nodeId)??new Set();set.add(c.dof);prescribed.set(c.nodeId,set);}
  const restrained=id=>fixed.has(id)||prescribed.has(id);
  let size=0;
  const set=(i,j,coeffs)=>{rows[5*i+j]=coeffs.filter(([,v])=>v!==0);};
  for(const pair of pairs){
    const h=byId.get(pair.hostNode),t=byId.get(pair.attachmentNode);
    if(!h||!t||h===t||used.has(pair.hostNode)||used.has(pair.attachmentNode)||restrained(pair.hostNode)||restrained(pair.attachmentNode))throw Error('Invalid or repeated interface node');
    const d=pair.offset;
    if(!Array.isArray(d)||d.length!==3||!d.every(Number.isFinite)||Math.hypot(...sub(d,sub(t.n.position,h.n.position)))>tolerance)throw Error('Interface offset does not match source coordinates');
    if(Math.hypot(...cross(h.n.director,t.n.director))<=tolerance)throw Error('Parallel shell directors require a different joint formulation');
    const start=size;size+=6;
    for(const [entry,offset] of [[h,[0,0,0]],[t,d]]){
      for(let j=0;j<3;j++)set(entry.i,j,[[start+j,1],...axes.map((a,k)=>[start+3+k,cross(a,offset)[j]])]);
      for(const [j,b] of [[3,entry.n.rotationBasis1],[4,entry.n.rotationBasis2]])set(entry.i,j,b.map((v,k)=>[start+3+k,v]));
    }
    used.add(pair.hostNode);used.add(pair.attachmentNode);
  }
  for(const [i,n] of nodes.entries()){
    if(fixed.has(n.nodeId)||used.has(n.nodeId))continue;
    for(let j=0;j<5;j++)if(!prescribed.get(n.nodeId)?.has(DOFS[j]))set(i,j,[[size++,1]]);
  }
  return {size,rows};
}
export function expandOffset(transform,q){return transform.rows.map(row=>row.reduce((s,[i,v])=>s+v*q[i],0));}
export function reduceOffset(transform,f){
  const result=Array(transform.size).fill(0);
  transform.rows.forEach((row,i)=>row.forEach(([j,v])=>{result[j]+=v*f[i];}));
  return result;
}
/** Element-level congruence T_e^T K_e T_e; only local active reduced columns. */
export function reduceElement(transform,indices,K){
  const ids=[...new Set(indices.flatMap(i=>transform.rows[i].map(([j])=>j)))].sort((a,b)=>a-b);
  const ix=new Map(ids.map((v,i)=>[v,i])),n=ids.length;
  const localMatrix=Array.from({length:n},()=>Array(n).fill(0));
  for(let a=0;a<indices.length;a++)for(let b=0;b<indices.length;b++)for(const [i,u] of transform.rows[indices[a]])for(const [j,v] of transform.rows[indices[b]])localMatrix[ix.get(i)][ix.get(j)]+=u*K[a][b]*v;
  return {indices:ids,localMatrix};
}
