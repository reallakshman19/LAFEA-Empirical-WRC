import {assemblyLinks,hostCutTip} from './assembly-links.js';

// x is radial distance on the attachment axis, y is transverse to it.
const xAt=(r,y)=>Math.sqrt((r-y)*(r+y));
const edge=(r,x)=>x>=r?0:x<=0?r:xAt(r,x);
const valid=(...x)=>x.every(Number.isFinite);
const eps=(r)=>32*Number.EPSILON*Math.max(1,r);
function integrate(fn,points){
 let total=0;
 for(let j=1;j<points.length;j++){
  const lo=points[j-1],hi=points[j],n=128,h=(hi-lo)/n;
  if(h<=0)continue;
  let sum=fn(lo)+fn(hi);
  for(let i=1;i<n;i++)sum+=(i%2?4:2)*fn(lo+h*i);
  total+=sum*h/3;
 }
 return total;
}
function diskArea(R,a,from=0,to=a){
  const theta=(y)=>Math.asin(Math.min(a,Math.max(0,y))/a);
  return 4*integrate(t=>{
    const y=a*Math.sin(t),z=a*Math.cos(t);
    return z*z*R/xAt(R,y);
  },[theta(from),theta(to)]);
}
export function radialPadSeating(R,a,b,start,end){
 if(!valid(R,a,b,start,end)||!(0<b&&b<a&&a<R&&0<start&&start<end))return null;
 const from=edge(R,end),to=edge(R,start);
 const intendedArea=diskArea(R,a)-diskArea(R,b);
 const contactArea=Math.max(0,diskArea(R,a,from,to)-diskArea(R,b,from,to));
 const gap=Math.max(0,start-xAt(R,a),R-end);
 return {state:gap>eps(R)?'warning':'clear',intendedArea,contactArea,missingPercent:100*Math.max(0,1-contactArea/intendedArea),maxAxialGap:gap,minimumOverlap:R-xAt(R,a)};
}
export function radialBorePenetration(R,r,b,start,end){
 if(!valid(R,r,b,start,end)||!(0<b&&b<r&&r<R&&0<start&&start<end))return null;
 const limit=Math.max(0,start-xAt(r,b),R-end);
 if(limit<=eps(R))return {state:'clear',residualVolume:0};
 const theta=y=>Math.asin(Math.min(b,y)/b);
 // Split at each interval boundary so the integral does not straddle a kink.
 const breaks=[0,Math.PI/2,...[r,R].flatMap(rad=>[theta(edge(rad,start)),theta(edge(rad,end))])].sort((a,b)=>a-b);
 const residualVolume=4*integrate(t=>{
   const y=b*Math.sin(t),z=b*Math.cos(t),ri=xAt(r,y),ro=xAt(R,y);
   return z*z*(ro-ri-Math.max(0,Math.min(ro,end)-Math.max(ri,start)));
 },breaks);
 return {state:'warning',residualVolume};
}
const unavailable=reason=>({state:'unavailable',reason});
const pending={state:'pending',reason:'Waiting for current native geometry.'};
const coaxial=(a,b)=>a&&b&&a.inclination===0&&b.inclination===0&&a.station===b.station&&((a.azimuth-b.azimuth)%360===0);
export function radialConnectionChecks(document,values,native){
 const byId=new Map(document.features.map(f=>[f.id,f]));
 return assemblyLinks(document.features).filter(l=>l.pad||l.bore||l.unresolved||l.trim.params.assemblyLinks?.pad||l.trim.params.assemblyLinks?.bore).map(l=>{
  const {trim,host,placement,pad,padPlacement,padSection,padPath,bore,boreTool,section,source}=l;
  const row={id:trim.id};
  const p=placement.params,h=values.get(host.id),R=h?.section?.outer,r=h?.section?.inner;
  const supported=h?.kind==='annular-sweep'&&h.path.kind==='line-path'&&p.inclination===0&&!l.world;
  const within=b=>p.station*h.path.length>=b&&(1-p.station)*h.path.length>=b;
  function inspect(check,target){
   if(!check||l.unresolved)return unavailable('Requires an unambiguous radial attachment on a straight cylindrical host, clear of the host ends.');
   if(!native)return pending;
   return [host,trim,target].every(f=>native.has(f?.id))?check:unavailable('Current native body did not build; no result reported.');
  }
  let tip=null;
  try{tip=byId.get(hostCutTip(document.features,host.id));}catch{/* Ambiguous host cut branches. */}
  const ownCut=tip?.op==='subtract'&&tip.inputs[0]===host.id&&tip.inputs[1]===bore?.id;
  if(pad||trim.params.assemblyLinks?.pad){
   let result=null;
   if(supported&&pad&&padPath?.op==='line-path'&&coaxial(p,padPlacement?.params)){
    const a=padSection?.params.outerRadius,b=a-padSection?.params.thickness;
    const x0=R+padPlacement.params.offset;
    const neck=section?.params.outerRadius??source?.params.radius;
    const seatingHost=tip?.id===host.id||(ownCut&&coaxial(p,bore?.params)&&boreTool?.params.radius<b);
    if(seatingHost&&Math.abs(b-neck)<=eps(R)&&within(a)&&pad.params.bandThickness>0)result=radialPadSeating(R,a,b,x0,x0+padPath.params.length);
   }
   row.pad=inspect(result,pad);
   if(row.pad.state==='unavailable'&&tip?.id!==host.id&&!ownCut)
    row.pad=unavailable('Pad seating is not inferred across additional or ambiguous host cuts. Inspect the native contact faces.');
  }
  if(bore||trim.params.assemblyLinks?.bore){
   let result=null;
   if(supported&&boreTool?.op==='solid-cylinder'&&ownCut&&coaxial(p,bore.params)){
    const b=boreTool.params.radius,x0=R+bore.params.offset;
    if(within(b)&&section?.op==='annulus'&&Math.abs(b-(section.params.outerRadius-section.params.thickness))<=eps(R))
     result=radialBorePenetration(R,r,b,x0,x0+boreTool.params.length);
   }
   row.bore=inspect(result,tip);
   if(row.bore.state==='unavailable'&&tip?.op==='subtract'&&tip.inputs[0]!==host.id)
    row.bore=unavailable('Multiple cuts share this host; use a native bore inspection to verify the current opening.');
  }
  return row;
 }).filter(r=>r.pad||r.bore);
}
