import { FE_STRESS_RAMP } from '../wrc/fe-contour.js';
import { buildStressOverlay } from './wrc-result-overlay.js';

export function mountStressViewer(root,{getEntries,getCases,getStaleCases,sendCase,onCaseChange=()=>{},getHost,isVisible,show,fit}){
 const doc=root.ownerDocument, make=(tag,text)=>Object.assign(doc.createElement(tag),{textContent:text??''});
 const group=make('div'),caseBox=make('select'),site=make('select'),surface=make('select'),mode=make('select');
 const governing=make('p');
 const status=make('p'),legend=make('div'),details=make('div'),fitButton=make('button','Zoom to stress plot');
 group.className='model-stress-controls';status.setAttribute('role','status');legend.className='model-stress-scale';
 fitButton.type='button';fitButton.onclick=fit;
 const label=(name,child)=>{const l=make('label',name+' ');child.setAttribute('aria-label',name);l.append(child);return l;};
 const fill=(select,values,wanted)=>{
   select.replaceChildren(...values.map(([value,text])=>new Option(text,value)));
   if(values.some(([value])=>value===wanted))select.value=wanted;
 };
 fill(surface,[['u','Outside (u)'],['l','Inside (l)']], 'u');
 group.append(governing,label('Result case',caseBox),label('Location',site),label('Shell surface',surface),label('Plot',mode),fitButton,status,legend,details);
 const empty=make('div'),emptyTitle=make('strong','No calculated results yet'),emptyStatus=make('p'),available=make('select'),start=make('button','Open WRC 537 calculator');
 const picker=label('Case to calculate',available);
 empty.className='model-stress-controls';emptyStatus.setAttribute('role','status');start.type='button';
 start.onclick=()=>{
   const error=sendCase(available.value);
   emptyStatus.textContent=error||'Calculator opened in another tab. Click Send result to model there to populate this view.';
 };
 empty.append(emptyTitle,picker,start,emptyStatus);
 const stale=make('section'),staleTitle=make('strong','WRC results out of date'),staleCases=make('div');
 stale.className='model-stress-controls';stale.setAttribute('aria-label','Out-of-date WRC results');stale.hidden=true;
 stale.append(staleTitle,staleCases);root.append(stale,empty,group);
 function refreshStale(cases){
   stale.hidden=!cases.length;
   staleCases.replaceChildren(...cases.map(({id,name,revision,currentRevision,reason,note})=>{
     const item=make('div'),message=make('p',name+': calculated for revision '+revision+'; model is now revision '+currentRevision+'. '+(note?note+' ':'')+'Old values are not plotted or exported.');
     const action=make('button','Recalculate in WRC'),feedback=make('p',reason);
     action.type='button';action.disabled=Boolean(reason);
     action.setAttribute('aria-label','Recalculate in WRC: '+id);feedback.setAttribute('role','status');
     action.onclick=()=>{feedback.textContent=sendCase(id)||'Calculator opened in another tab. Click Send result to model there to refresh this view.';};
     item.append(message,action,feedback);return item;
   }));
 }
 function draw(){
   if(!isVisible()){show(null);return;}
   const entry=getEntries().find(e=>e.plan.id===caseBox.value);
   const same=getEntries().filter(e=>e.plan.attachment===entry?.plan.attachment);
   const highest=same.reduce((best,e)=>!best||e.result.governing.stressIntensity>best.result.governing.stressIntensity?e:best,null);
   const incomplete=getCases().filter(p=>p.attachment===entry?.plan.attachment).length>same.length;
   governing.textContent=highest&&same.length>1?'Highest of '+same.length+' current cases: '+(highest.plan.caseName||highest.plan.id)+' · '+highest.result.governing.stressIntensity.toFixed(3)+' MPa'+(incomplete?' (other cases not current).':'.'):'';
   const loc=entry?.result.locations.find(l=>l.id===site.value);
   const solved=loc?.id===entry?.fe?.locationId?entry?.fe:null;
   const wanted=mode.value;
   fill(mode,[['wrc','WRC points'],...(solved?[['fe','Shell FE contour + points']]:[])],wanted|| (solved?'fe':'wrc'));
   const overlay=entry&&loc?buildStressOverlay(entry.plan,getHost(entry.plan.hostId),loc,surface.value,mode.value==='fe'?solved:null):null;
   if(overlay&&loc.id===entry.result.governing.locationId)overlay.governingPoint=entry.result.governing.location;
   show(overlay);fitButton.disabled=!overlay?.markers.length;legend.replaceChildren();details.replaceChildren();
   if(!overlay){
     status.textContent=entry?'3D stress plotting is not registered for this geometry. The returned table is still available.':'Send a result back from WRC 537 to view its stress plot.';
     return;
   }
   status.textContent=overlay.scale
     ? 'Shell FE cross-check: applied loads only, without pressure or Kn/Kb. Local shell patch, not weld or contact stress.'+(surface.value==='l'?' Inside field shown through the wall.':'')
     : 'WRC 537 points only. No interpolated contour.'+(surface.value==='l'?' Inside locations shown through the wall.':'');
   if(overlay.scale){
     FE_STRESS_RAMP.forEach((color,i)=>{const swatch=make('span',overlay.scale.edges[i].toPrecision(3));swatch.style.background=color;legend.append(swatch);});
     legend.append(make('span',overlay.scale.top.toPrecision(3)+' MPa'));
     details.append(make('p','Peak shell element: '+overlay.peak.toFixed(2)+' MPa. Point values are extrapolated at the interface.'));
   }
   for(const p of overlay.markers){
     const text=make('p',p.id+' · WRC '+p.wrc.toFixed(2)+' MPa'+(Number.isFinite(p.fe)?' · Shell FE '+p.fe.toFixed(2)+' MPa':'')+
       (Number.isFinite(p.fe)&&p.reference>0?' · FE/WRC '+(p.fe/p.reference).toFixed(2)+' (WRC on same load basis: '+p.reference.toFixed(2)+' MPa)':''));
     details.append(text);
   }
 }
 function locations(wanted){
   const entry=getEntries().find(e=>e.plan.id===caseBox.value);
   fill(site,entry?.result.locations.map(l=>[l.id,l.label])??[],wanted??entry?.result.governing.locationId);
   draw();
 }
 function refresh(id,preferFe=false,governingOnly=false){
   if(!isVisible()){show(null);return;}
   const entries=getEntries(),staleEntries=getStaleCases();
   refreshStale(staleEntries);
   const staleIds=new Set(staleEntries.map(e=>e.id));
   const currentIds=new Set(entries.map(e=>e.plan.id));
   const availableCases=getCases().filter(({id})=>!staleIds.has(id)&&!currentIds.has(id));
   group.hidden=entries.length===0;empty.hidden=(entries.length>0||staleEntries.length>0)&&!availableCases.length;
   emptyTitle.textContent=entries.length||staleEntries.length?'Other cases to calculate':'No calculated results yet';
   {
     fill(available,availableCases.map(({id,name})=>[id,name]),available.value);
     picker.hidden=availableCases.length<2;
     start.hidden=availableCases.length===0;
     emptyStatus.textContent=availableCases.length
       ? 'Open the calculator for this model, then click Send result to model in the calculator.'
       : 'No WRC case is ready. In Model, check the attachment and its load inputs.';
   }
   if(!entries.length){show(null);return;}
   const current=caseBox.value,selected=id??current;
   fill(caseBox,entries.map(e=>[e.plan.id,e.plan.caseName||e.plan.id]),selected);
   const entry=entries.find(e=>e.plan.id===caseBox.value);
   if(preferFe&&entry?.fe){mode.replaceChildren();locations(entry.fe.locationId);return;}
   if(governingOnly&&entry){
     const edge=entry.result.governing.location;
     surface.value=edge?.endsWith('l')?'l':'u';mode.value='wrc';locations(entry.result.governing.locationId);return;
   }
   locations(caseBox.value===current?site.value||undefined:undefined);
 }
 caseBox.onchange=()=>{mode.replaceChildren();locations();onCaseChange(caseBox.value);};site.onchange=()=>{mode.replaceChildren();draw();};surface.onchange=mode.onchange=draw;
 return {refresh,selectedCase:()=>caseBox.value};
}
