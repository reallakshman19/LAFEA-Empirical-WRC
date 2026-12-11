/** Model-space distance between current display surface picks, not exact BRep clearance. */
export function pointDistance(a,b){
  if(![a,b].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))throw Error('Two finite model-space points required');
  return Math.hypot(...a.map((v,i)=>v-b[i]));
}
export function mountPointMeasurement(host,{getDocument,getCurrentBody}){
  const details=document.createElement('details'),summary=document.createElement('summary'),label=document.createElement('label'),mode=document.createElement('input'),clear=document.createElement('button'),output=document.createElement('p');
  summary.textContent='Measure between surface points';mode.type='checkbox';label.textContent='Pick two surface points';label.append(mode);clear.type='button';clear.textContent='Clear measurement';output.setAttribute('role','status');
  details.append(summary,label,clear,output);host.append(details);
  let source=null,points=[];
  function reset(){source=getDocument();points=[];output.textContent='Choose two points on current native display surfaces; result is tessellation-based.';}
  function refresh(){if(source!==getDocument()||points.some(p=>getCurrentBody(p.id)?.key!==p.key))reset();}
  clear.onclick=reset;mode.onchange=reset;reset();
  return {enabled:()=>details.open&&mode.checked,refresh,pick(id,key,position){
    if(!mode.checked)return false;
    refresh();
    const body=getCurrentBody(id);if(!key||body?.key!==key){output.textContent='Pick a current native surface, not an analytic or stale preview.';return true;}
    if(points.length===2)points=[];
    points.push({id,key,position});
    const format=p=>p.id+' ('+p.position.map(v=>v.toFixed(3)).join(', ')+') mm';
    output.textContent=points.map(format).join(' → ')+(points.length===2?' · Distance '+pointDistance(points[0].position,points[1].position).toFixed(3)+' mm (display approximation)':' · Pick second point');
    return true;
  }};
}
