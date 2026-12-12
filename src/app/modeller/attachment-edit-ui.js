import {attachmentEditDescriptor,planAttachmentEdit} from './attachment-edit-plan.js';

export function mountAttachmentEditor(root,{getDocument,apply}){
 const doc=root.ownerDocument,dialog=doc.createElement('dialog'),form=doc.createElement('form'),title=doc.createElement('h2'),
  description=doc.createElement('p'),body=doc.createElement('div'),actions=doc.createElement('div'),status=doc.createElement('p');
 const make=(tag,text)=>Object.assign(doc.createElement(tag),{textContent:text??''});
 const save=make('button','Apply attachment changes'),close=make('button','Cancel');
 save.type='submit';close.type='button';title.id='attachment-editor-title';dialog.id='attachment-editor';
 dialog.setAttribute('aria-labelledby',title.id);status.setAttribute('role','status');
 body.className='attachment-editor-body';actions.className='attachment-editor-actions';actions.append(save,close);
 form.append(title,description,body,status,actions);dialog.append(form);
 dialog.addEventListener('close',()=>{if(!dialog.open)dialog.remove();});
 let source=null,id=null,controls=null,caseCheck=null,caseName=null,options=null,busy=false;
 const dismiss=()=>{if(!busy)dialog.close();};
 close.onclick=dismiss;dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 function open(target,settings={}){
  source=getDocument();id=target;options=settings;const d=attachmentEditDescriptor(source,target,settings);
  title.textContent='Edit attachment';description.textContent=target+' · '+d.intent+'. Apply updates the existing linked features as one edit.';
  body.replaceChildren();status.textContent='';controls=new Map();caseCheck=doc.createElement('input');caseCheck.type='checkbox';caseName=null;
  save.textContent=settings.mode?'Save load case':'Apply attachment changes';
  if(settings.mode){
   title.textContent={edit:'Edit load case',new:'New load case',duplicate:'Duplicate load case'}[settings.mode];
   description.textContent='Attachment: '+target+'. Geometry and weld are unchanged.';
   const label=make('label','Case name');caseName=doc.createElement('input');caseName.required=true;caseName.maxLength=60;
   caseName.value=settings.mode==='edit'?(d.sourceScreen.params.caseName??d.sourceScreen.id):'';
   label.append(caseName);body.append(label);
  }else if(d.geometryOnly)description.textContent+=' Edit individual load cases in the WRC 537 handoff.';
  caseCheck.checked=d.hasCase;caseCheck.disabled=d.hasCase;
  const caseLabel=make('label',d.hasCase?'WRC case is linked':'Set up first WRC case');caseLabel.prepend(caseCheck);
  for(const {section,fields} of d.groups){
   const caseSection=section==='load'||section==='screen';
   if(settings.mode&&!caseSection||d.geometryOnly&&caseSection)continue;
   const group=make('fieldset'),legend=make('legend',{geometry:'Geometry',weld:'Weld intent',load:'Signed loads',screen:'Pressure and WRC assumptions'}[section]);
   group.append(legend);
   if(section==='load'&&!settings.mode)body.append(caseLabel);
   if(section==='load')group.append(make('p','Use explicit signed values. Enter 0 for unused components or for offsets at the junction.'));
   if(section==='screen')group.append(make('p','Pressure thrust is not added automatically.'));
   const inputs=[];
   for(const [key,label,options,optional] of fields){
    const labelNode=make('label',label),input=doc.createElement(Array.isArray(options)?'select':'input');
    input.setAttribute('aria-label',label);
    if(Array.isArray(options)){input.add(new Option('Choose',''));for(const value of options)input.add(new Option(value,value));}
    else{input.type='number';input.step='any';}
    input.value=d[section][key]??'';input.required=!optional;
    labelNode.append(input);group.append(labelNode);inputs.push({key,input,options});
   }
   const optionalGroup=!settings.mode&&(section==='screen'||section==='load'&&!d.hasLoad);
   if(optionalGroup){
    const toggle=()=>{group.hidden=!caseCheck.checked;group.disabled=!caseCheck.checked;};
    caseCheck.addEventListener('change',toggle);toggle();
   }
   controls.set(section,inputs);body.append(group);
  }
  root.append(dialog);dialog.showModal();
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;status.textContent='';
  try{
   if(getDocument()!==source)throw Error('The model changed. Close and reopen the attachment editor.');
   const input=Object.fromEntries([...controls].map(([section,entries])=>[section,Object.fromEntries(entries.map(({key,input,options})=>[key,Array.isArray(options)||input.value===''?input.value:Number(input.value)]))]));
   const planned=planAttachmentEdit(source,id,{...input,options,caseName:caseName?.value,withCase:caseCheck.checked});
   busy=true;save.disabled=close.disabled=true;body.inert=true;status.textContent='Checking the edited attachment…';
   await apply(source,id,planned);
   dialog.close();
  }catch(error){status.textContent=error.message;}
  finally{busy=false;save.disabled=close.disabled=false;body.inert=false;}
 });
 return {open};
}
