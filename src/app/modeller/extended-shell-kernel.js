import {makeLine,makeThreePointArc,makeEllipseArc,assembleWire,Sketch} from 'replicad';
import {shellMeridian} from './extended-shell.js';
export function extendedEnvelope(host,inner=false){
  const edges=[];let sketch;
  try{
    for(const s of shellMeridian(host,inner)){
      if(s.kind==='line')edges.push(makeLine(s.a,s.b));
      else if(s.kind==='arc')edges.push(makeThreePointArc(s.a,s.m,s.b));
      else edges.push(makeEllipseArc(s.r,s.h,0,Math.PI/2,[0,0,0],[0,-1,0],[1,0,0]));
    }
    sketch=new Sketch(assembleWire(edges),{defaultOrigin:[0,0,0],defaultDirection:[0,-1,0]});
    const shape=sketch.revolve([0,0,1],{origin:[0,0,0],angle:360});sketch=null;return shape;
  }finally{sketch?.delete();for(const edge of edges)edge.delete();}
}
