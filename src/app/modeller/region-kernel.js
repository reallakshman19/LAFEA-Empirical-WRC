import {getOC,measureShapeSurfaceProperties} from 'replicad';
import {resolveRegion,boxFaceRegion} from './engineering-regions.js';
import {tagNativeRegion} from './region-face-ownership.js';
import {inspectConnection} from './connection-inspection-kernel.js';
import {assessWeld} from './weld-interface.js';
import {placedTubeSection} from './weld-boundary.js';

/** Adaptive integration avoids fixed-order integration of trimmed periodic face patches. */
function faceArea(face,tolerance){
  if(tolerance===undefined){
    const props=measureShapeSurfaceProperties(face);
    try{return props.area;}finally{props.delete();}
  }
  const oc=getOC(),props=new oc.GProp_GProps_1();
  try{
    // User geometry tolerance drives relative integration accuracy; cap at adaptive regime.
    const scale=Math.max(1,Math.sqrt(Math.abs(measureArea(face))));
    const relative=Math.min(1e-3,tolerance/scale);
    oc.BRepGProp.SurfaceProperties_2(face.wrapped,props,relative,false);
    return props.Mass();
  }finally{props.delete();}
}
function measureArea(face){
  const props=measureShapeSurfaceProperties(face);
  try{return props.area;}finally{props.delete();}
}
/** BRep edge identity is confirmed with isSame, never a saved hash or vertex coordinate. */
function describeFaces(shape,withTrace=false,tolerance,adaptiveArea=withTrace){
  const faces=shape.faces,registry=new Map();let edgeId=0;
  function describeEdge(edge){
    const hash=edge.hashCode,bucket=registry.get(hash)??[];
    const same=bucket.find(item=>edge.isSame(item.handle));
    if(same)return same.description;
    const curve=edge.curve,points=[];
    try{
      for(let i=0;i<=32;i++){
        const p=curve.pointAt(i/32);
        try{points.push(p.toTuple());}finally{p.delete();}
      }
    }finally{curve.delete();}
    const description={id:++edgeId,length:edge.length,points};
    bucket.push({handle:edge.clone(),description});registry.set(hash,bucket);
    return description;
  }
  try{return faces.map((face,id)=>{
    const points=[];
    for(const u of [0.17,0.43,0.79])for(const v of [0.19,0.57,0.83]){
      const p=face.pointOnSurface(u,v);
      try{points.push(p.toTuple());}finally{p.delete();}
    }
    const description={id,faceId:face.hashCode,type:face.geomType,points,area:faceArea(face,adaptiveArea?tolerance:undefined)};
    if(withTrace){
      const edges=face.edges;
      try{description.edges=edges.map(describeEdge);}finally{for(const edge of edges)edge.delete();}
    }
    return description;
  });}finally{
    for(const face of faces)face.delete();
    for(const bucket of registry.values())for(const entry of bucket)entry.handle.delete();
  }
}
/** Face hash is a session join key to Replicad's tessellation, not a durable reference. */
export function describePickFaces(shape){
  const faces=shape.faces;
  try{return faces.map(face=>{
    const info={faceId:face.hashCode,type:face.geomType,area:measureArea(face)};
    if(info.type==='PLANE'){
      let point,normal;
      try{point=face.pointOnSurface(.5,.5);normal=face.normalAt(point.toTuple());info.plane={origin:point.toTuple(),normal:normal.toTuple()};}
      catch{/* Face inspection remains available without a plane. */}
      finally{point?.delete();normal?.delete();}
    }
    return info;
  });}
  finally{for(const face of faces)face.delete();}
}
export function describePickEdges(shape){
  const edges=shape.edges;
  try{return edges.map(edge=>({edgeId:edge.hashCode,type:edge.geomType,length:edge.length}));}
  finally{for(const edge of edges)edge.delete();}
}
export function resolveKernelRegions(requests,current){
  const descriptions=new Map();
  return requests.map(request=>{
    const entry=current.get(request.target);
    try{
      if(['bore-inspection','pad-inspection'].includes(request.kind))return [request.id,inspectConnection(request,current,describeFaces)];
      const isWeld=request.kind==='weld-interface';
      const adaptive=isWeld||entry?.lineage?.host?.kind==='extended-shell';
      const key=JSON.stringify([request.target,isWeld,adaptive?request.tolerance:null]);
      if(entry&&!descriptions.has(key))descriptions.set(key,describeFaces(entry.shape,isWeld,request.tolerance,adaptive));
      const faces=descriptions.get(key)??[];
      if(request.kind==='box-face-region')return [request.id,tagNativeRegion(request,entry,boxFaceRegion(request,entry,faces))];
      if(!isWeld)return [request.id,tagNativeRegion(request,entry,resolveRegion(request,entry,faces))];
      const placed=current.get(entry?.inputIds?.[0]),source=current.get(placed?.inputIds?.[0]);
      return [request.id,assessWeld(request,entry,current.get(request.host),faces,placedTubeSection(placed,source))];
    }catch(error){return [request.id,{state:'unresolved',reason:String(error?.message??error)}];}
  });
}
