import {assemblyLinks,linkedFeatureChanges,assemblyMembers} from './assembly-links.js';
import {transact,createEvaluator} from './document.js';
import {operations} from './analytic-operations.js';
import {fields} from './operation-fields.js';
import {wrcScreenPlan} from './wrc-screen.js';

const geometryFields=[['diameter','Attachment outside diameter (mm)'],['wall','Attachment wall thickness (mm)'],
 ['length','Attachment source length (mm)'],['padDiameter','Reinforcing pad outside diameter (mm)'],['padWall','Reinforcing pad thickness (mm)']];
const caseFields=fields['wrc-screen'].filter(([k])=>!['P','V1','V2','M1','M2','MT','forceUnit','momentUnit'].includes(k));
const weldFields=fields['weld-interface'].filter(([k])=>k!=='intent');
const schema=(section,keys)=>({section,fields:keys});

export function attachmentEditDescriptor(doc,id,{caseId,mode}={}){
 const link=assemblyLinks(doc.features).find(l=>l.trim.id===id);
 if(!link||link.hostPath?.op!=='line-path'||link.rectangle||link.placement.params.inclination!==0)
  throw Error('This editor supports radial round attachments on straight pipe. Use the existing feature tools for other geometry.');
 if(link.unresolved)throw Error('Resolve the attachment bore or pad links first: '+link.warnings.join(' '));
 const {welds,loads,screens,bore,section,source,sourcePath,pad,padSection}=link;
 if(welds.length!==1||doc.features.some(f=>f.op==='wrc-screen'&&f.inputs[0]===welds[0]?.id))
  throw Error('This editor needs one identified weld and local load cases. Existing expert edits are unchanged.');
 const sourceScreen=caseId?screens.find(f=>f.id===caseId):screens.length===1?screens[0]:null;
 if(caseId&&!sourceScreen)throw Error('The selected case is not on this attachment.');
 const sourceLoad=sourceScreen?loads.find(f=>f.id===sourceScreen.inputs[0]):!screens.length&&loads.length===1?loads[0]:null;
 const useBlank=mode==='new';
 const geometryOnly=!mode&&!sourceScreen&&Boolean(screens.length||loads.length>1);
 if(pad&&!padSection||section&&sourcePath?.op!=='line-path')throw Error('This assembly has an unsupported source profile or path.');
 const geometry={diameter:2*(section?.params.outerRadius??source.params.radius),...(section?{wall:section.params.thickness}:{}),
  length:sourcePath?.params.length??source.params.length,...(pad?{padDiameter:2*padSection.params.outerRadius,padWall:pad.params.bandThickness}:{})};
 const groups=[schema('geometry',geometryFields.filter(([k])=>Object.hasOwn(geometry,k))),schema('weld',weldFields),
   schema('load',fields['local-load']),schema('screen',caseFields)];
 return {link,geometry,weld:welds[0].params,load:useBlank?{}:sourceLoad?.params??{},screen:useBlank?{}:sourceScreen?.params??{},
  hasCase:!useBlank&&!!sourceScreen,hasLoad:!useBlank&&!!sourceLoad,sourceScreen,sourceLoad,geometryOnly,mode,
  intent:bore?'Penetrating attachment':'External attachment',groups};
}

function values(controls,input,previous={}){
 return Object.fromEntries(controls.flatMap(([k,label,choices,optional])=>{
  const v=input?.[k];
  if(optional&&(v==null||v===''))return Object.hasOwn(previous,k)?[[k,previous[k]==null?previous[k]:'']]:[];
  if(Array.isArray(choices)?!choices.includes(v):!Number.isFinite(v))throw Error('Enter '+label+'.');
  return [[k,v]];
 }));
}

export function planAttachmentEdit(doc,id,input){
 const d=attachmentEditDescriptor(doc,id,input.options),{link:l,mode}=d;
 const g=mode?d.geometry:values(d.groups[0].fields,input.geometry),w=mode?d.weld:values(weldFields,input.weld);
 if(Object.values(g).some(v=>v<=0))throw Error('Geometry dimensions must be positive.');
 if(g.wall!=null&&g.wall>=g.diameter/2)throw Error('Attachment wall must be smaller than its outside radius.');
 if(g.padDiameter!=null&&g.padDiameter<=g.diameter)throw Error('The reinforcing pad must be wider than the attachment.');
 const geometryChanged=Object.keys(g).some(k=>g[k]!==d.geometry[k]);
 const mutable=[l.section?.id??l.source.id,l.sourcePath?.id,l.boreTool?.id,l.padSection?.id,l.padPath?.id].filter(Boolean);
 if(geometryChanged&&assemblyLinks(doc.features).some(x=>x.trim.id!==id&&assemblyMembers(x).some(k=>mutable.includes(k))))
  throw Error('These dimensions are shared with a different attachment; edit the shared source explicitly.');
 let draft=doc;
 const patch=(f,p)=>{
  const old=draft.features.find(x=>x.id===f.id);
  if(Object.entries(p).every(([k,v])=>old.params[k]===v))return;
  const feature={...old,params:{...old.params,...p}};
  draft=transact(draft,['local-load','wrc-screen'].includes(old.op)?[{type:'put',feature}]:linkedFeatureChanges(draft,feature));
 };
 const padRadius=()=>patch(l.padSection,{outerRadius:g.padDiameter/2});
 // Keep the intermediate ring valid while the existing linked-edit rules propagate each change.
 if(l.pad&&g.padDiameter>d.geometry.padDiameter)padRadius();
 if(l.section)patch(l.section,{outerRadius:g.diameter/2,thickness:g.wall});
 else patch(l.source,{radius:g.diameter/2,length:g.length});
 if(l.sourcePath)patch(l.sourcePath,{length:g.length});
 if(l.pad){if(g.padDiameter<=d.geometry.padDiameter)padRadius();patch(l.pad,{bandThickness:g.padWall});}
 if(!mode)patch(l.welds[0],w);
 const raw=[];
 const add=(kind,suffix,params,owner)=>{
  const used=new Set([...draft.features,...raw.map(c=>c.feature)].map(f=>f.id));
  const base=mode?id.slice(0,72)+'-'+suffix+'-'+globalThis.crypto.randomUUID():id+'-'+suffix;let key=base,n=2;
  while(used.has(key))key=base+'-'+n++;
  raw.push({type:'put',feature:{id:key,op:kind,params,inputs:[owner]}});
  return key;
 };
 const creates=mode==='new'||mode==='duplicate';
 const screen=creates?null:d.sourceScreen,load=creates?null:d.sourceLoad;
 let screenId=screen?.id;
 if(!d.geometryOnly&&(d.hasLoad||input.withCase||mode)){
  const p=values(fields['local-load'],input.load);
  let loadId=load?.id??add('local-load','load',p,l.welds[0].id);
  if(load&&Object.entries(p).some(([key,value])=>value!==load.params[key])){
   if(screen&&doc.features.some(f=>f.id!==screen.id&&f.inputs.includes(load.id))){
    loadId=add('local-load','load',{...load.params,...p},l.welds[0].id);
    raw.push({type:'put',feature:{...screen,inputs:[loadId]}});
   }else patch(load,p);
  }
  if(d.hasCase||input.withCase||mode){
   const params={...(creates?d.screen:{}),...values(caseFields,input.screen,d.screen)};
   if(mode){
    const name=String(input.caseName??'').trim();
    if(!name||name.length>60)throw Error('Enter a case name, up to 60 characters.');
    if(l.screens.some(f=>f!==screen&&String(f.params.caseName??f.id).trim().toLowerCase()===name.toLowerCase()))
     throw Error('A case with this name already exists on this attachment.');
    params.caseName=name;
   }
   if(screen){
    const relink=raw.find(c=>c.feature.id===screen.id);
    if(relink)relink.feature.params={...screen.params,...params};
    else patch(screen,params);
   }else screenId=add('wrc-screen','wrc',params,loadId);
  }
 }
 if(raw.length)draft=transact(draft,raw);
 const before=new Map(doc.features.map(f=>[f.id,JSON.stringify(f)]));
 const changes=draft.features.filter(f=>before.get(f.id)!==JSON.stringify(f)).map(feature=>({type:'put',feature}));
 if(!changes.length)return {changes,doc,screenId,geometryChanged:false,affected:new Set(),evaluation:null};
 // The temporary draft may require several links to be composed, but history sees one transaction.
 const candidate=transact(doc,changes);
 const engine=createEvaluator(operations),original=engine.evaluate(doc),evaluation=engine.evaluate(candidate);
 const affected=new Set(changes.map(c=>c.feature.id));
 for(let n=-1;n!==affected.size;){n=affected.size;for(const f of candidate.features)if(f.inputs.some(k=>affected.has(k)))affected.add(f.id);}
 for(const [key,reason] of evaluation.diagnostics)if(affected.has(key)||original.diagnostics.get(key)!==reason)throw Error(key+': '+reason);
 if(screenId){
  const p=wrcScreenPlan(candidate,evaluation.values).find(x=>x.id===screenId);
  if(p?.state!=='ready')throw Error(p?.reason??'No valid WRC case could be linked to the attachment.');
 }
 return {changes,doc:candidate,evaluation,screenId,geometryChanged,affected};
}
