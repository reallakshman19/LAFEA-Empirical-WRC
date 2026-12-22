/** The flat base (local z = 0) of a body whose shape is fixed by its own sizes. Pure; no DOM, no kernel. */
import {circularSegment} from './curved-profile.js';
const TURN=2*Math.PI,SIDES=72,PER_SIDE=8;
const circle=r=>Array.from({length:SIDES},(_,i)=>[r*Math.cos(TURN*i/SIDES),r*Math.sin(TURN*i/SIDES)]);
function sides(points){
  return points.flatMap((a,i)=>{const b=points[(i+1)%points.length];return Array.from({length:PER_SIDE},(_,k)=>[a[0]+(b[0]-a[0])*k/PER_SIDE,a[1]+(b[1]-a[1])*k/PER_SIDE]);});
}
function segmentPoints(segments){
  return segments.flatMap(({a,m,b})=>{
    if(!m)return Array.from({length:PER_SIDE},(_,k)=>[a[0]+(b[0]-a[0])*k/PER_SIDE,a[1]+(b[1]-a[1])*k/PER_SIDE]);
    const {center,radius,sweep}=circularSegment(a.slice(0,2),m.slice(0,2),b.slice(0,2)),start=Math.atan2(a[1]-center[1],a[0]-center[0]);
    const n=Math.max(4,Math.ceil(Math.abs(sweep)/(TURN/SIDES)));
    return Array.from({length:n},(_,k)=>[center[0]+radius*Math.cos(start+sweep*k/n),center[1]+radius*Math.sin(start+sweep*k/n)]);
  });
}
/** {outer, inner, height}: closed point loops in local x, y; `inner` is the hole of a tube. Null when the base is not flat. */
export function baseOutline(value){
  if(value?.kind==='annular-sweep')return value.path.kind==='line-path'?{outer:circle(value.section.outer),inner:circle(value.section.inner),height:value.path.length}:null;
  const p=value?.params;
  switch(value?.op){
    case 'solid-cylinder':return {outer:circle(p.radius),inner:null,height:p.length};
    case 'solid-box':return {outer:sides([[0,0],[p.x,0],[p.x,p.y],[0,p.y]]),inner:null,height:p.z};
    case 'polygon-extrude':case 'dimensioned-extrude':return {outer:sides(p.points),inner:null,height:p.depth};
    case 'rounded-rectangle-extrude':case 'curved-profile-extrude':return {outer:segmentPoints(p.segments),inner:null,height:p.depth};
    case 'sector-extrude':{const [a,m,b]=p.points,o=[0,0];return {outer:segmentPoints([{a:o,b:a},{a,m,b},{a:b,b:o}]),inner:null,height:p.depth};}
    default:return null;
  }
}
