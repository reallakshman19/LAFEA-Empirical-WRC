import {fields,labels} from './operation-fields.js';
import {linkedFeatureChanges} from './assembly-links.js';

/** A single editable projection of the canonical feature graph. */
export function parameterRows(model){
  return model.features.flatMap(f=>(fields[f.op]??[]).filter(([key,,kind])=>kind===undefined&&Number.isFinite(f.params[key])).map(([key,label])=>({id:f.id,key,label,operation:labels[f.op]??f.op,value:f.params[key]})));
}
export function parameterChanges(model,id,key,raw){
  const f=model.features.find(f=>f.id===id),field=f&&(fields[f.op]??[]).find(([k,,kind])=>k===key&&kind===undefined);
  const row=field&&Number.isFinite(f.params[key])?{label:field[1],value:f.params[key]}:null;
  if(!row)throw Error('Unknown editable numeric parameter');
  if(typeof raw!=='string'||!raw.trim()||!Number.isFinite(Number(raw)))throw Error('Enter a finite number for '+row.label);
  const value=Number(raw);
  if(value===row.value)return [];
  return linkedFeatureChanges(model,{...f,params:{...f.params,[key]:value}});
}
export function mountParameters(host,{getDocument,apply}){
  const details=document.createElement('details'),heading=document.createElement('summary'),filter=document.createElement('input'),list=document.createElement('div'),status=document.createElement('p');
  heading.textContent='Engineering parameters';filter.type='search';filter.placeholder='Filter feature or parameter';filter.setAttribute('aria-label','Find engineering parameter');status.setAttribute('role','status');
  list.style.maxHeight='40vh';list.style.overflow='auto';
  details.append(heading,filter,list,status);host.append(details);
  let shown=null;
  function refresh(force=false){
    if(!details.open)return;
    const model=getDocument();if(!force&&shown===model)return;shown=model;
    const query=filter.value.toLowerCase(),scroll=list.scrollTop;list.replaceChildren();
    for(const row of parameterRows(model).filter(r=>[r.id,r.key,r.label,r.operation].some(t=>t.toLowerCase().includes(query)))){
      const label=document.createElement('label'),input=document.createElement('input');
      label.textContent=row.id+' · '+row.label;input.type='number';input.step='any';input.value=String(row.value);
      input.addEventListener('change',()=>{
        try{if(getDocument()!==model)throw Error('Model changed; refresh the parameter list.');
          const changes=parameterChanges(model,row.id,row.key,input.value);if(changes.length)apply(changes);
          status.textContent=row.id+' · '+row.label+' saved';
        }catch(error){status.textContent=error.message;input.value=String(row.value);refresh();}
      });
      label.append(input);list.append(label);
    }
    list.scrollTop=scroll;
  }
  filter.addEventListener('input',()=>refresh(true));details.addEventListener('toggle',()=>refresh(true));
  return {refresh};
}
