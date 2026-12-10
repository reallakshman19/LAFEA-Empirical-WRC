import {makeBox,makeCylinder,makeSphere} from 'replicad';
/** Replicad transforms consume their wrapper: clone borrowed operands. Boolean methods preserve operands. */
export function constructRecipe(value,dependencies){
  const {op,params:p}=value;
  const [a,b]=dependencies.map(entry=>entry.shape);
  switch(op){
    case 'solid-box': return makeBox([0,0,0],[p.x,p.y,p.z]);
    case 'solid-cylinder': return makeCylinder(p.radius,p.length,[0,0,0],[0,0,1]);
    case 'solid-sphere': return makeSphere(p.radius);
    case 'translate': return a.clone().translate(p.vector);
    case 'rotate': return a.clone().rotate(p.angle,p.pivot,p.axis);
    case 'union': return a.fuse(b);
    case 'subtract':
    case 'trim': return a.cut(b);
    case 'intersect': return a.intersect(b);
    default: throw new Error('Unsupported solid recipe '+op);
  }
}
