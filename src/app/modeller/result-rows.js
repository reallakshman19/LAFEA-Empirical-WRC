/** How a WRC 537 result and a load case are laid out in the Results card. The numbers come from the engines, unchanged. */
import {modellerWrcCase} from './wrc-case-export.js';
import {LOAD_DIRECTION} from './local-loads.js';
import {plainReason} from './plain-words.js';

const el=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
function saveFile(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
/** The WRC tab's own report page for this case: every step, equation and source, with the modeller's note first in its Notes. */
async function wrcRecord({plan,revision}){
  const [{buildWrcReportHtml},{calculateWrc537Cases},{CASE_SCHEMA}]=await Promise.all([import('../wrc/wrc-report.js'),import('../wrc/wrc-calc.js'),import('../wrc/vessel-model.js')]);
  const packet=modellerWrcCase({...plan,sourceRevision:revision},CASE_SCHEMA);
  const batch=calculateWrc537Cases(packet.case),cases=batch.cases.map(c=>({...c,result:{...c.result,warnings:[plan.warning,...(c.result.warnings??[])]}}));
  return buildWrcReportHtml({...batch,cases},{appVersion:typeof __BUILD_TIME__==='string'?`build ${__BUILD_TIME__}`:''});
}
function button(label,title,run,message){
  const b=el('button',label);b.type='button';b.title=title;if(/record$/u.test(label))b.dataset.record=title;
  b.addEventListener('click',()=>Promise.resolve().then(run).then(()=>{message.textContent='';},error=>{message.textContent=label+' did not work: '+error.message;}));
  return b;
}
/** "Print record" and "Download record" for a result; build() gives the record's page. */
export function recordButtons(name,what,build,message){
  return [
    button('Print record',what,async()=>{
      const win=window.open('','_blank'),html=await Promise.resolve().then(build).catch(error=>{win?.close();throw error;});
      if(!win){saveFile(name,html,'text/html');return;}
      win.document.open();win.document.write(html);win.document.close();win.focus();setTimeout(()=>win.print(),250);
    },message),
    button('Download record','The same record as a file',async()=>saveFile(name,await build(),'text/html'),message)
  ];
}
export function renderWrcResult(row,{plan,result,revision,tierText}){
  row.replaceChildren();
  const head=el('p','','result-row__head');head.append(el('span',plan.id,'result-row__name'));
  if(result.ok){
    head.append(el('strong',result.governing.stressIntensity.toFixed(3)+' MPa'),'largest stress intensity, at point '+result.governing.location+' ('+result.governing.label.toLowerCase()+')');
  }else head.append(result.reasons.map(r=>r.text).join(' '));
  row.append(head);
  if(result.ok)row.append(el('p',tierText,'result-row__note'));
  const notes=el('ul','','result-row__note');
  for(const text of [plan.warning,...result.warnings])if(text)notes.append(el('li',text));
  row.append(notes);
  const message=el('p','','result-row__note'),actions=el('div','','result-row__actions');message.setAttribute('role','status');
  actions.append(
    ...recordButtons(plan.id+'-wrc537-record.html','The WRC 537 calculation of '+plan.id+' with each step, equation and source',()=>wrcRecord({plan,revision}),message),
    button('Export WRC case: '+plan.id,'A case file the WRC calculator opens',async()=>{
      const {CASE_SCHEMA}=await import('../wrc/vessel-model.js');
      saveFile(plan.id+'-wrc-case.json',JSON.stringify(modellerWrcCase({...plan,sourceRevision:revision},CASE_SCHEMA)),'application/json');
    },message));
  row.append(actions,message);
}
const COMPONENTS=['Fx','Fy','Fz','Mx','My','Mz'];
const shown=v=>Number(v.toPrecision(6)).toLocaleString('en-US',{maximumFractionDigits:6});
/** Forces in N, moments in N·mm, at the junction on the host surface. */
export function renderLocalLoad(row,load){
  const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
  head.append(el('th','At the junction'),...COMPONENTS.map(k=>el('th',k+(k[0]==='F'?' (N)':' (N·mm)'))));
  for(const [name,values] of [['Model axes',load.global],['x along, y around, z out of the host',load.hostLocal]]){
    const line=body.insertRow();line.append(el('th',name),...COMPONENTS.map(k=>el('td',shown(values[k]))));
  }
  const title=el('p','','result-row__head');title.append(el('span',load.id,'result-row__name'),'loads on '+load.weld);
  row.replaceChildren(title,table,el('p',LOAD_DIRECTION+' '+(load.wrc?'WRC 537 directions: '+Object.entries(load.wrc).map(([k,v])=>k+' = '+shown(v)).join(', ')+'. ':'No WRC 537 directions for this host or angle. ')+plainReason(load.reason),'result-row__note'));
}
