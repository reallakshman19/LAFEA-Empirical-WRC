import {makeBox,makeCylinder,makeSphere,makeLine,makeThreePointArc,assembleWire,Sketch} from 'replicad';
import {hostEnvelope,outerRadius,outerEnvelope} from './host-geometry.js';
/** Replicad transforms consume their wrapper: clone borrowed operands. Boolean methods preserve operands. */
export function constructRecipe(value,dependencies){
  const {op,params:p}=value;
  const [a,b]=dependencies.map(entry=>entry.shape);
  switch(op){
    case 'solid-box': return makeBox([0,0,0],[p.x,p.y,p.z]);
    case 'solid-cylinder': return makeCylinder(p.radius,p.length,[0,0,0],[0,0,1]);
    case 'solid-sphere': return makeSphere(p.radius);
    case 'curved-profile-extrude':
    case 'rounded-rectangle-extrude': {
      const edges=[];let sketch;
      try{for(const s of p.segments)edges.push(s.m?makeThreePointArc(s.a,s.m,s.b):makeLine(s.a,s.b));sketch=new Sketch(assembleWire(edges),{defaultOrigin:[0,0,0],defaultDirection:[0,0,1]});const shape=sketch.extrude(p.depth);sketch=null;return shape;}
      finally{sketch?.delete();for(const edge of edges)edge.delete();}
    }
    case 'sector-extrude': {
      const edges=[];let sketch;
      try{edges.push(makeLine([0,0,0],p.points[0]),makeThreePointArc(...p.points),makeLine(p.points[2],[0,0,0]));sketch=new Sketch(assembleWire(edges),{defaultOrigin:[0,0,0],defaultDirection:[0,0,1]});const shape=sketch.extrude(p.depth);sketch=null;return shape;}
      finally{sketch?.delete();for(const edge of edges)edge.delete();}
    }
    case 'dimensioned-extrude':
    case 'polygon-extrude':
    case 'polygon-revolve': {
      const edges=[];
      let sketch;
      try{
        for(let i=0;i<p.points.length;i++)edges.push(makeLine([...p.points[i],0],[...p.points[(i+1)%p.points.length],0]));
        sketch=new Sketch(assembleWire(edges),{defaultOrigin:[0,0,0],defaultDirection:[0,0,1]});
        const solid=op!=='polygon-revolve'?sketch.extrude(p.depth):sketch.revolve([0,1,0],{origin:[0,0,0],angle:p.angle});sketch=null;return solid;
      }finally{sketch?.delete();for(const edge of edges)edge.delete();}
    }
    case 'translate': return a.clone().translate(p.vector);
    case 'rotate': return a.clone().rotate(p.angle,p.pivot,p.axis);
    case 'place-in-frame':
    case 'place-on-box-face':
    case 'place-on-surface': {
      let moved=a.clone();
      if(p.angle!==0)moved=moved.rotate(p.angle,[0,0,0],p.axis);
      return moved.translate(p.origin);
    }
    case 'curved-pad': {
      const host=dependencies[1].value,placed=dependencies[0].value,azimuth=placed.op==='place-on-surface'?placed.params.hostAzimuth:undefined;
      let outer,inner,band;
      try{outer=hostEnvelope(host,outerRadius(host)+p.bandThickness,azimuth);inner=hostEnvelope(host,outerRadius(host),azimuth);band=outer.cut(inner);return a.intersect(band);}
      finally{band?.delete();outer?.delete();inner?.delete();}
    }
    case 'trim-exterior': {
      const host=dependencies[1].value;
      const placed=dependencies[0].value;
      const azimuth=placed.op==='place-on-surface'?placed.params.hostAzimuth:undefined;
      const envelope=outerEnvelope(host,azimuth);
      try{return a.cut(envelope);}finally{envelope.delete();}
    }
    case 'union': return a.fuse(b);
    case 'subtract':
    case 'trim': return a.cut(b);
    case 'intersect': return a.intersect(b);
    default: throw new Error('Unsupported solid recipe '+op);
  }
}
