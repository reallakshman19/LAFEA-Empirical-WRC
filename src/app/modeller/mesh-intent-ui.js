import {pressureIntent,supportIntent} from './solver-intent.js';

/** Author the existing intent operations without exposing the general feature editor. */
export function mountMeshIntent(host,{getSnapshot,getDocument,apply}) {
  const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const details=make('details'),status=make('p'),edit=make('div');
  status.setAttribute('role','status');
  status.textContent='Add intent to current mapped CAD regions. No load or restraint is assumed.';
  details.append(make('summary','Supports and pressure'),edit,status);
  host.querySelector('#prepare-scope').closest('label').before(details);
  const label=(target,name,element)=>{
    const row=make('label',name);element.setAttribute('aria-label',name);row.append(element);target.append(row);return element;
  };
  const pick=(target,name,choices)=>{
    const select=label(target,name,make('select'));
    select.append(new Option('Select…',''),...choices.map(([value,text])=>new Option(text,value)));
    return select;
  };
  const kind=pick(edit,'Intent type',[['support-intent','Support'],['pressure-intent','Internal pressure']]);
  const id=label(edit,'Intent name',make('input'));
  const region=pick(edit,'Native region for intent',[]);
  const support=make('div'),pressure=make('div');
  const axes=['X','Y','Z'].map(axis=>pick(support,'Restrain global '+axis+' translation',[['free','Free'],['fixed','Fixed']]));
  const magnitude=label(pressure,'Pressure for mesh (MPa)',make('input'));magnitude.type='number';magnitude.step='any';magnitude.min='0';
  const thrust=pick(pressure,'Thrust basis for mesh pressure',[['included','Included'],['excluded','Not included'],['not-applicable','Not applicable']]);
  const add=make('button','Add mesh intent');add.type='button';
  edit.append(support,pressure,add);
  let source=null;
  function refresh(){
    if(!details.open)return;
    const doc=getDocument(),old=source===doc?region.value:'';
    const rows=kind.value?(getSnapshot(doc).regionOwnership??[]).filter(r=>r.state==='mapped'&&
      (kind.value!=='pressure-intent'||r.role==='inner')):[];
    region.replaceChildren(new Option('Select…',''),...rows.map(r=>new Option(r.id+' · '+r.target,r.id)));
    if(rows.some(r=>r.id===old))region.value=old;
    support.hidden=kind.value!=='support-intent';
    pressure.hidden=kind.value!=='pressure-intent';
    add.disabled=!rows.length;
    source=doc;
  }
  details.addEventListener('toggle',refresh);
  kind.addEventListener('change',refresh);
  add.onclick=()=>{
    try{
      const doc=getDocument(),name=id.value.trim(),type=kind.value,regionId=region.value;
      if(!name||doc.features.some(f=>f.id===name))throw Error('Enter an unused intent name.');
      if(!['support-intent','pressure-intent'].includes(type))throw Error('Choose an intent type.');
      const selected=getSnapshot(doc).regionOwnership.find(r=>r.id===regionId&&r.state==='mapped');
      if(!selected)throw Error('Choose a current mapped CAD region.');
      const params=type==='support-intent'?Object.fromEntries(axes.map((field,i)=>['xyz'[i],field.value])):
        {pressure:magnitude.value===''?NaN:Number(magnitude.value),thrustBasis:thrust.value};
      const input=[{kind:doc.features.find(f=>f.id===regionId)?.op,role:selected.role}];
      if(type==='support-intent')supportIntent(params,input);else pressureIntent(params,input);
      apply({id:name,op:type,params,inputs:[regionId]});
      status.textContent='Saved '+name+' on '+regionId+'. Exported intent is not a solver result.';
      id.value='';axes.forEach(field=>{field.value='';});magnitude.value='';thrust.value='';
    }catch(error){status.textContent=error.message;}
  };
  refresh();
  return {refresh};
}
