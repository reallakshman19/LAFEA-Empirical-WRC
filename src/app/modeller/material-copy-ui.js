import { materialCopy, materialCopyEvidence, materialCopyFields } from './material-reference.js';

export function mountMaterialCopies(form,host,feature,op,model,values){
 const scopes=materialCopyFields[op];
 if(!scopes)return {};
 const doc=host.ownerDocument;
 const materials=model.features.flatMap(({id})=>{
   const m=values.get(id);
   return m?.kind==='material-definition'?[[id,m]]:[];
 });
 const copies={};
 const group=doc.createElement('fieldset'),title=doc.createElement('legend');
 title.textContent='Reuse a material';group.append(title);
 for(const [scope,{label,keys:[e,nu]}] of Object.entries(scopes)){
   const select=doc.createElement('select'),line=doc.createElement('label'),button=doc.createElement('button'),note=doc.createElement('p');
   select.add(new Option(materials.length?'Choose material':'No material defined',''));
   for(const [id,m] of materials)select.add(new Option(m.grade+' ('+id+')',id));
   select.setAttribute('aria-label',label);line.append(label,select);button.type='button';button.textContent=scope==='reference'?'Copy shell FE material values':'Copy '+label.toLowerCase()+' values';button.disabled=true;
   note.setAttribute('role','status');note.dataset.materialCopy=scope;
   const E=form.elements.namedItem(e),v=form.elements.namedItem(nu);
   const previous=feature?.params.materialCopies?.[scope];
   if(previous)copies[scope]=previous;
   const display=(draft=false)=>{
     const record=materialCopyEvidence({op,params:{materialCopies:copies,[e]:E.value===''?null:Number(E.value),[nu]:v.value===''?null:Number(v.value)}},values).find(r=>r.scope===scope);
     if(!record){note.textContent='Copying fills the form only. Apply feature to save.';return;}
     const state={copied:'Copied values match',overridden:'Values edited manually', 'source-changed':'Source changed or unavailable', 'source-changed-and-overridden':'Source changed or unavailable; values edited manually'}[record.state];
     note.textContent=state+': '+record.grade+' ('+record.materialId+'), '+record.source+'.'+(draft?' Apply feature to save.':' Saved values do not follow source edits.');
   };
   select.onchange=()=>{
     const m=values.get(select.value);
     button.disabled=!m;
     if(!m){display();return;}
     note.textContent='Selected source: '+m.source+'. '+m.elasticModulus+' MPa; Poisson ratio '+m.poissonRatio+'. Copy fills the form only.';
   };
   button.onclick=()=>{
     const m=values.get(select.value);if(m?.kind!=='material-definition')return;
     copies[scope]=materialCopy(select.value,m,model.revision);
     E.value=String(m.elasticModulus);v.value=String(m.poissonRatio);
     for(const input of [E,v])input.dispatchEvent(new Event('input',{bubbles:true}));
     display(true);
   };
   E.addEventListener('input',()=>display(true));v.addEventListener('input',()=>display(true));
   display();group.append(line,button,note);
 }
 host.prepend(group);
 return copies;
}

export function mountMaterialsTool(host,{define,open}){
 const doc=host.ownerDocument,card=doc.createElement('details'),title=doc.createElement('summary'),hint=doc.createElement('p'),add=doc.createElement('button'),list=doc.createElement('div');
 title.textContent='Materials';hint.textContent='Define properties once from your reference. Use Assign referenced material for a body or use the copy controls in an FE feature. WRC allowables are separate.';
 add.type='button';add.textContent='Define material';add.onclick=define;
 card.append(title,hint,add,list);host.append(card);
 return {refresh(materials){
   list.replaceChildren();
   if(!materials.length){list.textContent='No material definitions in this model.';return;}
   for(const m of materials){
     const row=doc.createElement('p'),button=doc.createElement('button');
     button.type='button';button.textContent='Edit '+m.grade+' ('+m.id+')';button.onclick=()=>open(m.id);
     row.append(button,doc.createTextNode(' '+m.elasticModulus+' MPa; Poisson ratio '+m.poissonRatio+'; '+(m.densityKgM3==null?'density not given':m.densityKgM3+' kg/m³')+'. Source: '+m.source+'.'));list.append(row);
   }
 }};
}
