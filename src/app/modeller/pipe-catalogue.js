/** Verbatim nominal geometry from the pinned owner PipeComponentData legacy workbook catalogue.
 * Not independently verified against the ASME standard; user may edit dimensions. */
export const PIPE_CATALOGUE_SOURCE=Object.freeze({repository:'reallakshman19/PipeComponentData',commit:'d396b5d5cc124c5913fd5639fd8584ea7d5da853',path:'pipetools/js/pipeSpan/catalog.js',blob:'b56d5b9b43b93097496a5c19ee03c93e82f2a7db',workbook:'Pipe Span Check-FINAL.xlsx'});
export const PIPE_ROWS=Object.freeze([
  Object.freeze([0.75,"Sch 40",26.67,2.87]),
  Object.freeze([1,"Sch 40",33.4,3.38]),
  Object.freeze([1.5,"Sch 40",48.26,3.68]),
  Object.freeze([2,"Sch 40",60.32,3.91]),
  Object.freeze([2.5,"Sch 40",73.02,5.16]),
  Object.freeze([3,"Sch 40",88.9,5.49]),
  Object.freeze([4,"Sch 40",114.3,6.02]),
  Object.freeze([6,"Sch 40",168.27,7.11]),
  Object.freeze([8,"Sch 40",219.07,8.18]),
  Object.freeze([10,"Sch 40",273.05,9.27]),
  Object.freeze([12,"STD",323.85,9.53]),
  Object.freeze([14,"STD",355.6,9.53]),
  Object.freeze([16,"STD",406.4,9.53]),
  Object.freeze([18,"STD",457.2,9.53]),
  Object.freeze([20,"STD",508,9.53]),
  Object.freeze([22,"STD",558.8,9.53]),
  Object.freeze([24,"STD",609.6,9.53]),
  Object.freeze([26,"STD",660.4,9.53]),
  Object.freeze([28,"STD",711.2,9.53]),
  Object.freeze([30,"STD",762,9.53]),
  Object.freeze([32,"STD",812.8,9.53]),
  Object.freeze([34,"STD",863.6,9.53]),
  Object.freeze([36,"STD",914.4,9.53]),
  Object.freeze([42,"STD",1066.8,9.53]),
  Object.freeze([48,"STD",1219.2,9.53]),
  Object.freeze([0.75,"Sch 80",26.67,3.91]),
  Object.freeze([1,"Sch 80",33.4,4.55]),
  Object.freeze([1.5,"Sch 80",48.26,5.08]),
  Object.freeze([2,"Sch 80",60.32,5.54]),
  Object.freeze([3,"Sch 80",88.9,7.62]),
  Object.freeze([4,"Sch 80",114.3,8.56]),
  Object.freeze([6,"Sch 80",168.27,10.97]),
  Object.freeze([8,"Sch 80",219.07,12.7]),
  Object.freeze([10,"Sch 80",273.05,15.09]),
  Object.freeze([12,"XS",323.85,12.7]),
  Object.freeze([2,"10S",60.32,2.77]),
  Object.freeze([3,"10S",88.9,3.05]),
  Object.freeze([4,"10S",114.3,3.05]),
  Object.freeze([6,"10S",168.27,3.4]),
  Object.freeze([8,"10S",219.07,3.76]),
  Object.freeze([10,"10S",273.05,4.19]),
  Object.freeze([12,"10S",323.85,4.57]),
  Object.freeze([14,"10S",355.6,4.78]),
  Object.freeze([16,"10S",406.4,4.78]),
  Object.freeze([18,"10S",457.2,4.78]),
  Object.freeze([20,"10S",508,5.54]),
  Object.freeze([24,"10S",609.6,6.35])
]);
export function pipeCatalogueRow(nps,schedule){
  const row=PIPE_ROWS.find(r=>r[0]===nps&&r[1]===schedule);
  if(!row)throw Error('No exact NPS/schedule row; enter custom dimensions');
  return {nps:row[0],schedule:row[1],odMm:row[2],thicknessMm:row[3],source:PIPE_CATALOGUE_SOURCE};
}
export function mountPipeCatalogue(host,od,wall,caption){
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=caption+' (optional)';select.setAttribute('aria-label',caption+' (optional)');select.add(new Option('Custom dimensions',''));
  for(const [nps,schedule] of PIPE_ROWS)select.add(new Option('NPS '+nps+' / '+schedule,JSON.stringify([nps,schedule])));
  label.append(select);host.append(label);
  select.onchange=()=>{if(!select.value)return;const row=pipeCatalogueRow(...JSON.parse(select.value));od.value=String(row.odMm);wall.value=String(row.thicknessMm);};
  const clear=()=>{if(select.value){const row=pipeCatalogueRow(...JSON.parse(select.value));if(Number(od.value)!==row.odMm||Number(wall.value)!==row.thicknessMm)select.value='';}};
  od.addEventListener('input',clear);wall.addEventListener('input',clear);
  const note=document.createElement('small');note.textContent='Source: pinned PipeComponentData workbook catalogue; verify against project piping class.';host.append(note);
  return ()=>select.value?pipeCatalogueRow(...JSON.parse(select.value)):null;
}
