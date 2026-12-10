import {measureShapeSurfaceProperties} from 'replicad';
import {nativeMidwall} from './native-midwall.js';
import {outerEnvelope} from './host-geometry.js';
import {classifySupport,hostFamily} from './engineering-regions.js';
export async function exportMidwall(entry,tolerance){
 const def=nativeMidwall(entry.value);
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
   // The midpoint is defined by the reference's outer support, not the original pressure wall.
   const roles=classifySupport(def.reference,type,points,tolerance);
   if(!roles.includes('outer'))continue;
   if(roles.length!==1)throw Error('Ambiguous midpoint surface support');
   const props=measureShapeSurfaceProperties(face);
   try{
    const step=await face.blobSTEP().text();
    if(!step.startsWith('ISO-10303-21;')||!step.includes('END-ISO-10303-21;')||!(props.area>0))throw Error('Incomplete native midpoint face');
    parts.push({ordinal:parts.length,areaMm2:props.area,step});
   }finally{props.delete();}
  }
  if(!parts.length)throw Error('No native midpoint surface faces resolved');
  return {state:'exported',representation:'native-unmodified-host-midwall',thicknessMm:def.thicknessMm,areaMm2:parts.reduce((n,p)=>n+p.areaMm2,0),faces:parts,limitations:['Unmodified native host only; no openings, attachment joint shell mesh or pressure assignment inferred.']};
 }catch(error){return {state:'unresolved',reason:String(error?.message??error)};}
 finally{for(const face of faces)face.delete();shape?.delete();}
}
