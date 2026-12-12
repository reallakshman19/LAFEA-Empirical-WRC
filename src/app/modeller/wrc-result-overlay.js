import {bandIndex,contourPeak,contourScale,FE_STRESS_RAMP} from '../wrc/fe-contour.js';

const radians=Math.PI/180;
const pointIds={A:[0,-1],B:[0,1],C:[-1,0],D:[1,0]};

/** Register the calculator's nominal jacket coordinates on a straight, radial host.
 *  s is arc length at the calculation's mean radius, not chord or world Y.
 *  The inner/outer overlay is visual registration on the model wall, not a BRep FE solve.
 */
export function projectStressPatch(input,host,{meanRadius,station},surface){
 if(host?.kind!=='annular-sweep'||host.path.kind!=='line-path'||input.shellType!=='CYLINDER')return null;
 const {outer,inner}=host.section;
 if(![meanRadius,station,input.attachmentAngle,outer,inner].every(Number.isFinite)||meanRadius<=0||
    station<0||station>host.path.length)return null;
 const offset=Math.max((outer-inner)/40,outer*0.0002);
 const radius=surface==='l'?inner-offset:outer+offset;
 if(radius<=0)return null;
 return (s,x)=>{
   const z=station+x;
   if(!Number.isFinite(s)||!Number.isFinite(z)||z<0||z>host.path.length)return null;
   const angle=input.attachmentAngle*radians+s/meanRadius;
   return [radius*Math.cos(angle),radius*Math.sin(angle),z];
 };
}
export function buildStressOverlay(plan,host,location,surface,solved=null){
 const g=location?.result.geometry;
 if(!g)return null;
 const useFe=solved?.locationId===location.id&&solved.result?.field?.triangles?.length>0;
 const field=useFe?solved.result.field:null;
 const meanRadius=useFe?solved.result.geometry.meanRadius:g.Rm;
 const station=useFe?solved.result.geometry.station:plan.input.attachmentStation;
 const project=projectStressPatch(plan.input,host,{meanRadius,station},surface);
 if(!project)return null;
 const [halfS,halfX]=g.rectangular?[g.c1,g.c2]:[g.r0,g.r0];
 if(![halfS,halfX].every(v=>Number.isFinite(v)&&v>0))return null;
 const feRows=new Map(useFe?solved.result.rows.map(row=>[row.location,row.fe]):[]);
 const refRows=new Map(useFe?solved.referenceRows.map(row=>[row.location,row.stressIntensity]):[]);
 const markers=location.result.rows.filter(r=>r.location.endsWith(surface)).flatMap(r=>{
   const sign=pointIds[r.location[0]];
   const position=sign&&project(sign[0]*halfS,sign[1]*halfX);
   if(!position)return [];
   const fe=feRows.get(r.location),ref=refRows.get(r.location);
   const label=useFe?r.location+' · FE '+(fe?.toFixed(2)??'—')+' MPa':r.location+' · '+r.stressIntensity.toFixed(2)+' MPa';
   return [{id:r.location,position,label,wrc:r.stressIntensity,fe,reference:ref}];
 });
 const positions=[],colors=[];
 const scale=field?contourScale(field):null;
 if(field)for(const t of field.triangles){
   const vertices=[project(t.v[0],t.v[1]),project(t.v[2],t.v[3]),project(t.v[4],t.v[5])];
   if(vertices.some(v=>!v)||!Number.isFinite(t[surface]))continue;
   positions.push(...vertices.flat());
   colors.push(FE_STRESS_RAMP[bandIndex(t[surface],scale)]);
 }
 return {markers,positions,colors,scale,peak:field?contourPeak(field,surface).value:null,surface,locationId:location.id};
}
