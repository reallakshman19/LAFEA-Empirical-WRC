import {measureShapeSurfaceProperties} from 'replicad';
import {resolveRegion} from './engineering-regions.js';
import {assessWeld} from './weld-interface.js';
/** Sample exact support surfaces, not tessellation. Release all temporary OCCT wrappers. */
function describeFaces(shape,withTrace=false){
  const faces=shape.faces;
  try{return faces.map(face=>{
    const points=[];
    for(const u of [0.17,0.43,0.79])for(const v of [0.19,0.57,0.83]){
      const p=face.pointOnSurface(u,v);
      try{points.push(p.toTuple());}finally{p.delete();}
    }
    const props=measureShapeSurfaceProperties(face);
    try{
      const description={type:face.geomType,points,area:props.area};
      if(withTrace){
        // Replicad 0.23.1 outerWire consumes the Face wrapper; clone before extracting.
        const wire=face.clone().outerWire();
        try{description.outerLength=wire.length;}finally{wire.delete();}
      }
      return description;
    }finally{props.delete();}
  });}finally{for(const face of faces)face.delete();}
}
export function resolveKernelRegions(requests,current){
  const descriptions=new Map();
  return requests.map(request=>{
    const entry=current.get(request.target);
    try{
      const isWeld=request.kind==='weld-interface';
      const key=JSON.stringify([request.target,isWeld]);
      if(entry&&!descriptions.has(key))descriptions.set(key,describeFaces(entry.shape,isWeld));
      const faces=descriptions.get(key)??[];
      return [request.id,isWeld?assessWeld(request,entry,current.get(request.host),faces):resolveRegion(request,entry,faces)];
    }catch(error){return [request.id,{state:'unresolved',reason:String(error?.message??error)}];}
  });
}
