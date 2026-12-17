import {makeCylinder,makeSphere,makeCircle,assembleWire,Sketch} from 'replicad';
import {bendSectionSeamRotation} from './surface-frame.js';
import {extendedEnvelope} from './extended-shell-kernel.js';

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
  if(path.kind==='line-path'){
    // The cylinder's parametric seam starts on +X. An attachment across the seam makes OCCT's cut fail
    // (seen from 35 mm radius at 0°), so turn the seam to the far side, as bendEnvelope does for elbows.
    const cylinder=makeCylinder(radius,path.length,[0,0,0],[0,0,1]);
    const turn=Number.isFinite(attachmentAzimuth)?(((attachmentAzimuth+180)%360)+360)%360:0;
    return turn===0?cylinder:cylinder.rotate(turn,[0,0,0],[0,0,1]);
  }
  return bendEnvelope(path,radius,attachmentAzimuth);
}
export function outerRadius(value){return value.kind==='sphere-shell'?value.outer:value.section.outer;}
export function outerEnvelope(value,azimuth){return value.kind==='extended-shell'?extendedEnvelope(value):hostEnvelope(value,outerRadius(value),azimuth);}
export function makeWall(value){
  let outer,inner;
  try{
    const azimuth=Number.isFinite(value.wallSeamAngle)?value.wallSeamAngle-180:undefined;
    outer=outerEnvelope(value,azimuth);
    inner=value.kind==='extended-shell'?extendedEnvelope(value,true):hostEnvelope(value,value.kind==='sphere-shell'?value.inner:value.section.inner,azimuth);
    return outer.cut(inner);
  }finally{outer?.delete();inner?.delete();}
}
