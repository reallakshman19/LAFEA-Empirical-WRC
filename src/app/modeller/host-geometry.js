import {makeCylinder,makeSphere,drawCircle} from 'replicad';
/** Solid envelope, deliberately includes host bore. Shared by wall and exterior trim. */
export function hostEnvelope(value,radius){
  if(value.kind==='sphere-shell')return makeSphere(radius);
  const path=value.path;
  if(path.kind==='line-path')return makeCylinder(radius,path.length,[0,0,0],[0,0,1]);
  return drawCircle(radius).translate(path.radius,0).sketchOnPlane('XZ').revolve([0,0,1],{origin:[0,0,0],angle:path.angle});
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
