import {validateLafeaPlanarGeometryTopology} from '../../workspace/lafea-analysis-geometry-topology.js';
const tau=2*Math.PI;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const delta=(a,b)=>((b-a)%tau+tau)%tau;
/** Exact circumcircle and signed sweep through the supplied middle point. */
export function circularSegment(a,m,b){
  if(![a,m,b].every(point)||same(a,m)||same(m,b)||same(a,b))throw Error('Arc requires three distinct finite points');
  const u=sub(m,a),v=sub(b,a),d=2*cross(u,v),uu=u[0]**2+u[1]**2,vv=v[0]**2+v[1]**2;
  if(Math.abs(d)<=Number.EPSILON*8*Math.max(uu,vv))throw Error('Arc points are collinear');
  const c=[(uu*v[1]-vv*u[1])/d,(u[0]*vv-v[0]*uu)/d];
  const center=[a[0]+c[0],a[1]+c[1]],radius=Math.hypot(...c);
  const angle=p=>Math.atan2(p[1]-center[1],p[0]-center[0]);
  const start=angle(a),end=angle(b),mid=angle(m),positive=delta(start,end);
  const sweep=delta(start,mid)<positive?positive:positive-tau;
  if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(sweep)||Math.abs(sweep)<=Number.EPSILON)throw Error('Invalid circular arc');
  return {center,radius,sweep};
}
function loopTopology(segments){
  const vertices=segments.map((s,i)=>({vertexId:String(i),x:s.a[0],y:s.a[1]}));
  const rows=segments.map((s,i)=>{
    const row={segmentId:String(i),startVertexId:String(i),endVertexId:String((i+1)%segments.length),type:s.m?'CIRCULAR_ARC':'LINE'};
    if(s.m){const a=circularSegment(s.a,s.m,s.b);Object.assign(row,{centerX:a.center[0],centerY:a.center[1],radius:a.radius,sweep:a.sweep>0?'CCW':'CW'});}
    return row;
  });
  validateLafeaPlanarGeometryTopology({vertices,segments:rows,loops:[{loopId:'outer',role:'OUTER',segmentIds:rows.map(r=>r.segmentId)}]});
}
function twiceArea(segments){
  return segments.reduce((sum,s)=>{
    if(!s.m)return sum+cross(s.a,s.b);
    const {radius,sweep}=circularSegment(s.a,s.m,s.b);
    return sum+cross(s.a,s.b)+radius*radius*(sweep-Math.sin(sweep));
  },0);
}
/** Explicit single closed line/arc wire. No snapping, approximation or hidden radius. */
export function curvedProfile(raw,depth){
  if(!Number.isFinite(depth)||depth<=0)throw Error('Positive extrusion depth required');
  let segments;try{segments=JSON.parse(raw);}catch{throw Error('Enter JSON line/arc segments');}
  if(!Array.isArray(segments)||segments.length<3||!segments.every(s=>s&&point(s.a)&&point(s.b)&&(s.m===undefined||point(s.m))&&!same(s.a,s.b)))throw Error('At least three nonzero line/arc segments with finite XY coordinates required');
  for(let i=0;i<segments.length;i++)if(!same(segments[i].b,segments[(i+1)%segments.length].a))throw Error('Profile segments must form an exactly connected closed wire');
  // Translation-neutral area and topology; native coordinates retained.
  const origin=segments[0].a;
  const shift=s=>({a:sub(s.a,origin),b:sub(s.b,origin),...(s.m?{m:sub(s.m,origin)}:{})});
  let local=segments.map(shift),area=twiceArea(local)/2;
  if(!Number.isFinite(area)||area===0)throw Error('Profile area must be nonzero');
  if(area<0){
    const reverse=s=>({a:s.b,b:s.a,...(s.m?{m:s.m}:{})});
    segments=segments.slice().reverse().map(reverse);local=segments.map(shift);area=-area;
  }
  loopTopology(local);
  const volume=area*depth;if(!Number.isFinite(volume)||volume<=0)throw Error('Invalid extrusion volume');
  return {segments:segments.map(s=>({a:[...s.a,0],b:[...s.b,0],...(s.m?{m:[...s.m,0]}:{})})),depth,area,volume};
}
