import {assemblyLinks} from './assembly-links.js';
import {wrcAttachmentRoute} from './wrc-screen.js';
import {modellerWrcCase} from './wrc-case-export.js';
import {CASE_SCHEMA,caseFor,vesselFromFile} from '../wrc/vessel-model.js';
import {calculateWrcAttachment} from '../wrc/wrc-calc.js';

/** Include geometry-only assemblies and broken saved case nodes. Never infer a case from geometry. */
export function wrcApplicability(doc,values,plans,diagnostics){
 const byId=new Map(doc.features.map(f=>[f.id,f]));
 const links=new Map(assemblyLinks(doc.features).map(l=>[l.trim.id,l]));
 const planned=new Map(plans.map(p=>[p.id,p])),groups=new Map();
 for(const trim of doc.features.filter(f=>f.op==='trim-exterior')){
  const placement=byId.get(trim.inputs[0]),link=links.get(trim.id);
  if(placement?.op!=='place-on-surface')continue;
  const weld=link?.welds.length===1?link.welds[0]:null;
  const route=wrcAttachmentRoute(values.get(trim.inputs[1]),placement.params,values.get(placement.inputs[0]),weld?.params.intent);
  if((placement.inputs[1]!==trim.inputs[1]||link?.unresolved)&&route.kind!=='external'){
   route.kind='review';route.reason=link?.warnings.join(' ')||'The attachment placement and cut do not reference the same shell.';
  }
  groups.set(trim.id,{id:trim.id,route,weld:weld?.id,cases:[]});
 }
 for(const f of doc.features.filter(f=>f.op==='wrc-screen')){
  const p=planned.get(f.id),ref=byId.get(f.inputs[0]);
  const weld=ref?.op==='weld-interface'?ref:ref?.op==='local-load'?byId.get(ref.inputs[0]):null;
  const key=p?.attachment??weld?.inputs[0]??null;
  if(!groups.has(key))groups.set(key,{id:key,route:{kind:'review',reason:'No linked attachment geometry could be identified.'},cases:[]});
  groups.get(key).cases.push(p??{id:f.id,caseName:f.params.caseName,attachment:key,state:'unavailable',
    reason:diagnostics.get(f.id)??'The model could not prepare this saved case.'});
 }
 return groups;
}

/** Use the exact exported/normalized case and the calculator's own limits. No parallel chart rules or result promotion. */
export function checkWrcLimits(plan,revision){
 const packet=modellerWrcCase({...plan,sourceRevision:revision},CASE_SCHEMA);
 const vessel=vesselFromFile(packet);
 const {ok,reasons,warnings}=calculateWrcAttachment(caseFor(vessel));
 const incomplete=reasons.length&&reasons.every(r=>r.kind==='INPUT'||r.kind==='PAD'||r.kind==='AXES');
 return {state:ok?'within':incomplete?'review':'outside',reasons,warnings};
}
