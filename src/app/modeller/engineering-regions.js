/** Persistent semantic references; session face hashes are never saved.
 * Supported lineage: native roots, subtract/intersect/trim subsets, same-root same-transform unions and rigid transforms.
 */
import {extendedSupport} from './extended-support.js';
import {resolvedFaceSet} from './region-face-ownership.js';
export function hostFamily(v){
  if(v?.kind==='sphere-shell')return 'sphere';
  if(v?.kind==='annular-sweep')return v.path.kind==='line-path'?'pipe':'elbow';
  return null;
}
/** Geometry-only extension. Analysis adapters still own method applicability. */
export function regionHostFamily(v){return hostFamily(v)??(v?.kind==='extended-shell'?v.family:null);}
export function regionOperation(p,inputs){
  const [target,host]=inputs;
  if(inputs.length!==2||!['annular-sweep','sphere-shell','extended-shell','solid-recipe'].includes(target?.kind))throw Error('Select target body and native root');
  if(regionHostFamily(host)!==p.family)throw Error('Native host family changed; reselect region');
  if(!['inner','outer','start','end'].includes(p.role)||(p.family==='sphere'&&['start','end'].includes(p.role)||['ellipsoid','torisphere'].includes(p.family)&&p.role==='end'))throw Error('Region role unavailable for host');
  if(!Number.isFinite(p.tolerance)||p.tolerance<=0)throw Error('Positive region tolerance required');
  return {kind:'engineering-region',family:p.family,role:p.role,tolerance:p.tolerance};
}
export function boxRegionOperation(p,inputs){
  if(inputs.length!==2||inputs[1]?.op!=='solid-box'||!inputs[0]||!['x-','x+','y-','y+','z-','z+'].includes(p.role)||!Number.isFinite(p.tolerance)||p.tolerance<=0)throw Error('Select target, primitive root, explicit role and tolerance');
  return {kind:'box-face-region',role:p.role,tolerance:p.tolerance};
}
export function regionPlan(document,values){
  return document.features.flatMap(f=>{
    const value=values.get(f.id);
    if(value?.kind==='box-face-region')return [{id:f.id,target:f.inputs[0],root:f.inputs[1],...value}];
    if(['bore-inspection','pad-inspection'].includes(value?.kind))return [{id:f.id,target:f.inputs[0],attachment:f.inputs[1],...value}];
    if(value?.kind==='engineering-region')return [{id:f.id,target:f.inputs[0],root:f.inputs[1],...value}];
    if(value?.kind==='weld-interface')return [{id:f.id,target:f.inputs[0],host:f.inputs[1],...value}];
    return [];
  });
}
export function nativeLineage(id,value,dependencies){
  if(value.op==='solid-box')return {root:id,host:value};
  if(regionHostFamily(value))return {root:id,host:value,...(value.family==='ellipsoid'?{intactEllipsoid:true}:{})};
  const sourceLineage=dependencies[0]?.lineage;
  const lineage=sourceLineage?.intactEllipsoid&&['subtract','intersect','trim','trim-exterior','union'].includes(value.op)
    ?{...sourceLineage,intactEllipsoid:false}:sourceLineage;
  if(value.op==='subtract')return lineage??null;
  if(value.op==='intersect')return lineage??null;
  if(value.op==='trim')return lineage??null;
  if(value.op==='trim-exterior')return lineage??null;
  if(value.op==='union'){
    // Both operands must be subsets of the same physical root in the same frame.
    // Coincident geometry from a different root is not evidence of common ownership.
    const other=dependencies[1]?.lineage;
    if(dependencies.length!==2||!lineage||!other||lineage.root!==other.root)return null;
    if(JSON.stringify(lineage.transform??null)!==JSON.stringify(other.transform??null))return null;
    return lineage;
  }
  if(lineage&&['place-in-frame','place-on-surface','place-on-box-face'].includes(value.op))return {...lineage,transform:{op:'translate',params:{vector:value.params.origin},previous:{op:'rotate',params:{axis:value.params.axis,pivot:[0,0,0],angle:value.params.angle},previous:lineage.transform??null}}};
  if(lineage&&['translate','rotate'].includes(value.op)){
    // Shallow runtime chain; the persisted reference still names the original host.
    return {...lineage,transform:{op:value.op,params:value.params,previous:lineage.transform??null}};
  }
  return null;
}
/** Map current BRep points back to native host coordinates, newest transform first. */
export function nativePoint(point,lineage){
  let p=point;
  for(let step=lineage.transform;step;step=step.previous){
    const q=step.params;
    if(step.op==='translate'){
      p=p.map((v,i)=>v-q.vector[i]);
    }else{
      const [x,y,z]=p.map((v,i)=>v-q.pivot[i]);
      const [a,b,c]=q.axis;
      const theta=-q.angle*Math.PI/180;
      const co=Math.cos(theta),si=Math.sin(theta),dot=a*x+b*y+c*z;
      const rotated=[
        x*co+(b*z-c*y)*si+a*dot*(1-co),
        y*co+(c*x-a*z)*si+b*dot*(1-co),
        z*co+(a*y-b*x)*si+c*dot*(1-co)
      ];
      p=rotated.map((v,i)=>v+q.pivot[i]);
    }
  }
  return p;
}
/** Classify current surface support using OCCT surface type and sampled exact parametric points.
 * Samples are not a general topological history algorithm; only native, subtract and rigid-transform lineage.
 */
export function classifySupport(host,type,points,tolerance){
  if(host?.kind==='extended-shell')return extendedSupport(host,type,points,tolerance);
  const family=hostFamily(host);
  if(!family||!points.length||!points.every(p=>p.length===3&&p.every(Number.isFinite)))return [];
  const radius=family==='sphere'?[host.inner,host.outer]:[host.section.inner,host.section.outer];
  const expected=family==='sphere'?'SPHERE':family==='pipe'?'CYLINDRE':'TORUS';
  const all=fn=>points.every(p=>Math.abs(fn(p))<=tolerance);
  const roles=[];
  if(type===expected){
    const radial=([x,y,z])=>family==='sphere'?Math.hypot(x,y,z):family==='pipe'?Math.hypot(x,y):Math.hypot(Math.hypot(x,y)-host.path.radius,z);
    for(const [i,role] of ['inner','outer'].entries())if(all(p=>radial(p)-radius[i]))roles.push(role);
  }
  if(type==='PLANE'&&family==='pipe'){
    if(all(p=>p[2]))roles.push('start');
    if(all(p=>p[2]-host.path.length))roles.push('end');
  }
  if(type==='PLANE'&&family==='elbow'){
    const a=host.path.angle*Math.PI/180;
    // Distinguish opposite coplanar ends at 180 degrees by radial station.
    if(all(p=>p[1])&&points.every(p=>p[0]>0))roles.push('start');
    if(all(p=>-Math.sin(a)*p[0]+Math.cos(a)*p[1])&&points.every(p=>Math.cos(a)*p[0]+Math.sin(a)*p[1]>0))roles.push('end');
  }
  return roles;
}
export function resolveRegion(request,entry,faces){
  if(!entry||entry.lineage?.root!==request.root||regionHostFamily(entry.lineage.host)!==request.family)return {state:'unresolved',reason:'Target has no matching native host lineage'};
  const matches=[];
  for(const face of faces){
    const type=request.family==='elbow'&&face.type==='REVOLUTION_SURFACE'?'TORUS':face.type;
    const roles=classifySupport(entry.lineage.host,type,face.points.map(p=>nativePoint(p,entry.lineage)),request.tolerance);
    if(roles.includes(request.role)){
      if(roles.length!==1)return {state:'unresolved',reason:'Ambiguous surface support; reduce tolerance'};
      matches.push(face);
    }
  }
  if(!matches.length)return {state:'unresolved',reason:'No matching current BRep face'};
  return resolvedFaceSet(matches);
}

export function boxFaceRegion(request,entry,faces){
 const fail=reason=>({state:'unresolved',reason}),lineage=entry?.lineage,host=lineage?.host;
 if(lineage?.root!==request.root||host?.op!=='solid-box')return fail('No matching primitive box lineage');
 const axis='xyz'.indexOf(request.role[0]),target=request.role[1]==='+'?host.params[request.role[0]]:0;
 if(axis<0||!Number.isFinite(target)||request.tolerance*2>=host.params[request.role[0]])return fail('Ambiguous box face tolerance');
 const matches=faces.filter(f=>f.type==='PLANE'&&f.points.length&&f.points.every(p=>Math.abs(nativePoint(p,lineage)[axis]-target)<=request.tolerance));
 if(!matches.length)return fail('No current face on requested box support');
 return resolvedFaceSet(matches);
}
