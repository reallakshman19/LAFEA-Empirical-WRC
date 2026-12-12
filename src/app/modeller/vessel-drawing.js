import {rectanglePoints,alignedFootprint} from './rectangular-attachment.js';
import {mountModellerUnrolled} from './vessel-unrolled-ui.js';
import {assemblyLinks,assemblyMembers,linkedFeatureChanges,removeAssemblyChanges,assignAssemblyLinks,hostCutPlan} from './assembly-links.js';
import {mountSketch,bindUndoKeys} from '../sketch/interact.js';
import {vesselSketchScenes,WRC_SKETCH_FIELDS} from '../wrc/vessel-sketch.js';
import {renderScene} from '../sketch/render-svg.js';
import {unitSystem,toDisplay,fromDisplay} from '../wrc/wrc-units.js';

export function caseFor(l,units){
  const rect=alignedFootprint(l.rectangle,l.placement.params)??l.rectangle;
  return {units,shellType:'CYLINDER',shellOutsideDiameter:l.hostSection.params.outerRadius*2,
    shellThickness:l.hostSection.params.thickness,cylinderLength:l.hostPath.params.length,
    corrosionAllowance:l.screens[0]?.params.corrosionAllowance??'',attachmentName:l.trim.id,
    attachmentType:rect?'RECTANGULAR':l.bore?'ROUND':'TRUNNION',trunnionConstruction:l.section?'HOLLOW':'SOLID',
    attachmentOutsideDiameter:rect?'':2*(l.section?.params.outerRadius??l.source.params.radius),attachmentLength:rect?.length??'',attachmentWidth:rect?.width??'',attachmentThickness:l.section?.params.thickness??'',attachmentHeight:l.rectangle?.height??l.sourcePath?.params.length??l.source.params.length??'',attachmentInclination:l.placement.params.inclination,attachmentRoll:l.placement.params.roll,
    attachmentStation:l.placement.params.station*l.hostPath.params.length,attachmentAngle:l.placement.params.azimuth,
    padOutsideDiameter:l.padSection?2*l.padSection.params.outerRadius:'',padThickness:l.pad?.params.bandThickness??''};
}
const bindings={
  shellOutsideDiameter:['hostSection','outerRadius',2],shellThickness:['hostSection','thickness',1],
  corrosionAllowance:['screens','corrosionAllowance',1],cylinderLength:['hostPath','length',1],
  attachmentOutsideDiameter:['section','outerRadius',2],attachmentStation:['placement','station',1],
  attachmentAngle:['placement','azimuth',1],padOutsideDiameter:['padSection','outerRadius',2],attachmentLength:['source','points',1],attachmentWidth:['source','points',1],attachmentHeight:['source','depth',1],attachmentInclination:['placement','inclination',1],attachmentRoll:['placement','roll',1]
};
const dimensionNames={shellOutsideDiameter:'Shell outside diameter',shellThickness:'Shell wall thickness',cylinderLength:'Cylinder length',corrosionAllowance:'Corrosion allowance',attachmentOutsideDiameter:'Attachment outside diameter',attachmentStation:'Distance from pipe start',attachmentAngle:'Angle around pipe',attachmentHeight:'Attachment projection',attachmentInclination:'Attachment inclination',attachmentRoll:'Attachment roll',attachmentLength:'Footprint length',attachmentWidth:'Footprint width',padOutsideDiameter:'Pad outside diameter'};
export function drawingChanges(doc,l,field,value){
  const b=bindings[field];if(!b)throw Error('Unknown drawing dimension');
  let [role,key,scale]=b,f=l[role];
  if(role==='section'&&!f){f=l.source;key='radius';}
  if(role==='screens')f=f[0];
  if(!f)throw Error('Dimension is not assigned in this model.');
  if(field==='attachmentHeight'&&!l.rectangle){f=l.sourcePath??l.source;key='length';}
  if(['attachmentLength','attachmentWidth'].includes(field)){
    if(!l.rectangle)throw Error('No rectangular source.');
    const aligned=alignedFootprint(l.rectangle,l.placement.params),swapped=aligned&&Math.abs(((l.placement.params.roll%180)+180)%180-90)<1e-9;
    const editLength=(field==='attachmentLength')!==Boolean(swapped),length=editLength?value:l.rectangle.length,width=editLength?l.rectangle.width:value;
    return linkedFeatureChanges(doc,{...l.source,params:{...l.source.params,points:JSON.stringify(rectanglePoints(length,width))}});
  }
  if(!Number.isFinite(value)||(!['attachmentAngle','attachmentInclination','attachmentRoll'].includes(field)&&value<0))throw Error('Enter a finite non-negative dimension.');
  if(field==='attachmentStation'){value/=l.hostPath.params.length;if(value>1)throw Error('Station is past the end of the pipe.');}
  if(field==='attachmentAngle')value=((value%360)+360)%360;
  if(field==='attachmentInclination'&&Math.abs(value)>=90)throw Error('Inclination must be strictly between −90 and 90 degrees.');
  return linkedFeatureChanges(doc,{...f,params:{...f.params,[key]:value/scale}});
}
export function mountVesselDrawing(root,{getDoc,getSelection,select,apply,undo,redo,remove,copy,getScreens}){
  const host=root.querySelector('#drawing-host'),units=root.querySelector('#drawing-units'),chips=root.querySelector('#drawing-chips'),slot=root.querySelector('#drawing-slot'),message=root.querySelector('#drawing-message'),inputs=root.querySelector('#drawing-dimensions');
  const inputsPanel=root.querySelector('#drawing-inputs'),inputsToggle=root.querySelector('#drawing-inputs-toggle');
  function showInputs(open){inputsPanel.hidden=!open;inputsToggle.setAttribute('aria-expanded',String(open));}
  inputsToggle.onclick=()=>showInputs(inputsPanel.hidden);
  inputsPanel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();showInputs(false);inputsToggle.focus();}});
  let active=null,hostId=null,current=null,currentLinks=[],drawing=null;
  const angular=field=>['attachmentAngle','attachmentInclination','attachmentRoll'].includes(field);
  const unrolled=mountModellerUnrolled(root,{getDoc,getScreens,select,apply,notice:text=>{message.textContent=text;}});
  const adapter={fields:Object.fromEntries(Object.keys(bindings).filter(k=>WRC_SKETCH_FIELDS[k]).map(k=>[k,{...WRC_SKETCH_FIELDS[k],optional:false,...(k==='attachmentAngle'?{min:undefined}:{})}])),value:(_,field)=>inputs.querySelector('[data-dimension="'+field+'"]')?.value??'',commit:(field,text)=>commit(field,text)};
  function commit(field,text){
    if(!current)return false;
    try{if(text==='')throw Error('Enter a dimension.');const v=angular(field)?Number(text):fromDisplay('length',Number(text),unitSystem({units:units.value}));
      const changes=drawingChanges(getDoc(),current,field,v);if(!changes.length)return false;apply(changes);return true;
    }catch(e){message.textContent=e.message;return false;}
  }
  const sketch=mountSketch(slot,adapter,()=>current,{frame:root,selectAttribute:'data-attachment',select:k=>{const l=currentLinks[Number(k)];if(l)select(l.world?.id??l.trim.id);},unitOf:field=>angular(field)?'°':unitSystem({units:units.value}).length});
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
    chips.replaceChildren();inputs.replaceChildren();current=l??null;currentLinks=links;inputsToggle.hidden=!l;if(!l)showInputs(false);root.querySelector('#drawing-attachment-actions').hidden=!l;root.querySelector('#drawing-remove').disabled=!l;
    boreSelect.replaceChildren(new Option('No bore',''),...(l?.boreCandidates??[]).map(f=>new Option(f.id,f.id)));boreSelect.value=l?.bore?.id??'';
    padSelect.replaceChildren(new Option('No pad',''),...(l?.padCandidates??[]).map(f=>new Option(f.id,f.id)));padSelect.value=l?.pad?.id??'';
    if(!l){drawing=null;sketch.draw('');unrolled.refresh({doc,links:[],cases:[],active:0});message.textContent='Drawing requires a straight pipe and supported attachment.';return;}
    active=l.trim.id;
    const cases=links.map(link=>caseFor(link,units.value)),i=links.indexOf(l),otherIndexes=links.map((_,k)=>k).filter(k=>k!==i);
    unrolled.refresh({doc,links,cases,active:i});
    const scenes=vesselSketchScenes(cases[i],{others:otherIndexes.map(k=>cases[k]),otherIndexes});
    drawing=scenes?{scenes,source:doc,label:l.host.id+' / '+l.trim.id+' · Nominal dimensions ('+unitSystem(cases[i]).length+').'}:null;
    for(const link of links){const button=document.createElement('button');button.type='button';button.textContent=link.trim.id;button.setAttribute('aria-pressed',String(link===l));button.onclick=()=>select(link.world?.id??link.trim.id);chips.append(button);}
    sketch.draw(scenes?renderScene(scenes.side,{interactive:true})+renderScene(scenes.end,{interactive:true}):'');
    const u=unitSystem(cases[i]);
    for(const field of Object.keys(bindings)){
      const raw=cases[i][field];if(raw==='')continue;
      const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span'),suffix=angular(field)?'°':u.length;
      name.textContent=(dimensionNames[field]??field)+' ('+suffix+')';label.append(name);input.type='number';input.inputMode='decimal';input.step='any';input.dataset.dimension=field;
      input.value=String(angular(field)?raw:toDisplay('length',raw,u));label.append(input);inputs.append(label);
      input.addEventListener('change',()=>commit(field,input.value));
    }
    message.textContent=l.unresolved?l.warnings.join(' ')+' Use attachment ownership to resolve.':l.placement.params.inclination!==0||l.rectangle&&!alignedFootprint(l.rectangle,l.placement.params)?'Nominal local footprint only; actual inclined/rotated intersection is in 3D. Spacing and map excluded.':'Parametric nominal footprint; consult the exact 3D geometry for physical intersection.';
  }
  host.onchange=()=>{hostId=host.value;active=null;const l=assemblyLinks(getDoc().features).find(l=>l.host.id===hostId);if(l)select(l.world?.id??l.trim.id);else refresh();};
  units.onchange=refresh;
  return {refresh,refreshResults:unrolled.refreshResults,printSvg(){
    if(drawing?.source!==getDoc())return null;
    return {label:drawing.label,side:renderScene(drawing.scenes.side,{theme:'print'}),end:renderScene(drawing.scenes.end,{theme:'print'})};
  },focusInputs(){if(current){showInputs(true);inputs.querySelector('input')?.focus();}}};
}
