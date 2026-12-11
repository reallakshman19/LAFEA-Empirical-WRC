import {createMeasurementSession} from './measurement-session.js';
/** Model-space distance between current display surface picks, not exact BRep clearance. */
export function pointDistance(a,b){
  if(![a,b].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))throw Error('Two finite model-space points required');
  return Math.hypot(...a.map((v,i)=>v-b[i]));
}
export function pointAngle(a,b,c){
  const u=pointDistance(a,b),v=pointDistance(c,b);if(!u||!v)throw Error('Angle requires distinct points from the vertex');
  const dot=a.reduce((s,x,i)=>s+((x-b[i])/u)*((c[i]-b[i])/v),0);return Math.acos(Math.min(1,Math.max(-1,dot)))*180/Math.PI;
}
export function mountPointMeasurement(host,{getDocument,getCurrentBody,onPoints=()=>{}}){
  const details=document.createElement('details'),summary=document.createElement('summary'),label=document.createElement('label'),mode=document.createElement('input'),clear=document.createElement('button'),output=document.createElement('p');
  summary.textContent='Measure between surface points';mode.type='checkbox';label.textContent='Pick surface points';label.append(mode);const type=document.createElement('select');type.setAttribute('aria-label','Measurement type');type.add(new Option('Distance: two points','distance'));type.add(new Option('Angle: three points, middle is vertex','angle'));clear.type='button';clear.textContent='Clear measurement';output.setAttribute('role','status');
  details.append(summary,label,type,clear,output);host.append(details);
  details.id='native-point-measurement';output.dataset.role='point-measurement';const session=createMeasurementSession(getDocument,getCurrentBody);
  function instruction(){delete output.dataset.measurement;delete output.dataset.value;output.textContent='Choose '+(type.value==='angle'?'three points (middle is vertex)':'two points')+' on current native display surfaces; result is tessellation-based.';onPoints([]);}
  function reset(){session.reset();instruction();}
  function refresh(){if(session.refresh())instruction();}
  clear.onclick=reset;mode.onchange=reset;type.onchange=reset;details.addEventListener('toggle',()=>{if(!details.open)reset();});host.ownerDocument.addEventListener('keydown',e=>{if(e.key==='Escape'&&details.open&&mode.checked){mode.checked=false;reset();}});reset();
  return {enabled:()=>details.open&&mode.checked,refresh,pick(id,key,position){
    if(!details.open||!mode.checked)return false;
    const count=type.value==='angle'?3:2,result=session.pick(id,key,position,count);
    if(!result.accepted){delete output.dataset.measurement;delete output.dataset.value;output.textContent=result.reason;onPoints(session.points());return true;}
    const points=result.points;delete output.dataset.measurement;delete output.dataset.value;onPoints(points);
    const format=p=>p.id+' ('+p.position.map(v=>v.toFixed(3)).join(', ')+') mm';
    let message=' · Pick next point';if(points.length===count){try{const p=points.map(x=>x.position);const kind=type.value,value=kind==='angle'?pointAngle(...p):pointDistance(...p);output.dataset.measurement=kind;output.dataset.value=String(value);message=kind==='angle'?' · Angle '+value.toFixed(3)+'°':' · Distance '+value.toFixed(3)+' mm';message+=' (display approximation)';}catch(e){message=' · '+e.message;}}output.textContent=points.map(format).join(' → ')+message;
    return true;
  }};
}
