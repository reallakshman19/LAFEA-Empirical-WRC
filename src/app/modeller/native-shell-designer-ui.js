import {boundaryRoles,boundaryConditions,boundaryCandidates} from './boundary-intent.js';
import {returnedMeshes,isShellReturn} from './mesh-return-format.js';
import {linkedShellMaterial,linkedShellSupport} from './native-shell-intent-transfer.js';
import {mountTranslationControls} from './translation-restraint-ui.js';
import {copiedSupport} from './support-source.js';
import {copiedMaterial} from './material-source.js';
const download=(name,value)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const number=input=>input.value.trim()===''?null:Number(input.value);
export function mountNativeShellDesigner(root,{onOverlay,getSnapshot,getDocument}){
 const host=root.querySelector('#mesh-designer'),q=id=>root.querySelector('#'+id);
 let receipt=null,worker=null,epoch=0,assignments=new Map(),quality=null,source=null;
 const status=q('mesh-designer-status'),loopSelect=q('mesh-designer-loop'),role=q('mesh-designer-role'),condition=q('mesh-designer-condition');
 const translation=mountTranslationControls(condition);let supportSource=null,materialSource=null;
 const fields=['rx','ry','rz','fx','fy','fz','mx','my','mz'].map(k=>q('mesh-designer-'+k));
 const setStatus=s=>{status.textContent=s;};
 const stop=()=>{epoch++;worker?.terminate();worker=null;};
 const loops=()=>receipt?.review.results.find(r=>r.id===receipt.bundle.bodyId)?.audit?.termination?.loops??[];
 const selected=()=>loops().find(l=>l.id===loopSelect.value);
 const updateSelected=()=>{
  stop();const loop=selected(),a=assignments.get(loop?.id);
  role.value=a?.role??'unassigned';condition.value=a?.condition??'unassigned';translation.set(a?.fixedTranslations);supportSource=a?.modellerSupport??null;
  fields.forEach((f,i)=>{const v=[...(a?.reference??[null,null,null]),...(a?.force??[null,null,null]),...(a?.moment??[null,null,null])][i];f.value=v??'';});
  if(!loop)return;
  const matches=receipt.review.results.find(r=>r.id===receipt.bundle.bodyId)?.audit?.termination?.regionCandidates??[];
  const c=boundaryCandidates(loop,matches);
  q('mesh-designer-candidate').textContent=(c.suggestion??'No unique role suggestion')+' · '+(c.regionIds.join(', ')||'No native region match')+' · '+loop.midLengthMm.toPrecision(6)+' mm';
  onOverlay({meshes:[{...returnedMeshes(receipt.bundle)[0],boundaryLoops:[loop]}]},JSON.stringify([receipt.bundle.bodyId,loop.id,'loop']));
 };
 for(const value of boundaryRoles)role.add(new Option(value,value));
 for(const value of boundaryConditions)condition.add(new Option(value,value));
 loopSelect.addEventListener('change',updateSelected);
 const materialButton=document.createElement('button');materialButton.type='button';materialButton.textContent='Use linked modeller material';q('mesh-designer-material').parentElement.after(materialButton);
 materialButton.onclick=()=>{try{if(!receipt||source!==getDocument()||!isShellReturn(receipt.bundle))throw Error('Import current shell mesh');const m=linkedShellMaterial(getSnapshot(source),receipt.bundle.bodyId,receipt.review);stop();q('mesh-designer-material').value=m.materialLabel;q('mesh-designer-e').value=m.elasticModulus;q('mesh-designer-nu').value=m.poissonRatio;materialSource=copiedMaterial(m,receipt.bundle);setStatus('Referenced material copied into explicit analysis inputs. Native wall thickness remains authoritative; verify temperature basis.');}catch(e){setStatus(e.message);}};
 const currentIntent=()=>({...(materialSource?{modellerMaterial:materialSource}:{}),materialLabel:q('mesh-designer-material').value,elasticModulus:number(q('mesh-designer-e')),poissonRatio:number(q('mesh-designer-nu')),pressureSense:q('mesh-designer-pressure-sense').value,pressure:number(q('mesh-designer-pressure')),preconditioner:q('mesh-designer-preconditioner').value,boundaries:[...assignments.values()]});
 const supportButton=document.createElement('button');supportButton.type='button';supportButton.textContent='Copy mapped modeller support';q('mesh-designer-assign').before(supportButton);supportButton.onclick=()=>{try{if(!receipt||source!==getDocument())throw Error('Import current shell mesh');const s=linkedShellSupport(getSnapshot(source),receipt.bundle.bodyId,loopSelect.value,receipt.review);condition.value=s.condition;translation.set(s.fixedTranslations);supportSource=copiedSupport(s,receipt.bundle,loopSelect.value);setStatus('Copied '+s.intentId+'; select explicit role and assign. Shell rotations remain free.');}catch(e){setStatus(e.message);}};
 q('mesh-designer-assign').onclick=()=>{
  const l=selected();if(!l)return;
  stop();const [rx,ry,rz,fx,fy,fz,mx,my,mz]=fields.map(number);
  assignments.set(l.id,{loopId:l.id,role:role.value,condition:condition.value,...translation.value(),...(supportSource?{modellerSupport:supportSource}:{}),reference:[rx,ry,rz],force:[fx,fy,fz],moment:[mx,my,mz]});
  loopSelect.selectedOptions[0].textContent=l.id+' · '+role.value+' / '+condition.value;setStatus('Boundary intent retained for this returned mesh.');
 };
 q('mesh-designer-load').onclick=()=>{
  if(!receipt)return;
  const l=selected(),id=q('mesh-designer-load-id').value,snapshot=getSnapshot(getDocument());
  const transfer=snapshot.geometryTransfers.find(x=>x.id===id&&[x.sourceIds?.host,x.sourceIds?.attachment].includes(receipt?.bundle.bodyId));
  const mapping=transfer&&snapshot.loadMappings.find(x=>x.id===id&&x.state==='mapped');
  if(!l||!mapping){setStatus('Choose a current mapped local load and boundary.');return;}
  const {global:g,reference:r}=mapping;[...r,g.Fx,g.Fy,g.Fz,g.Mx,g.My,g.Mz].forEach((v,i)=>fields[i].value=v);
  role.value='free-end';condition.value='wrench';translation.set();setStatus('Mapped junction wrench copied; confirm assignment to selected boundary.');
 };
 q('mesh-designer-quality').onclick=()=>{
  if(!receipt)return;const threshold=number(q('mesh-designer-quality-limit'));
  if(!Number.isFinite(threshold)||threshold<=0||threshold>1){setStatus('Enter a triangle mean-ratio threshold in (0,1].');return;}
  const meshes=returnedMeshes(receipt.bundle);if(!quality){setStatus('Surface quality unavailable; re-audit mesh.');return;}
  let total=0,bad=0,min=Infinity;
  const filtered=meshes.map((m,i)=>{const rows=m.boundaryTriangles.filter((_,j)=>{const v=quality[i][j];if(!Number.isFinite(v))return false;total++;min=Math.min(min,v);if(v<threshold){bad++;return true;}return false;});return {...m,boundaryTriangles:rows,qualityHighlight:true};});
  onOverlay({meshes:filtered},'');setStatus(bad+'/'+total+' triangles below '+threshold+'; minimum '+(Number.isFinite(min)?min.toPrecision(5):'unavailable')+'. Surface triangle quality only.');
 };
 function execute(action){
  if(!receipt||!isShellReturn(receipt.bundle)){setStatus('Import a native shell mesh for this preparation route.');return;}
  if(action==='solve'&&!['IC0','JACOBI'].includes(q('mesh-designer-preconditioner').value)){setStatus('Choose an existing solver preconditioner.');return;}
  stop();const token=epoch,intent=currentIntent(),capture=receipt;
  if(source!==getDocument()){setStatus('Model changed; import current shell.');return;}
  worker=new Worker(new URL('./native-shell-analysis-worker.js',import.meta.url),{type:'module'});
  const finish=()=>{worker?.terminate();worker=null;};
  worker.onmessage=({data})=>{
   if(token!==epoch)return;
   finish();
   if(source!==getDocument()||capture!==receipt||JSON.stringify(intent)!==JSON.stringify(currentIntent())){setStatus('Earlier geometry or engineering inputs changed; current draft retained.');return;}
   if(data.error){setStatus(data.error);return;}
   if(data.prepared){download('native-shell-analysis-model.json',{...data.prepared,sourceBinding:capture.bundle.sourceBinding,intent,sourceRevision:capture.bundle.sourceRevision});setStatus('Existing canonical shell model exported. '+data.prepared.evidence.warnings.join(' '));}
   if(data.solved){download('native-shell-analysis-result.json',{...data.solved,intent,sourceRevision:capture.bundle.sourceRevision});setStatus(data.solved.qualification.summary+(data.solved.maximum?' · peak '+data.solved.maximum.vonMises.toPrecision(6)+' MPa':'')+' · idealized single thin shell; no weld or pressure end thrust.');}
  };
  worker.onerror=e=>{if(token===epoch){finish();setStatus(e.message||'Shell analysis worker failed');}};
  worker.postMessage({bundle:capture.bundle,review:capture.review,intent,action});setStatus(action==='solve'?'Executing existing shell FE core…':'Preparing existing canonical shell model…');
 }
 q('mesh-designer-prepare').onclick=()=>execute('prepare');q('mesh-designer-solve').onclick=()=>execute('solve');
 q('mesh-designer-stop').onclick=()=>{stop();setStatus('Analysis cancelled.');};
 q('mesh-designer-draft').onclick=()=>{if(receipt)download('native-shell-engineering-intent.json',{schema:'native-shell-engineering-intent/1',sourceBinding:receipt.bundle.sourceBinding,sourceRevision:receipt.bundle.sourceRevision,bundle:receipt.bundle,review:receipt.review,intent:currentIntent(),solverReady:false});};
 return {suspend(){stop();host.hidden=true;},cancel(){stop();receipt=null;source=null;quality=null;supportSource=null;materialSource=null;assignments.clear();host.hidden=true;loopSelect.replaceChildren();},accept(value,qualityRows){
  stop();if(receipt?.bundle!==value.bundle){assignments.clear();supportSource=null;materialSource=null;translation.set();}receipt=value;source=getDocument();quality=qualityRows;host.hidden=false;
  loopSelect.replaceChildren(new Option('Select boundary',''));
  for(const l of loops()){const a=assignments.get(l.id);loopSelect.add(new Option(l.id+(a?' · '+a.role+' / '+a.condition:''),l.id));}
  const load=q('mesh-designer-load-id');load.replaceChildren(new Option('Select mapped load',''));
  for(const l of getSnapshot(source).geometryTransfers.filter(x=>x.state==='mapped'&&[x.sourceIds?.host,x.sourceIds?.attachment].includes(value.bundle.bodyId)))load.add(new Option(l.id,l.id));
  q('mesh-designer-shell-controls').hidden=!isShellReturn(value.bundle);
  setStatus('Select boundary or inspect surface quality. Material, conditions and pressure require explicit intent.');
 },getIntent:()=>receipt?currentIntent():null};
}
