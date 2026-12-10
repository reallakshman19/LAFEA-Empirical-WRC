import {measureShapeSurfaceProperties} from 'replicad';
import {resolveRegion} from './engineering-regions.js';
/** Sample exact support surfaces, not tessellation. Release all temporary OCCT wrappers. */
function describeFaces(shape){
  const faces=shape.faces;
  try{return faces.map(face=>{
    const points=[];
    for(const u of [0.17,0.43,0.79])for(const v of [0.19,0.57,0.83]){
      const p=face.pointOnSurface(u,v);
      try{points.push(p.toTuple());}finally{p.delete();}
    }
    const props=measureShapeSurfaceProperties(face);
    try{return {type:face.geomType,points,area:props.area};}finally{props.delete();}
  });}finally{for(const face of faces)face.delete();}
}
export function resolveKernelRegions(requests,current){
  const descriptions=new Map();
  return requests.map(request=>{
    const entry=current.get(request.target);
    try{
      if(entry&&!descriptions.has(request.target))descriptions.set(request.target,describeFaces(entry.shape));
      return [request.id,resolveRegion(request,entry,descriptions.get(request.target)??[])];
    }catch(error){return [request.id,{state:'unresolved',reason:String(error?.message??error)}];}
  });
}
