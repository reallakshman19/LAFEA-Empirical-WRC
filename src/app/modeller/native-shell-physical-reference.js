import {distributeBoundaryWrench} from './boundary-wrench.js';
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const average=ps=>mul(ps.reduce(add,[0,0,0]),1/ps.length);
export function shellReferencePosition(position,property,mode){
 if(mode===undefined||mode==='native-reference')return [...position];
 if(mode!=='wall-centre')throw Error('Unknown shell reference mode');
 const e=(property.outerOffsetMm+property.innerOffsetMm)/2;
 if(!Number.isFinite(e)||!property.director.every(Number.isFinite))throw Error('Invalid signed wall centre');
 return add(position,mul(property.director,e));
}
/** Transfer a declared pressure from a reconstructed physical wall triangle.
 * Equivalent nodal force couples preserve its force and moment about the actual wall centroid.
 * No inferred end thrust, follower load or exact curved traction integration. */
export function wallFacetPressure(wall,referenceNodes,pressure,sense){
 if(!Number.isFinite(pressure)||pressure<0||!['ALONG_ELEMENT_NORMAL','OPPOSITE_ELEMENT_NORMAL'].includes(sense))throw Error('Explicit pressure magnitude and direction required');
 const areaVector=mul(cross(sub(wall[1],wall[0]),sub(wall[2],wall[0])),.5);
 const areaMm2=Math.hypot(...areaVector);
 if(!(areaMm2>0))throw Error('Degenerate physical pressure facet');
 const ref=average(wall),force=mul(areaVector,pressure*(sense==='ALONG_ELEMENT_NORMAL'?1:-1));
 return {...distributeBoundaryWrench(referenceNodes,ref,force,[0,0,0]),areaMm2};
}
/** Linear physical-wall traction mapped to the five-DOF reference nodes.
 * Equal consistent triangle forces, tangent offset moments, and a conservative
 * force couple for the unavailable drilling component. */
export function physicalFacetGeneralizedLoads(wall,referenceNodes,pressure,sense){
 const check=wallFacetPressure(wall,referenceNodes,pressure,sense),f=mul(check.requestedForce,1/3);
 // Integral of N_i times the linear offset field: A/12*(2*e_i+e_j+e_k).
 // Dividing by the consistent force weight A/3 yields this effective offset.
 const offsets=wall.map((p,i)=>sub(p,referenceNodes[i].position)),totalOffset=offsets.reduce(add,[0,0,0]);
 const rows=referenceNodes.map((r,i)=>{
  const moment=cross(mul(add(totalOffset,offsets[i]),.25),f),m1=dot(moment,r.rotationBasis1),m2=dot(moment,r.rotationBasis2);
  const represented=add(mul(r.rotationBasis1,m1),mul(r.rotationBasis2,m2));
  return {id:r.id,force:[...f],m1,m2,represented,missing:sub(moment,represented)};
 });
 const missing=rows.reduce((s,r)=>add(s,r.missing),[0,0,0]);
 const correction=distributeBoundaryWrench(referenceNodes,check.reference,[0,0,0],missing);
 for(const [i,row] of rows.entries())row.force=add(row.force,correction.nodal[i].force);
 const appliedForce=rows.reduce((s,r)=>add(s,r.force),[0,0,0]);
 const appliedMoment=rows.reduce((s,r,i)=>add(s,add(cross(sub(referenceNodes[i].position,check.reference),r.force),r.represented)),[0,0,0]);
 return {...check,nodal:rows.map(({id,force,m1,m2})=>({id,force,m1,m2})),appliedForce,appliedMoment,forceResidual:sub(appliedForce,check.requestedForce),momentResidual:appliedMoment,drillingMomentRedistributed:missing,method:'linear consistent physical triangle traction and offset moments; residual drilling force couple'};
}
export function transferWallPressure(bundle,records,loads,sideFor){
 const nodes=new Map(bundle.nodes.map(([id,...p])=>[String(id),p])),props=new Map(bundle.nodeProperties.map(p=>[String(p.nodeId),p])),modelNodes=new Map(records.nodes.map(n=>[n.nodeId,n])),elements=new Map(records.elements.map(e=>[e.elementId,e]));
 const nodal=new Map(),evidence=[],remaining=[];
 for(const load of loads){
  const side=sideFor(load);
  if(side===null){remaining.push(load);continue;}
  if(!['inner','outer'].includes(side))throw Error('Explicit physical pressure wall side required');
  const e=elements.get(load.elementId);
  if(!e)throw Error('Pressure facet has no shell element');
  const ref=e.nodeIds.map(id=>({id,...modelNodes.get(id)}));
  const wall=e.nodeIds.map(id=>{const p=props.get(id);return add(nodes.get(id),mul(p.director,p[side+'OffsetMm']));});
  const n=cross(sub(wall[1],wall[0]),sub(wall[2],wall[0]));
  if(dot(n,average(e.nodeIds.map(id=>props.get(id).director)))<=0)throw Error('Reconstructed pressure wall orientation reversed');
  const w=physicalFacetGeneralizedLoads(wall,ref,load.pressure,load.sense);
  for(const f of w.nodal)nodal.set(f.id,add(nodal.get(f.id)??[0,0,0,0,0],[...f.force,f.m1,f.m2]));
  evidence.push({elementId:e.elementId,sourceReference:load.sourceReference,side,areaMm2:w.areaMm2,force:w.appliedForce,reference:w.reference,momentResidual:w.momentResidual,forceResidual:w.forceResidual,drillingMomentRedistributed:w.drillingMomentRedistributed,method:w.method,pressure:load.pressure});
 }
 return {remaining,nodalLoads:[...nodal].map(([id,f])=>({loadId:'wall-pressure:'+id,nodeId:id,fx:f[0],fy:f[1],fz:f[2],m1:f[3],m2:f[4],sourceReference:'physical-wall-pressure'})),evidence};
}
