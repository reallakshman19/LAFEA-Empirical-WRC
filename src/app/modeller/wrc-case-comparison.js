export function mountWrcComparison(host,{show}){
 const make=(tag,text)=>Object.assign(host.ownerDocument.createElement(tag),{textContent:text??''});
 const title=make('h3','Compare WRC load cases'),note=make('p'),summary=make('p'),scroller=make('div'),table=make('table'),header=table.createTHead().insertRow(),body=table.createTBody();
 for(const name of ['Case','Status','Stress intensity (MPa)','Location','View']){
  const th=make('th',name);th.scope='col';header.append(th);
 }
 scroller.className='wrc-comparison-scroll';scroller.append(table);host.append(title,note,summary,scroller);
 let key='';
 return ({attachment,rows,active})=>{
  host.hidden=!attachment||rows.length<2;
  if(host.hidden)return;
  const nextKey=JSON.stringify([attachment,rows,active]);if(nextKey===key)return;key=nextKey;
  const valid=rows.filter(row=>row.state==='Current');
  const governing=valid.reduce((best,row)=>best===null||row.stress>best?row.stress:best,null);
  note.textContent='Attachment: '+attachment+'. Only current calculations are compared.';
  summary.textContent=valid.length+' of '+rows.length+' current'+(governing===null?'.':'; highest '+governing.toFixed(3)+' MPa.');
  body.replaceChildren(...rows.map(row=>{
   const tr=make('tr');tr.dataset.comparisonCase=row.id;
   if(row.id===active)tr.setAttribute('aria-current','true');
   const isHighest=row.state==='Current'&&row.stress===governing;
   if(isHighest)tr.dataset.governing='true';
   const name=make('th',row.name);name.scope='row';tr.append(name);
   for(const value of [row.state+(isHighest?' · Highest':''),row.stress?.toFixed(3)??'—',row.location??'—'])tr.append(make('td',value));
   const cell=make('td');
   if(row.state==='Current'){
    const button=make('button','Show point');button.type='button';button.setAttribute('aria-label','Show governing point for '+row.name);
    button.onclick=()=>show(row.id);cell.append(button);
   }
   tr.append(cell);return tr;
  }));
 };
}
