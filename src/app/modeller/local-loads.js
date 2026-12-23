import {worldJunctionFrame} from './external-exchange.js';
import {surfaceFrame} from './surface-frame.js';
import {regionHostFamily} from './engineering-regions.js';
import {toWrcLoads} from '../wrc/vessel-axes.js';
import {FORCE_UNITS,MOMENT_UNITS} from '../wrc/wrc-units.js';

const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const rotate=(v,basis)=>[0,1,2].map(i=>v.reduce((s,x,j)=>s+x*basis[j][i],0));
const project=(v,basis)=>basis.map(a=>dot(v,a));
const keys=['Fx','Fy','Fz','Mx','My','Mz'];
const named=(F,M)=>Object.fromEntries(keys.map((k,i)=>[k,[...F,...M][i]]));

/** Numeric inputs stay explicit; normalized values are N, N mm, mm. */
export function localLoadOperation(p,inputs){
  if(inputs.length!==1||inputs[0]?.kind!=='weld-interface')throw Error('Select a weld interface');
  if(!['attachment','global'].includes(p.frame))throw Error('Select load coordinate frame');
  if(!Object.hasOwn(FORCE_UNITS,p.forceUnit)||!Object.hasOwn(MOMENT_UNITS,p.momentUnit))throw Error('Select force and moment units');
  if(![...keys,'rx','ry','rz'].every(k=>Number.isFinite(p[k])))throw Error('All six resultants and three offsets must be explicit finite numbers');
  return {kind:'local-load',frame:p.frame,force:keys.slice(0,3).map(k=>p[k]*FORCE_UNITS[p.forceUnit]),moment:keys.slice(3).map(k=>p[k]*MOMENT_UNITS[p.momentUnit]),offset:[p.rx,p.ry,p.rz]};
}

/** Moment at B = moment at A + (A-B) cross F. Offset is always attachment-local from nominal surface junction B. */
export function mapLocalLoad(load,frame,family,inclination){
  const attachment=[frame.x,frame.y,frame.z],host=[frame.tangent,frame.transverse,frame.normal];
  const F=load.frame==='global'?load.force:rotate(load.force,attachment);
  const M=load.frame==='global'?load.moment:rotate(load.moment,attachment);
  const r=rotate(load.offset,attachment);
  const atJunction=add(M,cross(r,F));
  const global=named(F,atJunction),local=named(project(F,host),project(atJunction,host));
  // Existing CAESAR/WRC sign converter only for the established radial cylindrical convention.
  const wrc=family==='pipe'&&inclination===0?toWrcLoads(global,{L:frame.tangent,c:frame.transverse,n:frame.normal}):null;
  return {global,hostLocal:local,wrc,reference:frame.point,application:add(frame.point,r),units:{force:'N',moment:'N·mm',length:'mm'},structuralConnectivity:'not-verified'};
}

/** Typed loads are the ones a piping program such as CAESAR II reports at a restraint: on the pipe. What they do to the attachment is the reverse. */
export const LOAD_DIRECTION='Loads as CAESAR II reports them, on the pipe: a force along +z (out of the host) means the pipe pushes the attachment into the host.';
export const onAttachment=global=>Object.fromEntries(keys.map(k=>[k,global[k]===0?0:-global[k]]));

/** Resolve actual feature ownership; do not persist a second coordinate system or inferred face identity. */
export function localLoadPlan(document,values){
  const features=new Map(document.features.map(f=>[f.id,f]));
  const nativeRoot=id=>{
    let node=features.get(id);
    while(node?.op==='subtract')node=features.get(node.inputs[0]);
    return node?.id;
  };
  return document.features.filter(f=>values.get(f.id)?.kind==='local-load').map(f=>{
    const load=values.get(f.id),weld=features.get(f.inputs[0]);
    const trim=features.get(weld?.inputs[0]),placement=features.get(trim?.inputs[0]),root=trim?.inputs[1];
    const host=values.get(root),family=regionHostFamily(host),physicalHost=weld?.inputs[1];
    const unresolved=reason=>({id:f.id,weld:f.inputs[0],state:'unresolved',reason});
    if(weld?.op!=='weld-interface'||trim?.op!=='trim-exterior'||placement?.op!=='place-on-surface'||placement.inputs[1]!==root||!family||!values.has(placement.id))return unresolved('Weld requires direct placement on its actual native trim host');
    if(nativeRoot(physicalHost)!==root||(weld.params.intent==='external'&&physicalHost!==root)||(weld.params.intent==='penetrating'&&features.get(physicalHost)?.op!=='subtract'))return unresolved('Weld physical host does not match placement and attachment intent');
    try{
      return {id:f.id,weld:weld.id,state:'mapped',family,...mapLocalLoad(load,worldJunctionFrame(document.features,trim,surfaceFrame(host,placement.params)),family,placement.params.inclination),reason:'Nominal junction resultants only; weld coupling, pressure thrust and solver applicability not verified'};
    }catch(error){return unresolved(String(error.message??error));}
  });
}
