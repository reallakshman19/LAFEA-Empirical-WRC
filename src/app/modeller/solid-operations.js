import {hostSeamPlan} from './host-seam.js';
import {surfaceFrame,frameRotation,isSurfaceHost} from './surface-frame.js';

/** Shallow solid recipes: exact geometry is owned by the kernel, not the renderer. */
import {polygonProfile,revolutionProfile} from './polygon-profile.js';
import {workplane,sectorProfile} from './workplane.js';
import {solvePolygonDimensions} from './dimensional-profile.js';
import {boxFaceFrame} from './box-face-frame.js';
import {roundedRectangle} from './rounded-profile.js';
import {curvedProfile} from './curved-profile.js';
const primitives=['solid-box','solid-cylinder','solid-sphere','polygon-extrude','polygon-revolve','sector-extrude','dimensioned-extrude','rounded-rectangle-extrude','curved-profile-extrude'];
const transforms=['translate','rotate','place-in-frame'];
const booleans=['union','subtract','intersect','trim','place-on-surface','trim-exterior','curved-pad','place-on-box-face'];
export const solidOperationNames=Object.freeze(['sweep-annulus','sphere-shell','cone-shell','ellipsoid-head','torisphere-head',...primitives,...transforms,...booleans]);
export function isSolid(value){
  return !!value&&['annular-sweep','sphere-shell','extended-shell','solid-recipe'].includes(value.kind);
}
function readFinite(p,k){
  const v=p[k];
  if(typeof v!=='number'||!Number.isFinite(v))throw new Error(k+' must be finite');
  return v;
}
function readPositive(p,k){
  const v=readFinite(p,k);
  if(v<=0)throw new Error(k+' must be positive');
  return v;
}
function recipe(op,p,inputs){
  const count=primitives.includes(op)?0:transforms.includes(op)?1:2;
  if(inputs.length!==count||!inputs.every(isSolid))throw new Error(op+' requires '+count+' solid inputs');
  let params={},volume,dimensionStatus;
  if(op==='solid-box'){
    params={x:readPositive(p,'x'),y:readPositive(p,'y'),z:readPositive(p,'z')};
    volume=params.x*params.y*params.z;
  }else if(op==='solid-cylinder'){
    params={radius:readPositive(p,'radius'),length:readPositive(p,'length')};
    volume=Math.PI*params.radius**2*params.length;
  }else if(op==='solid-sphere'){
    params={radius:readPositive(p,'radius')};
    volume=4*Math.PI*params.radius**3/3;
  }else if(op==='polygon-extrude'){
    const profile=polygonProfile(p.points),depth=readPositive(p,'depth');
    params={points:profile.points,depth};volume=profile.area*depth;
  }else if(op==='dimensioned-extrude'){
    const seed=polygonProfile(p.points),depth=readPositive(p,'depth');
    const solved=solvePolygonDimensions(JSON.parse(p.points),JSON.parse(p.constraints),p.tolerance,p.maxIterations);
    let profile=seed,reason='';
    if(solved.converged){try{profile=polygonProfile(JSON.stringify(solved.points));}catch(error){reason=error.message;}}
    else reason='Dimension projection did not converge';
    dimensionStatus={state:reason?'warning':'solved',iterations:solved.iterations,maxResidual:solved.maxResidual,reason:reason?reason+'; valid seed geometry retained':''};
    params={points:profile.points,depth};volume=profile.area*depth;
  }else if(op==='polygon-revolve'){
    const profile=revolutionProfile(polygonProfile(p.points),p.angle);
    params={points:profile.points,angle:profile.angle};volume=profile.volume;
  }else if(op==='curved-profile-extrude'){
    const r=curvedProfile(p.segments,p.depth);params={segments:r.segments,depth:r.depth};volume=r.volume;
  }else if(op==='rounded-rectangle-extrude'){
    const r=roundedRectangle(p);params={segments:r.segments,depth:r.depth};volume=r.volume;
  }else if(op==='sector-extrude'){
    const sector=sectorProfile(p);params={points:sector.points,depth:sector.depth};volume=sector.volume;
  }else if(op==='place-in-frame'){
    const frame=workplane(p);params={origin:frame.origin,...frameRotation(frame)};volume=inputs[0].volume;
  }else if(op==='translate'){
    params={vector:['dx','dy','dz'].map(k=>readFinite(p,k))};
    volume=inputs[0].volume;
  }else if(op==='rotate'){
    const axis=['ax','ay','az'].map(k=>readFinite(p,k)),norm=Math.hypot(...axis);
    if(!Number.isFinite(norm)||norm===0)throw new Error('Rotation axis must be nonzero');
    params={axis:axis.map(v=>v/norm),pivot:['px','py','pz'].map(k=>readFinite(p,k)),angle:readFinite(p,'angle')};
    volume=inputs[0].volume;
  }
  if(op==='place-on-box-face'){
    const frame=boxFaceFrame(inputs[1],p.role,p.u,p.v,p.offset);params={origin:frame.origin,...frameRotation(frame),role:p.role};volume=inputs[0].volume;
  }else if(op==='place-on-surface'){
    const frame=surfaceFrame(inputs[1],p);
    params={origin:frame.origin,...frameRotation(frame),hostAzimuth:p.azimuth};
    volume=inputs[0].volume;
  }else if(op==='trim-exterior'){
    if(!isSurfaceHost(inputs[1]))throw new Error('Exterior trim requires a native shell host');
  }else if(op==='curved-pad'){
    const host=inputs[1],bandThickness=readPositive(p,'bandThickness');
    if(!isSurfaceHost(host)||host.kind==='extended-shell')throw Error('Curved pad band is available on pipe, elbow and sphere; extended-shell pads are not yet implemented');
    if(host.path?.kind==='arc-path'&&host.section.outer+bandThickness>=host.path.radius)throw Error('Pad band reaches the bend centreline');
    params={bandThickness};
  }
  const result={kind:'solid-recipe',op,params,...(dimensionStatus?{dimensionStatus}:{})};
  if(volume!==undefined){
    if(!Number.isFinite(volume)||volume<=0)throw new Error('Invalid reference volume');
    result.volume=volume;
  }
  return result;
}
export const solidOperations=Object.freeze(Object.fromEntries([...primitives,...transforms,...booleans].map(op=>[op,(p,inputs)=>recipe(op,p,inputs)])));
export function kernelPlan(document,values){
  const features=new Map(document.features.map(f=>[f.id,f]));
  const seams=hostSeamPlan(document,values);
  return [...values].filter(([,v])=>isSolid(v)).map(([id,v])=>[id,seams.get(id)?{...v,wallSeamAngle:seams.get(id).angle}:v,v.kind==='solid-recipe'?features.get(id).inputs:[]]);
}
/** Trim consumes only attachment, never its host. */
export function visibleBodies(plan,showInputs){
  const hidden=new Set();
  if(!showInputs)for(const [,value,inputs] of plan){
    for(const id of ['trim','place-on-surface','trim-exterior','curved-pad','place-on-box-face'].includes(value.op)?inputs.slice(0,1):inputs)hidden.add(id);
  }
  return new Set(plan.map(([id])=>id).filter(id=>!hidden.has(id)));
}
export function shapeCacheKey(value,dependencies){
  return JSON.stringify([value,dependencies.map(entry=>entry.generation)]);
}
/** Advisory conservation bounds; not manifold validation. */
export function booleanVolumeBounds(op,volumes){
  const [a,b]=volumes;
  if(![a,b].every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid operand volume');
  if(op==='union')return [Math.max(a,b),a+b];
  if(op==='intersect')return [0,Math.min(a,b)];
  if(op==='subtract'||op==='trim')return [Math.max(0,a-b),a];
  throw new Error('Unknown Boolean operation');
}
