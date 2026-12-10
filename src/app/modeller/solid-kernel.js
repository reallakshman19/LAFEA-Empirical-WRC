import {makeBox,makeCylinder,makeSphere,makeLine,assembleWire,Sketch} from 'replicad';
import {hostEnvelope,outerRadius} from './host-geometry.js';
/** Replicad transforms consume their wrapper: clone borrowed operands. Boolean methods preserve operands. */
export function constructRecipe(value,dependencies){
  const {op,params:p}=value;
  const [a,b]=dependencies.map(entry=>entry.shape);
  switch(op){
    case 'solid-box': return makeBox([0,0,0],[p.x,p.y,p.z]);
    case 'solid-cylinder': return makeCylinder(p.radius,p.length,[0,0,0],[0,0,1]);
    case 'solid-sphere': return makeSphere(p.radius);
    case 'polygon-extrude':
    case 'polygon-revolve': {
      const edges=[];
      let sketch;
      try{
        for(let i=0;i<p.points.length;i++)edges.push(makeLine([...p.points[i],0],[...p.points[(i+1)%p.points.length],0]));
        sketch=new Sketch(assembleWire(edges),{defaultOrigin:[0,0,0],defaultDirection:[0,0,1]});
        const solid=op==='polygon-extrude'?sketch.extrude(p.depth):sketch.revolve([0,1,0],{origin:[0,0,0],angle:p.angle});sketch=null;return solid;
      }finally{sketch?.delete();for(const edge of edges)edge.delete();}
    }
    case 'translate': return a.clone().translate(p.vector);
    case 'rotate': return a.clone().rotate(p.angle,p.pivot,p.axis);
    case 'place-on-surface': {
      let moved=a.clone();
      if(p.angle!==0)moved=moved.rotate(p.angle,[0,0,0],p.axis);
      return moved.translate(p.origin);
    }
    case 'trim-exterior': {
      const host=dependencies[1].value;
      const placed=dependencies[0].value;
      const azimuth=placed.op==='place-on-surface'?placed.params.hostAzimuth:undefined;
      const envelope=hostEnvelope(host,outerRadius(host),azimuth);
      try{return a.cut(envelope);}finally{envelope.delete();}
    }
    case 'union': return a.fuse(b);
    case 'subtract':
    case 'trim': return a.cut(b);
    case 'intersect': return a.intersect(b);
    default: throw new Error('Unsupported solid recipe '+op);
  }
}
