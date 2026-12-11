import {nativePoint} from './engineering-regions.js';

const TURN=2*Math.PI;
const wrap=a=>((a%TURN)+TURN)%TURN;
const failure=reason=>({ok:false,reason});
/** Derive the circular section from the actual placement dependency, not a name or UI preset. */
export function placedTubeSection(placed,source){
  if(placed?.value?.op!=='place-on-surface')return null;
  const p=placed.value.params;
  let outer,inner,length;
  if(source?.value?.kind==='annular-sweep'&&source.value.path.kind==='line-path'){
    ({outer,inner}=source.value.section);length=source.value.path.length;
  }else if(source?.value?.op==='solid-cylinder'){
    outer=source.value.params.radius;inner=0;length=source.value.params.length;
  }else return null;
  if(![outer,inner,length].every(Number.isFinite)||outer<=inner||inner<0||length<=0)return null;
  return {outer,inner,length,transform:{op:'translate',params:{vector:p.origin},previous:{op:'rotate',params:{axis:p.axis,angle:p.angle,pivot:[0,0,0]},previous:null}}};
}
/** Determine coverage of the projected circumference. Repeated shared edges are removed upstream.
 * Orientation of BRep edges is immaterial; gaps and overlapping distinct edges are not.
 */
export function angularCoverage(arcs,tolerance){
  const intervals=[];let traversed=0;
  for(const arc of arcs){
    for(let i=1;i<arc.length;i++){
      const first=wrap(arc[i-1]),delta=wrap(arc[i]-arc[i-1]+Math.PI)-Math.PI;
      if(Math.abs(delta)<=Number.EPSILON)continue;
      const start=wrap(delta<0?first+delta:first),end=start+Math.abs(delta);
      traversed+=Math.abs(delta);
      if(end>TURN){intervals.push([start,TURN],[0,end-TURN]);}
      else intervals.push([start,end]);
    }
  }
  intervals.sort((a,b)=>a[0]-b[0]);
  let covered=0,end=0;
  for(const [a,b] of intervals){covered+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}
  return {covered,traversed,complete:Math.abs(covered-TURN)<=tolerance&&Math.abs(traversed-TURN)<=tolerance};
}
/** Sum disjoint contact patches and measure only edges lying on the attachment OD/ID.
 * CAD parameter seams across the footprint do not belong to either physical boundary.
 * Edge IDs are session-local exact topological identity assigned by the kernel adapter.
 */
export function circularFootprint(faces,section,tolerance){
  if(!section)return failure('A directly surface-placed straight circular attachment is required for complete trace verification');
  if(!faces.length)return failure('No matching trimmed host-contact face');
  if(new Set(faces.map(f=>f.id)).size!==faces.length)return failure('Duplicate contact patch');
  const edges=new Map();let area=0;
  for(const face of faces){
    if(!Number.isFinite(face.area)||face.area<=0||!Array.isArray(face.edges))return failure('Invalid contact patch measurement');
    area+=face.area;
    for(const edge of face.edges){
      if(!edges.has(edge.id))edges.set(edge.id,edge);
    }
  }
  const outer=[],inner=[];let traceLength=0,innerLength=0;
  for(const edge of edges.values()){
    if(!Number.isFinite(edge.length)||edge.length<=0||!Array.isArray(edge.points)||edge.points.length<3)return failure('Invalid contact edge measurement');
    const local=edge.points.map(p=>nativePoint(p,section));
    const radii=local.map(([x,y])=>Math.hypot(x,y));
    const onOuter=radii.every(r=>Math.abs(r-section.outer)<=tolerance);
    const onInner=section.inner>0&&radii.every(r=>Math.abs(r-section.inner)<=tolerance);
    if(onOuter&&onInner)return failure('Ambiguous inner and outer attachment boundary');
    if(!onOuter&&!onInner)continue; // internal seam, or a noncircular perimeter fragment
    if(local.some(p=>p[2]<-tolerance||p[2]>section.length+tolerance))return failure('Contact edge lies beyond attachment axial extent');
    const angles=local.map(([x,y])=>Math.atan2(y,x));
    if(onOuter){outer.push(angles);traceLength+=edge.length;}
    else{inner.push(angles);innerLength+=edge.length;}
  }
  const outerCoverage=angularCoverage(outer,Math.max(1e-9,tolerance/section.outer));
  if(!outerCoverage.complete)return failure('Incomplete or overlapping projected outer boundary: '+outerCoverage.covered.toFixed(6)+' rad, traversed '+outerCoverage.traversed.toFixed(6));
  if(section.inner>0&&!angularCoverage(inner,Math.max(1e-9,tolerance/section.inner)).complete)return failure('Incomplete or overlapping projected inner boundary');
  const projectedArea=Math.PI*(section.outer**2-section.inner**2);
  const areaSlack=2*Math.PI*(section.outer+section.inner)*tolerance;
  if(area<projectedArea-areaSlack)return failure('Measured footprint below projected annular area: '+area);
  if(traceLength<2*Math.PI*section.outer-tolerance)return failure('Measured outer trace below projected circumference: '+traceLength);
  return {ok:true,area,traceLength,innerLength,faceCount:faces.length,edgeCount:edges.size};
}
