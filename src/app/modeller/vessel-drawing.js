import {assemblyLinks,assemblyMembers,linkedFeatureChanges,removeAssemblyChanges,assignAssemblyLinks,hostCutPlan} from './assembly-links.js';
import {mountSketch,bindUndoKeys} from '../sketch/interact.js';
import {vesselSketchScenes,WRC_SKETCH_FIELDS} from '../wrc/vessel-sketch.js';
import {renderScene} from '../sketch/render-svg.js';
import {unitSystem,toDisplay,fromDisplay} from '../wrc/wrc-units.js';

function caseFor(l,units){
  return {units,shellType:'CYLINDER',shellOutsideDiameter:l.hostSection.params.outerRadius*2,
    shellThickness:l.hostSection.params.thickness,cylinderLength:l.hostPath.params.length,
    corrosionAllowance:l.screens[0]?.params.corrosionAllowance??'',attachmentName:l.trim.id,
    attachmentType:l.bore?'ROUND':'TRUNNION',trunnionConstruction:l.section?'HOLLOW':'SOLID',
    attachmentOutsideDiameter:2*(l.section?.params.outerRadius??l.source.params.radius),
    attachmentStation:l.placement.params.station*l.hostPath.params.length,attachmentAngle:l.placement.params.azimuth,
    padOutsideDiameter:l.padSection?2*l.padSection.params.outerRadius:'',padThickness:l.pad?.params.bandThickness??''};
}
const bindings={
  shellOutsideDiameter:['hostSection','outerRadius',2],shellThickness:['hostSection','thickness',1],
  corrosionAllowance:['screens','corrosionAllowance',1],cylinderLength:['hostPath','length',1],
  attachmentOutsideDiameter:['section','outerRadius',2],attachmentStation:['placement','station',1],
  attachmentAngle:['placement','azimuth',1],padOutsideDiameter:['padSection','outerRadius',2]
};
export function drawingChanges(doc,l,field,value){
  const b=bindings[field];if(!b)throw Error('Unknown drawing dimension');
  let [role,key,scale]=b,f=l[role];
  if(role==='section'&&!f){f=l.source;key='radius';}
  if(role==='screens')f=f[0];
  if(!f)throw Error('Dimension is not assigned in this model.');
  if(!Number.isFinite(value)||(field!=='attachmentAngle'&&value<0))throw Error('Enter a finite non-negative dimension.');
  if(field==='attachmentStation'){value/=l.hostPath.params.length;if(value>1)throw Error('Station is past the end of the pipe.');}
  if(field==='attachmentAngle')value=((value%360)+360)%360;
  return linkedFeatureChanges(doc,{...f,params:{...f.params,[key]:value/scale}});
}
export function mountVesselDrawing(root,{getDoc,getSelection,select,apply,undo,redo,remove,copy}){
  const host=root.querySelector('#drawing-host'),units=root.querySelector('#drawing-units'),chips=root.querySelector('#drawing-chips'),slot=root.querySelector('#drawing-slot'),message=root.querySelector('#drawing-message'),inputs=root.querySelector('#drawing-dimensions');
  let active=null,hostId=null,current=null,currentLinks=[];
  const adapter={fields:Object.fromEntries(Object.keys(bindings).filter(k=>WRC_SKETCH_FIELDS[k]).map(k=>[k,{...WRC_SKETCH_FIELDS[k],optional:false,...(k==='attachmentAngle'?{min:undefined}:{})}])),value:(_,field)=>inputs.querySelector('[data-dimension="'+field+'"]')?.value??'',commit:(field,text)=>commit(field,text)};
  function commit(field,text){
    if(!current)return false;
    try{if(text==='')throw Error('Enter a dimension.');const v=field==='attachmentAngle'?Number(text):fromDisplay('length',Number(text),unitSystem({units:units.value}));
      const changes=drawingChanges(getDoc(),current,field,v);if(!changes.length)return false;apply(changes);return true;
    }catch(e){message.textContent=e.message;return false;}
  }
  const sketch=mountSketch(slot,adapter,()=>current,{frame:root,selectAttribute:'data-attachment',select:k=>{const l=currentLinks[Number(k)];if(l)select(l.trim.id);},unitOf:field=>field==='attachmentAngle'?'°':unitSystem({units:units.value}).length});
  bindUndoKeys(root.ownerDocument,root,{undo,redo});
  root.querySelector('#drawing-remove').onclick=()=>{if(!current)return;try{const changes=removeAssemblyChanges(getDoc(),current.trim.id);const removed=changes.filter(c=>c.type==='remove');if(globalThis.confirm('Delete '+current.trim.id+' and '+(removed.length-1)+' dependent or unshared features?'))remove(changes);}catch(e){message.textContent=e.message;}};
  const boreSelect=root.querySelector('#drawing-bore-owner'),padSelect=root.querySelector('#drawing-pad-owner');
  root.querySelector('#drawing-consolidate').onclick=()=>{if(!current)return;try{const changes=hostCutPlan(getDoc().features,current.host.id).updates.map(feature=>({type:'put',feature}));if(changes.length)apply(changes);else message.textContent='Host already has one cumulative cut chain.';}catch(e){message.textContent=e.message;}};
  root.querySelector('#drawing-link-apply').onclick=()=>{if(!current)return;try{apply(assignAssemblyLinks(getDoc(),current.trim.id,{bore:boreSelect.value,pad:padSelect.value}));}catch(e){message.textContent=e.message;}};
  root.querySelector('#drawing-copy').onclick=()=>{if(!current)return;try{const prefix=root.querySelector('#drawing-copy-name').value,station=root.querySelector('#drawing-copy-station').value,azimuth=root.querySelector('#drawing-copy-angle').value;if(!prefix.trim()||station===''||azimuth==='')throw Error('Enter new name, normalized station and azimuth.');copy(current.trim.id,{prefix,station:Number(station),azimuth:Number(azimuth)});}catch(e){message.textContent=e.message;}};
  function refresh(){
    const doc=getDoc(),all=assemblyLinks(doc.features).filter(l=>l.hostPath?.op==='line-path'&&l.hostSection?.op==='annulus');
    const selected=all.find(l=>assemblyMembers(l).includes(getSelection()));
    if(selected){active=selected.trim.id;hostId=selected.host.id;}
    const hosts=[...new Set(all.map(l=>l.host.id))];if(!hosts.includes(hostId))hostId=hosts[0]??null;
    host.replaceChildren(...hosts.map(id=>new Option(id,id)));host.value=hostId??'';
    const links=all.filter(l=>l.host.id===hostId);const l=links.find(l=>l.trim.id===active)??links[0];
    chips.replaceChildren();inputs.replaceChildren();current=l??null;currentLinks=links;root.querySelector('#drawing-remove').disabled=!l;
    boreSelect.replaceChildren(new Option('No bore',''),...(l?.boreCandidates??[]).map(f=>new Option(f.id,f.id)));boreSelect.value=l?.bore?.id??'';
    padSelect.replaceChildren(new Option('No pad',''),...(l?.padCandidates??[]).map(f=>new Option(f.id,f.id)));padSelect.value=l?.pad?.id??'';
    if(!l){sketch.draw('');message.textContent='Drawing requires a straight pipe and a round attachment.';return;}
    active=l.trim.id;
    const cases=links.map(link=>caseFor(link,units.value)),i=links.indexOf(l),otherIndexes=links.map((_,k)=>k).filter(k=>k!==i);
    const scenes=vesselSketchScenes(cases[i],{others:otherIndexes.map(k=>cases[k]),otherIndexes});
    for(const link of links){const button=document.createElement('button');button.type='button';button.textContent=link.trim.id;button.setAttribute('aria-pressed',String(link===l));button.onclick=()=>select(link.trim.id);chips.append(button);}
    sketch.draw(scenes?renderScene(scenes.side,{interactive:true})+renderScene(scenes.end,{interactive:true}):'');
    const u=unitSystem(cases[i]);
    for(const field of Object.keys(bindings)){
      const raw=cases[i][field];if(raw==='')continue;
      const label=document.createElement('label'),input=document.createElement('input');label.textContent=field.replace(/([A-Z])/g,' $1');input.type='number';input.step='any';input.dataset.dimension=field;
      input.value=String(field==='attachmentAngle'?raw:toDisplay('length',raw,u));label.append(input);inputs.append(label);
      input.addEventListener('change',()=>commit(field,input.value));
    }
    message.textContent=l.unresolved?l.warnings.join(' ')+' Use attachment ownership to resolve.':l.placement.params.inclination!==0?'Radial schematic only; actual attachment is inclined.':'Parametric schematic; consult the 3D geometry status for current build.';
  }
  host.onchange=()=>{hostId=host.value;active=null;const l=assemblyLinks(getDoc().features).find(l=>l.host.id===hostId);if(l)select(l.trim.id);else refresh();};
  units.onchange=refresh;
  return {refresh};
}
