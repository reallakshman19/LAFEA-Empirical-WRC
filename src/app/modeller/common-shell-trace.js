import {triangleMeanRatio} from './mesh-triangle-quality.js';
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const norm=a=>Math.hypot(...a),distance=(a,b)=>norm(sub(a,b)),lerp=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const wrap=x=>((x%1)+1)%1;
const eps=Number.EPSILON*128; // numerical roundoff, not a geometric tolerance
const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
function path(loop){
 if(loop.nodes.length<3||new Set(loop.nodes.map(n=>n.id)).size!==loop.nodes.length)throw Error('Invalid interface loop');
 const nodes=loop.nodes, lengths=nodes.map((n,i)=>distance(n.position,nodes[(i+1)%nodes.length].position));
 if(lengths.some(l=>!(l>0)))throw Error('Degenerate interface edge');
 const total=lengths.reduce((s,x)=>s+x,0),stations=[0];
 for(const l of lengths)stations.push(stations.at(-1)+l/total);
 stations[stations.length-1]=1;
 return {nodes,stations};
}
function sample(p,s){
 s=wrap(s);const n=p.nodes.length;
 for(let i=0;i<n;i++)if(Math.abs(s-p.stations[i])<=eps)return {position:p.nodes[i].position,id:p.nodes[i].id};
 if(s>=1-eps)return {position:p.nodes[0].position,id:p.nodes[0].id};
 let lo=0,hi=n;while(hi-lo>1){const m=(lo+hi)>>1;if(p.stations[m]<=s)lo=m;else hi=m;}
 const a=p.nodes[lo],b=p.nodes[(lo+1)%n],t=(s-p.stations[lo])/(p.stations[lo+1]-p.stations[lo]);
 return {position:lerp(a.position,b.position,t),a:a.id,b:b.id,t};
}
function anchor(point,p){
 const rows=p.nodes.map((a,i)=>{
  const b=p.nodes[(i+1)%p.nodes.length],d=sub(b.position,a.position);
  const t=Math.max(0,Math.min(1,dot(sub(point,a.position),d)/dot(d,d)));
  return {s:wrap(p.stations[i]+t*(p.stations[i+1]-p.stations[i])),distance:distance(point,lerp(a.position,b.position,t))};
 }).sort((a,b)=>a.distance-b.distance);
 const a=rows[0],same=rows.filter(b=>Math.abs(b.distance-a.distance)<=eps*Math.max(1,a.distance)&&Math.min(Math.abs(b.s-a.s),1-Math.abs(b.s-a.s))>eps);
 if(same.length)throw Error('Ambiguous common trace anchor');
 return a.s;
}
function stations(a,b,origin,dir){
 const raw=[...a.stations.slice(0,-1),...b.stations.slice(0,-1).map(s=>wrap(dir*(s-origin)))].map(s=>s>1-eps?0:s).sort((x,y)=>x-y);
 return raw.filter((s,i)=>i===0||s-raw[i-1]>eps);
}
/** Explicit common parameter trace over both existing native returned polylines.
 * Both original vertex sets are retained; no CAD projection or geometry movement. */
export function commonTrace(aLoop,bLoop,maxOffsetMm){
 if(!Number.isFinite(maxOffsetMm)||maxOffsetMm<=0)throw Error('Explicit positive joint offset required');
 const a=path(aLoop),b=path(bLoop),origin=anchor(a.nodes[0].position,b);
 const candidates=[1,-1].map(dir=>{
  const ss=stations(a,b,origin,dir),pairs=ss.map(s=>({a:sample(a,s),b:sample(b,origin+dir*s)}));
  const maxDistance=pairs.reduce((m,p)=>Math.max(m,distance(p.a.position,p.b.position)),0);
  return {pairs,maxDistance,dir};
 }).filter(c=>c.maxDistance<=maxOffsetMm);
 if(candidates.length!==1)throw Error(candidates.length?'Ambiguous common trace direction':'Common trace exceeds explicit offset');
 return candidates[0];
}
function splitMesh(bundle,samples,minQuality){
 const nodes=new Map(bundle.nodes.map(([id,...p])=>[id,p])),props=new Map(bundle.nodeProperties.map(p=>[p.nodeId,p])),splits=new Map();
 let next=bundle.nodes.reduce((m,n)=>Math.max(m,n[0]),0);
 const ids=samples.map(s=>{
  if(s.id!==undefined)return s.id;
  const pa=props.get(s.a),pb=props.get(s.b);
  if(!pa||!pb)throw Error('Missing native boundary property');
  const id=++next;if(!Number.isSafeInteger(id))throw Error('Node ID range exhausted');
  const director=lerp(pa.director,pb.director,s.t),n=norm(director);
  if(!(n>0))throw Error('Invalid interpolated wall director');
  const outerOffsetMm=pa.outerOffsetMm+(pb.outerOffsetMm-pa.outerOffsetMm)*s.t,innerOffsetMm=pa.innerOffsetMm+(pb.innerOffsetMm-pa.innerOffsetMm)*s.t;
  nodes.set(id,s.position);props.set(id,{nodeId:id,director:director.map(x=>x/n),outerOffsetMm,innerOffsetMm,thicknessMm:outerOffsetMm-innerOffsetMm});
  const k=edgeKey(s.a,s.b),row=splits.get(k)??[];
  row.push({id,t:s.a<s.b?s.t:1-s.t});splits.set(k,row);return id;
 });
 const triangles=[],used=new Map();let worst=1,changed=0;
 for(const tri of bundle.triangles){
  let parts=[tri];
  for(let k=0;k<3;k++){
   const a=tri[k],b=tri[(k+1)%3],key=edgeKey(a,b),row=splits.get(key);if(!row)continue;
   used.set(key,(used.get(key)??0)+1);
   const chain=[a,...[...row].sort((x,y)=>a<b?x.t-y.t:y.t-x.t).map(x=>x.id),b];
   const index=parts.findIndex(p=>p.some((v,i)=>v===a&&p[(i+1)%3]===b));
   if(index<0)throw Error('Boundary split lost original oriented edge');
   const p=parts[index],c=p.find(v=>v!==a&&v!==b);
   parts.splice(index,1,...chain.slice(0,-1).map((id,i)=>[id,chain[i+1],c]));
  }
  if(parts.length>1){
   changed+=parts.length-1;
   for(const p of parts){const q=triangleMeanRatio(...p.map(id=>nodes.get(id)));worst=Math.min(worst,q);if(q<minQuality)throw Error('Refined triangle below selected quality threshold');}
  }
  triangles.push(...parts);
 }
 if([...splits.keys()].some(k=>used.get(k)!==1))throw Error('Selected trace is not an exterior shell boundary');
 return {bundle:{...bundle,nodes:[...nodes].map(([id,p])=>[id,...p]),nodeProperties:[...props.values()],triangles},ids,addedNodes:nodes.size-bundle.nodes.length,addedFacets:changed,minimumNewTriangleQuality:changed?worst:null};
}
export function refineCommonTrace(aBundle,bBundle,aLoop,bLoop,settings){
 const {maxOffsetMm,minTriangleQuality}=settings;
 if(!Number.isFinite(minTriangleQuality)||minTriangleQuality<=0||minTriangleQuality>1)throw Error('Explicit triangle quality threshold in (0,1] required');
 if(aBundle.bodyId===bBundle.bodyId)throw Error('Select distinct shell bodies');
 const trace=commonTrace(aLoop,bLoop,maxOffsetMm);
 const a=splitMesh(aBundle,trace.pairs.map(p=>p.a),minTriangleQuality),b=splitMesh(bBundle,trace.pairs.map(p=>p.b),minTriangleQuality);
 return {a,b,pairs:trace.pairs.length,maxOffsetMm:trace.maxDistance,method:'common arc-length trace; split original linear boundary triangles',limitations:'Interpolated wall properties and original piecewise-linear surfaces; not a fresh native CAD remesh'};
}
