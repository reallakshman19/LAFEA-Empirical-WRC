import {cast,getOC,Face,measureShapeSurfaceProperties} from 'replicad';
import {shellReference} from './shell-reference.js';
import {outerEnvelope} from './host-geometry.js';
import {classifySupport,hostFamily} from './engineering-regions.js';
function forwardShape(shape,transform){
 const chain=[];for(let t=transform;t;t=t.previous)chain.push(t);
 let result=shape.clone();
 try{for(const t of chain.reverse()){
  const p=t.params;result=t.op==='translate'?result.translate(p.vector):result.rotate(p.angle,p.pivot,p.axis);
 }return result;}catch(error){result.delete();throw error;}
}
/** OCCT common of a reference face and final material solid. */
function clipFace(face,solid){
 const oc=getOC(),progress=new oc.Message_ProgressRange_1();
 let op,shape;
 try{
  op=new oc.BRepAlgoAPI_Common_3(face.wrapped,solid.wrapped,progress);op.Build(progress);
  if(!op.IsDone())throw Error('Native reference/final-wall common failed');
  const raw=op.Shape();
  if(raw.IsNull()){raw.delete();return [];}
  try{shape=cast(raw);}finally{raw.delete();}
  return shape instanceof Face?[shape.clone()]:shape.faces;
 }finally{shape?.delete();op?.delete();progress.delete();}
}
export async function exportMidwall(entry,tolerance){
 const def=shellReference(entry);
 if(!def.reference)return {state:'unresolved',reason:def.reason};
 let shape,faces=[];
 try{
  shape=outerEnvelope(def.reference);faces=shape.faces;
  const parts=[];
  for(const face of faces){
   const points=[];
   for(const u of [.17,.43,.79])for(const v of [.19,.57,.83]){
    const p=face.pointOnSurface(u,v);try{points.push(p.toTuple());}finally{p.delete();}
   }
   const type=hostFamily(def.reference)==='elbow'&&face.geomType==='REVOLUTION_SURFACE'?'TORUS':face.geomType;
   const roles=classifySupport(def.reference,type,points,tolerance);
   if(!roles.includes('outer'))continue;
   if(roles.length!==1)throw Error('Ambiguous shell reference support');
   const moved=forwardShape(face,def.transform);let patches=[];
   try{
    patches=def.clipToMaterial?clipFace(moved,entry.shape):[moved.clone()];
    for(const patch of patches){
     const props=measureShapeSurfaceProperties(patch);
     try{const step=await patch.blobSTEP().text();if(!step.startsWith('ISO-10303-21;')||!step.includes('END-ISO-10303-21;')||!(props.area>0))throw Error('Incomplete native reference face');parts.push({ordinal:parts.length,areaMm2:props.area,step});}
     finally{props.delete();}
    }
   }finally{for(const patch of patches)patch.delete();moved.delete();}
  }
  if(!parts.length)throw Error('No native reference faces inside final material');
  return {state:'exported',representation:def.clipToMaterial?'native-reference-clipped-to-final-wall':'native-unmodified-host-reference',sourceRoot:def.root,thicknessMm:def.thicknessMm,offsetModel:def.offsetModel,source:def.source,transform:def.transform,areaMm2:parts.reduce((n,p)=>n+p.areaMm2,0),faces:parts,limitations:['Reference clipped to final material; cut-edge local wall termination and shell-solid coupling require explicit treatment.',...(def.offsetModel==='ellipsoid-normal-intersections'?['Average-axis reference is not an exact equal-normal-offset surface; signed wall intersections supplied separately.']:[])]};
 }catch(error){return {state:'unresolved',reason:String(error?.message??error)};}
 finally{for(const face of faces)face.delete();shape?.delete();}
}
