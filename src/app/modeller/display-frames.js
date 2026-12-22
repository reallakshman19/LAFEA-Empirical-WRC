/**
 * Where each body of the feature graph ends up on the 3-D view. Display only: it reads the evaluated transforms, never
 * changes them, and no analysis uses it. Pure; no DOM, no kernel.
 * A frame is {origin, x, y, z}: a local point p sits at origin + p0·x + p1·y + p2·z.
 */
import {isSolid} from './solid-operations.js';
import {upstreamIds} from './geometry-status.js';

export const IDENTITY=Object.freeze({origin:[0,0,0],x:[1,0,0],y:[0,1,0],z:[0,0,1]});
export const turn=(f,v)=>[0,1,2].map(i=>v[0]*f.x[i]+v[1]*f.y[i]+v[2]*f.z[i]);
export const place=(f,p)=>turn(f,p).map((v,i)=>v+f.origin[i]);

/** Put `inner` inside `outer`. A missing step changes nothing, so its numbers pass through untouched. */
export function compose(outer,inner){
  if(outer===IDENTITY)return inner;
  if(inner===IDENTITY)return outer;
  return {origin:place(outer,inner.origin),x:turn(outer,inner.x),y:turn(outer,inner.y),z:turn(outer,inner.z)};
}
function rotation(axis,degrees){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),[u,v,w]=axis,k=1-c;
  return {origin:[0,0,0],x:[c+u*u*k,v*u*k+w*s,w*u*k-v*s],y:[u*v*k-w*s,c+v*v*k,w*v*k+u*s],z:[u*w*k+v*s,v*w*k-u*s,c+w*w*k]};
}
/** The rigid move one feature gives its body; none for a trim or a Boolean. */
export function stepFrame(value){
  const p=value?.params;
  if(['place-on-surface','place-in-frame','place-on-box-face'].includes(value?.op))return {...rotation(p.axis,p.angle),origin:p.origin};
  if(value?.op==='translate')return {...IDENTITY,origin:p.vector};
  if(value?.op==='rotate'){
    const r=rotation(p.axis,p.angle),q=turn(r,p.pivot);
    return {...r,origin:p.pivot.map((v,i)=>v-q[i])};
  }
  return IDENTITY;
}
/** The second input of these is the host the body sits on: the host itself is not moved. */
const ON_HOST=['trim','place-on-surface','trim-exterior','curved-pad','place-on-box-face'];

/**
 * Every place where `id` is used, in final model coordinates:
 * [{frame, tool, route, padBand, offset}]. `tool` marks a body that only cuts another one (a bore tool); `route` lists the
 * features it passes through; a reinforcing pad carries its band thickness and start offset.
 */
export function bodyPlaces(document,values,id){
  const users=new Map();
  for(const f of document.features)f.inputs.forEach((input,index)=>{
    const list=users.get(input)??[];list.push({feature:f,index});users.set(input,list);
  });
  const memo=new Map();
  const visit=body=>{
    if(memo.has(body))return memo.get(body);
    const out=[];
    for(const {feature,index} of users.get(body)??[]){
      const value=values.get(feature.id);
      if(!isSolid(value)||value.kind!=='solid-recipe'||(index===1&&ON_HOST.includes(value.op)))continue;
      for(const next of visit(feature.id))out.push({...next,frame:compose(next.frame,stepFrame(value)),route:[feature.id,...next.route],
        tool:next.tool||(value.op==='subtract'&&index===1),
        ...(value.op==='curved-pad'?{padBand:value.params.bandThickness}:{}),...(value.op==='place-on-surface'?{offset:feature.params.offset}:{})});
    }
    if(!out.length)out.push({frame:IDENTITY,tool:false,route:[]});
    const seen=new Set(),unique=out.filter(p=>{const key=JSON.stringify([p.frame,p.tool]);if(seen.has(key))return false;seen.add(key);return true;});
    memo.set(body,unique);return unique;
  };
  return visit(id);
}
/** Ids a body's shape or position depends on: what it is made of, and every placement it passes through. */
export function placeDependencies(document,values,id,where){
  const ids=upstreamIds(document.features,id);
  for(const step of where.route)if(stepFrame(values.get(step))!==IDENTITY)for(const up of upstreamIds(document.features,step))ids.add(up);
  return ids;
}
