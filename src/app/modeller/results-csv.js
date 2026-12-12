const quote=v=>{const raw=String(v??'');const text=typeof v==='string'&&/^[\s]*[=+\-@\t\r\n]/u.test(raw)?"'"+raw:raw;return '"'+text.replaceAll('"','""')+'"';};
export function resultsCsv(model,store){
 if(store.source!==model)throw Error('Results belong to a different model revision');
 const rows=[['revision','screen','load','state','governing location','stress intensity (MPa)','tier','reason']];
 for(const screen of model.features.filter(f=>f.op==='wrc-screen')){
  const entry=store.entries.get(screen.id),plan=store.plans?.get(screen.id),failure=store.failures?.get(screen.id);
  const unavailable=reason=>[model.revision,screen.id,screen.inputs[0],'unavailable','','','',reason];
  if(plan&&(plan.id!==screen.id||plan.load!==screen.inputs[0])){rows.push(unavailable('Plan identity differs from current screen'));continue;}
  if(plan&&plan.state!=='ready'){rows.push(unavailable(plan.reason??'Screen unavailable'));continue;}
  if(failure){rows.push(unavailable(failure));continue;}
  if(store.stale?.has(screen.id)){rows.push([model.revision,screen.id,screen.inputs[0],'stale','','','','Recalculate in WRC; previous result was for revision '+store.stale.get(screen.id)]);continue;}
  if(!entry){rows.push([model.revision,screen.id,screen.inputs[0],plan?'pending':'unavailable','','','',plan?'Calculation pending':'No current screen plan']);continue;}
  if(entry.plan?.id!==screen.id||entry.plan?.load!==screen.inputs[0]||(plan&&entry.plan!==plan)){rows.push(unavailable('Calculation identity differs from current plan'));continue;}
  const result=entry.result;
  if(!result?.ok){rows.push(unavailable(result?.reasons?.map(r=>r.text).join('; ')||'Calculation unavailable'));continue;}
  if(!Number.isFinite(result.governing?.stressIntensity)||!result.governing?.location){rows.push(unavailable('Missing finite governing result'));continue;}
  rows.push([model.revision,screen.id,screen.inputs[0],'calculated',result.governing.location,result.governing.stressIntensity,result.tier,[plan?.caseName?'Case: '+plan.caseName:'',Number.isInteger(entry.calculatedRevision)&&entry.calculatedRevision!==model.revision?'Calculated at revision '+entry.calculatedRevision+'; inputs and geometry unchanged.':''].filter(Boolean).join(' ')]);
 }
 return rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
}
export function downloadResultsCsv(model,store){
 const blob=new Blob([resultsCsv(model,store)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='local-stress-results-r'+model.revision+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
