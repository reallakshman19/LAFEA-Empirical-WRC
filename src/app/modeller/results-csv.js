const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
export function resultsCsv(model,store){
  if(store.source!==model)throw Error('Results belong to a different model revision');
  const rows=[['revision','screen','load','state','governing location','stress intensity (MPa)','tier']];
  for(const [id,{plan,result}] of store.entries)rows.push([model.revision,id,plan.load,result.ok?'calculated':'unavailable',result.ok?result.governing.location:'',result.ok?result.governing.stressIntensity:'',result.tier]);
  return rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
}
export function downloadResultsCsv(model,store){
  const blob=new Blob([resultsCsv(model,store)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='local-stress-results-r'+model.revision+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
