import {makeCylinder,makeSphere,makeCircle,assembleWire,Sketch} from 'replicad';
import {bendSectionSeamRotation} from './surface-frame.js';

/** A full periodic edge, not drawCircle's two semicircular arc edges.
 * Physical geometry is unchanged when its parametric seam is rephased.
 */
function bendEnvelope(path,radius,attachmentAzimuth){
  const center=[path.radius,0,0],axis=[0,-1,0];
  let edge=makeCircle(radius,center,axis);
  try{
    if(Number.isFinite(attachmentAzimuth)){
      const curve=edge.curve;
      let point;
      try{
        point=curve.startPoint;
        const rotation=bendSectionSeamRotation(path.radius,point.toTuple(),attachmentAzimuth);
        if(rotation!==0)edge=edge.rotate(rotation,center,axis);
      }finally{point?.delete();curve.delete();}
    }
    const wire=assembleWire([edge]);
    // Sketch.revolve consumes the sketch and its wire on success.
    return new Sketch(wire,{defaultOrigin:center,defaultDirection:axis}).revolve([0,0,1],{origin:[0,0,0],angle:path.angle});
  }finally{edge.delete();}
}
/** Solid envelope, deliberately includes host bore. Shared by wall and exterior trim. */
export function hostEnvelope(value,radius,attachmentAzimuth){
  if(value.kind==='sphere-shell')return makeSphere(radius);
  const path=value.path;
  if(path.kind==='line-path')return makeCylinder(radius,path.length,[0,0,0],[0,0,1]);
  return bendEnvelope(path,radius,attachmentAzimuth);
}
export function outerRadius(value){return value.kind==='sphere-shell'?value.outer:value.section.outer;}
export function makeWall(value){
  let outer,inner;
  try{
    outer=hostEnvelope(value,outerRadius(value));
    inner=hostEnvelope(value,value.kind==='sphere-shell'?value.inner:value.section.inner);
    return outer.cut(inner);
  }finally{outer?.delete();inner?.delete();}
}
