import {surfaceFrame} from './surface-frame.js';
import {feLimitFields,readFeLimits} from './fe-limits.js';

const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export const physicalShellFields=[['patchRadius','Radius of the fine mesh about the attachment (mm)'],['sectors','Circumferential sectors'],['hostRings','Host radial intervals'],['tubeRings','Attachment axial intervals'],['hostE','Host elastic modulus (MPa)'],['hostNu','Host Poisson ratio'],['tubeE','Attachment elastic modulus (MPa)'],['tubeNu','Attachment Poisson ratio'],['pressure','Internal pressure (MPa)']];
const optional=Object.freeze({optional:true});
/** Optional: straight pipe past the host's drawn ends (physical-shell-host.js), then the limits of fe-limits.js. */
export const physicalShellOptionalFields=[['beyondEnds','Straight pipe beyond each end of the host (mm); blank: the host ends as drawn',undefined,optional],...feLimitFields];
export function physicalShellOperation(p,inputs){
  if(inputs.length!==1||inputs[0]?.kind!=='local-load')throw Error('Select local load case');
  const settings=Object.fromEntries(physicalShellFields.map(([k])=>[k,p[k]]));
  if(!Object.values(settings).every(Number.isFinite)||!['fixed','free'].includes(p.boundary)||!['included','excluded','not-applicable'].includes(p.thrustBasis))throw Error('Enter explicit mesh, material, pressure, boundary and thrust settings');
  if(p.patchRadius<=0||!Number.isSafeInteger(p.sectors)||p.sectors<8||p.sectors%4!==0||![p.hostRings,p.tubeRings].every(n=>Number.isSafeInteger(n)&&n>0)||p.hostE<=0||p.tubeE<=0||p.hostNu<=-1||p.hostNu>=.5||p.tubeNu<=-1||p.tubeNu>=.5||p.pressure<0)throw Error('Invalid local shell preparation settings');
  const beyondEnds=p.beyondEnds??0;
  if(!(Number.isFinite(beyondEnds)&&beyondEnds>=0))throw Error('The straight pipe beyond the ends must be zero or more, or blank');
  return {kind:'physical-shell',...settings,boundary:p.boundary,thrustBasis:p.thrustBasis,beyondEnds,limits:readFeLimits(p)};
}
/** Native cylinder/torus implicit residual and inverse surface coordinates. */
export function hostCoordinates(host,point,placement){
  const [x,y,z]=point,r=Math.hypot(x,y);
  if(host.path.kind==='line-path')return {radius:r,station:z/host.path.length,azimuth:deg(Math.atan2(y,x))};
  const angle=rad(placement.station*host.path.angle),theta=angle+wrap(Math.atan2(y,x)-angle);
  return {radius:Math.hypot(r-host.path.radius,z),station:theta/rad(host.path.angle),azimuth:deg(Math.atan2(z,r-host.path.radius))};
}
function onHost(host,placement,frame,offset,radius){
  const base=add(frame.point,offset);
  const pointAt=z=>add(base,scale(frame.normal,z));
  const residual=z=>hostCoordinates(host,pointAt(z),placement).radius-radius;
  let lo=-host.section.outer*.5,hi=host.section.outer*.5;
  if(!(residual(lo)<0&&residual(hi)>0))throw Error('Local projection is not a unique near-side crossing within the supported patch');
  for(let i=0;i<64;i++){const mid=(lo+hi)/2;if(residual(mid)>0)hi=mid;else lo=mid;}
  const z=(lo+hi)/2,point=pointAt(z),c=hostCoordinates(host,point,placement);
  if(c.station<0||c.station>1)throw Error('Local patch crosses native host end');
  const basis=surfaceFrame(host,{station:c.station,azimuth:c.azimuth,offset:0,inclination:0,roll:0});
  return {point,z,director:basis.normal,b1:basis.tangent,b2:basis.transverse};
}
/** Exact wrench distribution on a circular free-end ring using force couples only.
 * M about reference B is transferred to ring center C before distributing forces.
 */
export function distributeRingWrench(nodes,reference,wrench,axis,radius){
  const n=nodes.length,center=scale(nodes.reduce((s,p)=>add(s,p.position),[0,0,0]),1/n);
  const F=[wrench.Fx,wrench.Fy,wrench.Fz],M=[wrench.Mx,wrench.My,wrench.Mz];
  const atCenter=sub(M,cross(sub(center,reference),F));
  const parallel=scale(axis,dot(atCenter,axis)),perp=sub(atCenter,parallel);
  const effective=add(parallel,scale(perp,2));
  return nodes.map(node=>({nodeId:node.nodeId,force:add(scale(F,1/n),scale(cross(effective,sub(node.position,center)),1/(n*radius**2)))}));
}
/** Actual native midsurface coordinates; separate shell directors at sharp joints.
 * This is a mesh-preparation artifact, NOT a coupled canonical solver source.
 */
export function preparePhysicalShell(host,placement,tube,intent,load,s,worldFrame=null){
  if(host?.kind!=='annular-sweep'||!['line-path','arc-path'].includes(host.path.kind)||tube?.kind!=='annular-sweep'||tube.path.kind!=='line-path'||placement.inclination!==0)throw Error('Preparation supports radial hollow straight attachments on native cylinder or elbow');
  if(!['external','penetrating'].includes(intent)||load?.state!=='mapped')throw Error('Matching attachment intent and mapped load required');
  if(intent==='penetrating'&&s.pressure>0&&s.thrustBasis==='not-applicable')throw Error('Declare pressure thrust basis');
  const R=(host.section.outer+host.section.inner)/2,a=(tube.section.outer+tube.section.inner)/2;
  if(!(s.patchRadius>tube.section.outer&&s.patchRadius<R/2))throw Error('Patch must surround attachment and stay within near-side projection range');
  const frame=surfaceFrame(host,placement),n=s.sectors,th=host.section.outer-host.section.inner,tt=tube.section.outer-tube.section.inner;
  const nodes=[],elements=[],pairs=[],cutNodes=[],freeNodes=[];
  const radial=i=>add(scale(frame.x,Math.cos(2*Math.PI*i/n)),scale(frame.y,Math.sin(2*Math.PI*i/n)));
  const put=(id,position,director,b1,b2,sourceReference)=>{
    const node={nodeId:id,position,director,rotationBasis1:b1,rotationBasis2:b2,sourceReference};nodes.push(node);return node;
  };
  const elem=(id,ids,part,t)=>elements.push({elementId:id,nodeIds:ids,materialId:part,thickness:t,sourceReference:part});
  const quad=(id,p,q,r,t,part,thickness)=>{elem(id+'a',[p,q,r],part,thickness);elem(id+'b',[p,r,t],part,thickness);};
  const h=(j,i)=>'H'+j+':'+(i%n),t=(j,i)=>'T'+j+':'+(i%n);
  for(let j=0;j<=s.hostRings;j++)for(let i=0;i<n;i++){
    const r=a+(s.patchRadius-a)*j/s.hostRings;
    const hit=onHost(host,placement,frame,scale(radial(i),r),R);
    put(h(j,i),hit.point,hit.director,hit.b1,hit.b2,'host');
    if(j===s.hostRings)cutNodes.push(h(j,i));
  }
  for(let j=0;j<s.hostRings;j++)for(let i=0;i<n;i++)quad('H'+j+':'+i,h(j,i),h(j,i+1),h(j+1,i+1),h(j+1,i),'host',th);
  // External attachment does not remove host wall. Penetrating case retains a shell opening idealization.
  if(intent==='external'){
    const hit=onHost(host,placement,frame,[0,0,0],R);
    put('HC',hit.point,hit.director,hit.b1,hit.b2,'host');
    for(let i=0;i<n;i++)elem('HC'+i,['HC',h(0,i+1),h(0,i)],'host',th);
  }
  const end=placement.offset+tube.path.length;
  for(let i=0;i<n;i++){
    const direction=radial(i),offset=scale(direction,a);
    const outer=onHost(host,placement,frame,offset,host.section.outer);
    if(outer.z<placement.offset||outer.z>=end)throw Error('Trimmed attachment does not span the local junction');
    for(let j=0;j<=s.tubeRings;j++){
      const z=outer.z+(end-outer.z)*j/s.tubeRings;
      const point=add(add(frame.point,offset),scale(frame.normal,z));
      const node=put(t(j,i),point,direction,frame.normal,cross(direction,frame.normal),'attachment');
      if(j===s.tubeRings)freeNodes.push(node);
    }
    const hostPoint=nodes[i].position,rootPoint=nodes[nodes.length-s.tubeRings-1].position;
    pairs.push({hostNode:h(0,i),attachmentNode:t(0,i),offset:sub(rootPoint,hostPoint)});
  }
  for(let j=0;j<s.tubeRings;j++)for(let i=0;i<n;i++)quad('T'+j+':'+i,t(j,i),t(j,i+1),t(j+1,i+1),t(j+1,i),'attachment',tt);
  // Build the implicit shell projection in its native coordinates, then transform
  // points, directors and offsets consistently BEFORE applying world resultants.
  let loadAxis=frame.normal;
  if(worldFrame){
    const {origin,x,y,z}=worldFrame,basis=[x,y,z];
    if(![origin,x,y,z].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||
       Math.abs(dot(cross(x,y),z)-1)>1e-9||basis.some(v=>Math.abs(dot(v,v)-1)>1e-9)||Math.abs(dot(x,y))+Math.abs(dot(x,z))+Math.abs(dot(y,z))>1e-9)throw Error('Invalid rigid shell world frame');
    const direction=v=>[0,1,2].map(i=>v[0]*x[i]+v[1]*y[i]+v[2]*z[i]);
    const expected=add(origin,direction(frame.point));
    if(Math.hypot(...sub(expected,load.reference))>1e-8*Math.max(1,Math.hypot(...expected)))throw Error('Mapped load reference differs from transformed shell junction');
    for(const node of nodes){
      node.position=add(origin,direction(node.position));
      node.director=direction(node.director);node.rotationBasis1=direction(node.rotationBasis1);node.rotationBasis2=direction(node.rotationBasis2);
    }
    for(const pair of pairs)pair.offset=direction(pair.offset);
    loadAxis=direction(frame.normal);
  }
  const forces=distributeRingWrench(freeNodes,load.reference,load.global,loadAxis,a);
  const wetted=elements.filter(e=>e.materialId==='host'||intent==='penetrating').map(e=>e.elementId);
  return {schema:'physical-shell-preparation/1',intent,nodes,elements,materials:[{materialId:'host',elasticModulus:s.hostE,poissonRatio:s.hostNu},{materialId:'attachment',elasticModulus:s.tubeE,poissonRatio:s.tubeNu}],interfacePairs:pairs,cutNodes,boundary:s.boundary,freeEndForces:forces,reference:load.reference,pressure:{value:s.pressure,wettedElementCandidates:wetted,thrustBasis:s.thrustBasis,applied:false},structuralConnectivity:'not-coupled',limitations:['Separate directors and offset pairs require verified structural coupling','Penetrating shell opening is a midsurface idealization; actual bore overlap not established','Pressure region candidates are not assembled loads; cut-end thrust and BC sensitivity pending','No FE solution or weld stress claim']};
}
