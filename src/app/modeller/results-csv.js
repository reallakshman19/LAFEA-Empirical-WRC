const quote=v=>{const raw=String(v??'');const text=typeof v==='string'&&/^[\s]*[=+\-@\t\r\n]/u.test(raw)?"'"+raw:raw;return '"'+text.replaceAll('"','""')+'"';};
export function resultsCsv(model,store){
  if(store.source!==model)throw Error('Results belong to a different model revision');
  const rows=[['revision','screen','load','state','governing location','stress intensity (MPa)','tier']];
  for(const screen of model.features.filter(f=>f.op==='wrc-screen')){const entry=store.entries.get(screen.id);if(!entry){rows.push([model.revision,screen.id,screen.inputs[0],'pending or unavailable','','','']);continue;}const {plan,result}=entry;rows.push([model.revision,screen.id,plan.load,result.ok?'calculated':'unavailable',result.ok?result.governing.location:'',result.ok?result.governing.stressIntensity:'',result.tier]);}
  return rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
}
export function downloadResultsCsv(model,store){
  const blob=new Blob([resultsCsv(model,store)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='local-stress-results-r'+model.revision+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
