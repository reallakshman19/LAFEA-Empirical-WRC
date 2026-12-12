import {createCaseDraft} from './native-shell-case-draft.js';
import {linkedShellPressure,adoptLinkedPressure,pressureSourceEvidence} from './native-shell-intent-transfer.js';
import {retainManualPressure} from './region-intent-selection.js';
import {hostJointTraces,validateJointTraceKinds} from './native-shell-interior-trace.js';
import {initialNativeJointJob,nativeReturnedJointCandidates} from './native-shell-initial-joint.js';
import {buildShellMesherJob,unpackShellReturns} from './native-shell-mesher-job.js';
import {nativeJointMeshSettings} from './native-joint-mesh-settings.js';
import {mountAssemblyBodyEditor} from './native-shell-body-editor.js';
import {ASSEMBLY_WORKSPACE,loadAssemblyWorkspace,workspaceStamp,matchesWorkspaceStamp} from './native-shell-workspace.js';
const parse=async file=>JSON.parse(await file.text());
const number=e=>e.value.trim()===''?null:Number(e.value);
const download=(name,data)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
export function mountNativeShellAssembly(root,{getDocument,getEvidence,getSnapshot,onOverlay,prepareShellJob}){
 const q=id=>root.querySelector('#assembly-'+id),status=q('status');
 let workspace={schema:ASSEMBLY_WORKSPACE,bodies:[],joints:[],cases:[]},observed=[],worker=null,epoch=0,source=null,proposed=null;
 const caseDraft=createCaseDraft();
 const commitCases=()=>caseDraft.commit(workspace,q('case-json').value);
 let bodyEditor=null,resultRows=[],resultSignature=null,interfaceRows=[],nativeCandidates=[];
 const stop=()=>{epoch++;worker?.terminate();worker=null;};
 const show=s=>{status.textContent=s;};
 const select=(el,items,placeholder)=>{const old=el.value;el.replaceChildren(new Option(placeholder,''),...items.map(([id,label])=>new Option(label,id)));if(items.some(([id])=>id===old))el.value=old;};
 const bodyOptions=()=>workspace.bodies.map(e=>[e.bundle.bodyId,e.bundle.bodyId]);
 const bodyObs=id=>observed.find(b=>b.bodyId===id);
 const currentCase=()=>workspace.cases.find(c=>c.id===q('case').value);
 const bodyCase=()=>{commitCases();const c=currentCase(),id=q('case-body').value;if(!c||!id)throw Error('Select load case and body');c.bodies??=[];let b=c.bodies.find(x=>x.bodyId===id);if(!b){b={bodyId:id};c.bodies.push(b);}return b;};
 function loops(side){const o=bodyObs(q(side+'-body').value);select(q(side+'-loop'),(side==='a'?hostJointTraces(o):o?.loops??[]).map(l=>[l.id,l.id+' · '+(l.kind==='interior'?'intact host trace':'boundary')+' · '+l.nodeIds.length+' nodes']),'Select trace');}
 function caseOptions(){
  select(q('case-loop'),(bodyObs(q('case-body').value)?.loops??[]).map(l=>[l.id,l.id]),'Select boundary');
  select(q('region'),[['whole-body','Whole shell'],...(bodyObs(q('case-body').value)?.regions??[]).filter(r=>r.facetIds.length).map(r=>[r.id,r.id+' · '+r.facetIds.length+' facets'])],'Select pressure region');
 }
 function render(){
  if(resultSignature&&(!matchesWorkspaceStamp(workspace,resultSignature)||source!==getDocument())){resultRows=[];interfaceRows=[];resultSignature=null;}
  for(const side of ['a','b','case'])select(q(side+'-body'),bodyOptions(),'Select shell body');
  loops('a');loops('b');caseOptions();select(q('case'),workspace.cases.map(c=>[c.id,c.id]),'Select load case');
  select(q('remove-joint'),workspace.joints.map((j,i)=>[String(i),j.aBody+'/'+j.aLoop+' ↔ '+j.bBody+'/'+j.bLoop]),'Select joint');
  q('summary').textContent=workspace.bodies.map(e=>e.bundle.bodyId+' · '+(bodyObs(e.bundle.bodyId)?.review.results[0].bound?'current audited':'not yet audited')).join('\n')+'\n'+workspace.joints.length+' joints · '+workspace.cases.length+' cases';
  q('case-json').value=caseDraft.render(workspace.cases,q('case-json').value);bodyEditor?.refresh();
  nativeCandidates=nativeReturnedJointCandidates(workspace,observed,number(q('native-tol')));select(q('native-returned-candidate'),nativeCandidates.map(c=>[c.id,c.aBody+'/'+c.aLoop+' ↔ '+c.bBody+'/'+c.bLoop+' · '+(c.hostTraceKind==='interior'?'intact host':'boundary')+' · '+c.stationCount+' stations · '+c.maxActualOffsetMm.toPrecision(4)+' mm max gap · '+c.minStationChordMm.toPrecision(4)+' mm min station edge']),'Select returned native candidate');
  select(q('result-case'),resultRows.map(r=>[r.caseId,r.caseId]),'Select result case');resultBodies();
 }
 function resultBodies(){const row=resultRows.find(r=>r.caseId===q('result-case').value);select(q('result-body'),(row?.bodies??[]).map(b=>[b.bodyId,b.bodyId+' · '+b.maximum.stress.toPrecision(5)+' MPa']),'Select result body');const c=interfaceRows.find(x=>x.loadCaseId===q('result-case').value);select(q('result-joint'),(c?.interfaceResultants??[]).map(j=>[j.jointId,j.jointId]),'Select joint result');q('result-joint-summary').textContent='';}
 function tolerances(){
  const fields=[['areaRelativeTolerance','mesh-return-area-tol'],['referenceRelativeTolerance','mesh-return-reference-tol'],['spatialToleranceMm','mesh-return-spatial-tol']],out={};
  for(const [key,id] of fields){const value=number(root.querySelector('#'+id));if(value!==null)out[key]=value;}
  if(!['areaRelativeTolerance','referenceRelativeTolerance'].every(k=>Number.isFinite(out[k])&&out[k]>0)||Object.values(out).some(x=>!Number.isFinite(x)||x<=0))throw Error('Enter explicit audit tolerances in Inspect returned solid mesh');
  return out;
 }
 function run(action,ws=workspace,callback,settings){
  stop();const token=epoch,doc=getDocument();
  try{
   if(!ws.bodies.length)throw Error('Add native shell engineering intent files');
   const tol=tolerances();if(action==='prepare'||action==='solve')commitCases();
   const dispatchStamp=workspaceStamp(ws),caseText=q('case-json').value;
   worker=new Worker(new URL('./native-shell-assembly-worker.js',import.meta.url),{type:'module'});
   const finish=()=>{worker?.terminate();worker=null;};
   worker.onmessage=({data})=>{
    if(token!==epoch)return;
    finish();
    if(doc!==getDocument()||!matchesWorkspaceStamp(workspace,dispatchStamp)||(['prepare','solve'].includes(action)&&caseText!==q('case-json').value)){show('Calculation belongs to an earlier model or load case; current work preserved.');return;}
    if(data.error){show(data.error);return;}
    if(callback){callback(data);return;}
    if(data.observed){observed=data.observed;source=doc;render();show('Current native shell audits complete. Confirm joint and load intent.'+(caseDraft.warning()?' '+caseDraft.warning():''));}
    if(data.prepared){download('native-shell-coupled-model.json',data.prepared);show('Canonical model and explicit offset pairs exported. '+data.prepared.limitations.join(' '));}
    if(data.solved){resultRows=data.bodyResults??[];interfaceRows=Array.isArray(data.solved)?data.solved:[];resultSignature=dispatchStamp;render();download('native-shell-coupled-results.json',data);show(Array.isArray(data.solved)?data.solved.map(r=>r.loadCaseId+': '+(r.maximum?.vonMises??'unavailable')+' MPa · residual '+r.reducedResidual).join(' | '):data.solved.qualification?.summary);}
   };
   worker.onerror=e=>{if(token===epoch){finish();show(e.message||'Assembly worker failed');}};
   worker.postMessage({workspace:ws,current:getEvidence(doc,Number.isFinite(tol.spatialToleranceMm)),tolerances:tol,action,settings});show('Running '+action+' on current native shell bodies…');
  }catch(e){show(e.message);}
 }
 function action(fn){return async()=>{stop();try{await fn();}catch(e){show(e.message);}};}
 q('import').onchange=action(async()=>{const token=epoch,doc=getDocument(),files=[...q('import').files],drafts=unpackShellReturns(await Promise.all(files.map(parse)));if(token!==epoch||doc!==getDocument())return;
  for(const d of drafts){if(d.schema!=='local-stress-shell-mesh-handoff/1'&&(d.schema!=='native-shell-engineering-intent/1'||d.bundle?.schema!=='local-stress-shell-mesh-handoff/1'||!d.intent))throw Error('Choose native shell meshes or engineering intent files');}
  const map=new Map(workspace.bodies.map(e=>[e.bundle.bodyId,e]));for(const d of drafts){const bundle=d.schema==='local-stress-shell-mesh-handoff/1'?d:d.bundle,intent=d.intent??{boundaries:[],materialLabel:'',elasticModulus:null,poissonRatio:null,pressureSense:'',pressure:null};if(map.has(bundle.bodyId))throw Error('Body already present; use remesh replacement or reopen workspace');map.set(bundle.bodyId,{bundle,intent});}
  workspace.bodies=[...map.values()];render();run('inspect');
 });
 q('open').onchange=action(async()=>{const token=epoch,doc=getDocument(),file=q('open').files[0];if(!file)return;const parsed=loadAssemblyWorkspace(await parse(file));if(token!==epoch||doc!==getDocument())return;workspace=parsed;q('case-json').value=caseDraft.restore(workspace);observed=[];source=null;
  for(const [k,id] of [['areaRelativeTolerance','mesh-return-area-tol'],['referenceRelativeTolerance','mesh-return-reference-tol'],['spatialToleranceMm','mesh-return-spatial-tol']])if(workspace.tolerances?.[k]!==undefined)root.querySelector('#'+id).value=workspace.tolerances[k];
  q('preconditioner').value=workspace.preconditioner??'';
  if(workspace.localSizing){for(const id of ['prepare-scope','prepare-idealization','prepare-size','prepare-local-region','prepare-local-size','prepare-local-distance']){const value=workspace.localSizing[id],el=root.querySelector('#'+id);if(value===undefined||!el)continue;if(el.tagName==='SELECT'&&value&&!Array.from(el.options).some(o=>o.value===value))el.add(new Option(value,value));el.value=value;}}
  render();run('inspect');
 });
 q('save').onclick=action(()=>{workspace.preconditioner=q('preconditioner').value;workspace.localSizing=Object.fromEntries(['prepare-scope','prepare-idealization','prepare-size','prepare-local-region','prepare-local-size','prepare-local-distance'].map(id=>[id,root.querySelector('#'+id).value]));try{workspace.tolerances=tolerances();}catch(e){show('Saving draft without complete audit settings: '+e.message);}const saved=caseDraft.archive(workspace,q('case-json').value);download('native-shell-assembly-workspace.json',saved.workspace);if(saved.warning)show(saved.warning);});
 q('inspect').onclick=()=>run('inspect');
 for(const side of ['a','b'])q(side+'-body').onchange=()=>loops(side);
 q('case-body').onchange=caseOptions;
 function jointFromControls(){
  const reference=['joint-rx','joint-ry','joint-rz'].map(id=>number(q(id)));if(reference.some(v=>v!==null)&&!reference.every(Number.isFinite))throw Error('Enter all three joint result reference coordinates or leave blank for global origin');
  const j={resultReference:reference.every(Number.isFinite)?reference:null,aBody:q('a-body').value,aLoop:q('a-loop').value,bBody:q('b-body').value,bLoop:q('b-loop').value,maxOffsetMm:number(q('offset')),directorSinTolerance:number(q('director-tol'))};
  if(!j.aBody||!j.bBody||!j.aLoop||!j.bLoop||j.aBody===j.bBody||!(j.maxOffsetMm>0)||!(j.directorSinTolerance>0&&j.directorSinTolerance<1))throw Error('Select distinct bodies, loops and explicit tolerances');
  const host=hostJointTraces(bodyObs(j.aBody)).find(l=>l.id===j.aLoop),attachment=bodyObs(j.bBody)?.loops.find(l=>l.id===j.bLoop);
  if(host?.kind==='interior')j.hostTraceKind='interior';
  const kind=validateJointTraceKinds(j,host,attachment);
  for(const [body,loop] of (kind==='interior'?[[j.bBody,j.bLoop]]:[[j.aBody,j.aLoop],[j.bBody,j.bLoop]])){
   const a=workspace.bodies.find(e=>e.bundle.bodyId===body)?.intent.boundaries.find(a=>a.loopId===loop);
   if(a?.role!=='weld'||a.condition!=='free')throw Error('Set the selected actual joint boundaries to weld/free in the body intent editor first');
  }
  return j;
 }
 q('add-joint').onclick=action(()=>{workspace.joints.push(jointFromControls());render();show('Explicit joint retained; actual matching will be recomputed.');});
 q('edit-joint').onclick=action(()=>{const i=q('remove-joint').value;if(i==='')throw Error('Select joint to edit');const old=workspace.joints[Number(i)],next=jointFromControls();if(old.aBody===next.aBody&&old.aLoop===next.aLoop&&old.bBody===next.bBody&&old.bLoop===next.bLoop)next.nativeTraceSettings=old.nativeTraceSettings;workspace.joints[Number(i)]=next;render();show('Joint definition updated.');});
 q('remove-joint').onchange=()=>{const i=q('remove-joint').value;if(i==='')return;const j=workspace.joints[Number(i)];if(!j)return;q('a-body').value=j.aBody;q('b-body').value=j.bBody;loops('a');loops('b');q('a-loop').value=j.aLoop;q('b-loop').value=j.bLoop;q('offset').value=j.maxOffsetMm;q('director-tol').value=j.directorSinTolerance;['joint-rx','joint-ry','joint-rz'].forEach((id,i)=>q(id).value=j.resultReference?.[i]??'');for(const [id,key] of [['native-segments','segments'],['native-samples','witnessSamples'],['native-tol','toleranceMm']])q(id).value=j.nativeTraceSettings?.[key]??'';};
 q('refine-joint').onclick=()=>{
  const index=q('remove-joint').value;if(index===''){show('Select joint to refine');return;}
  const settings={jointIndex:Number(index),minTriangleQuality:number(q('refine-quality')),associationToleranceMm:number(q('refine-tol'))};
  if(!Number.isFinite(settings.minTriangleQuality)||settings.minTriangleQuality<=0||settings.minTriangleQuality>1||!Number.isFinite(settings.associationToleranceMm)||settings.associationToleranceMm<=0){show('Enter explicit triangle quality and association tolerance');return;}
  proposed=null;run('refine',workspace,data=>{proposed={...data.refinement,original:workspaceStamp(workspace)};show(JSON.stringify({pairs:proposed.pairCount,maxOffsetMm:proposed.maxOffsetMm,reviews:proposed.reviews,limitations:proposed.limitations}));},settings);
 };
 q('native-trace').onclick=action(()=>{
  if(source!==getDocument())throw Error('Inspect current assembly before exporting native joint trace settings');
  const index=q('remove-joint').value;if(index==='')throw Error('Select joint');
  const nativeTraceSettings={segments:number(q('native-segments')),witnessSamples:number(q('native-samples')),toleranceMm:number(q('native-tol'))};
  const settings=nativeJointMeshSettings(workspace,observed,Number(index),nativeTraceSettings);workspace.joints[Number(index)].nativeTraceSettings=nativeTraceSettings;
  download('native-shell-mesh-settings.json',settings);show('Native trace settings saved to joint and exported for native_midwall_mesh.py --workspace-settings. Check actual returned curve evidence and pairing.');
 });
 q('load-native-bodies').onclick=action(()=>{const ids=getSnapshot(getDocument()).geometry.map(g=>[g.id,g.id+' · '+g.operation]);select(q('initial-host'),ids,'Select native host');select(q('initial-attachment'),ids,'Select native attachment');});
 q('initial-native-job').onclick=action(()=>{
  if(workspace.bodies.length)throw Error('Use existing assembly mesher job for imported bodies; first mesh requires an empty assembly');
  const ids=getSnapshot(getDocument()).geometry.map(g=>g.id),a=q('initial-host').value,b=q('initial-attachment').value;
  const job=buildShellMesherJob(workspace,observed,getDocument(),number(q('job-size')),number(q('job-area-tol')));
  const hostTraceKind=q('initial-trace-kind').value;if(!hostTraceKind)throw Error('Select penetration boundary or intact host attachment');
  const next=initialNativeJointJob(job,ids,a,b,{hostTraceKind,segments:number(q('native-segments')),witnessSamples:number(q('native-samples')),toleranceMm:number(q('native-tol')),maxOffsetMm:number(q('initial-offset'))});
  prepareShellJob(next,[a,b]);show('Preparing first native pair; geometric trace is not a weld assignment.');
 });
 q('use-native-candidate').onclick=action(()=>{
  nativeCandidates=nativeReturnedJointCandidates(workspace,observed,number(q('native-tol')));const c=nativeCandidates.find(c=>c.id===q('native-returned-candidate').value);if(!c)throw Error('Inspect current native meshes and enter correspondence tolerance');
  q('a-body').value=c.aBody;q('b-body').value=c.bBody;loops('a');loops('b');q('a-loop').value=c.aLoop;q('b-loop').value=c.bLoop;q('offset').value=c.maxOffsetMm;show(c.hostTraceKind==='interior'?'Intact host trace selected; assign attachment boundary weld/free, then add explicit joint. Host trace is not a free boundary.':'Candidate loops selected; assign both weld/free roles and confirm explicit joint and director tolerance.');
 });
 q('native-job').onclick=action(()=>{
  if(workspace.bodies.length&&source!==getDocument())throw Error('Inspect current assembly before combining native mesh settings');
  const job=buildShellMesherJob(workspace,observed,getDocument(),number(q('job-size')),number(q('job-area-tol')));
  prepareShellJob(job,workspace.bodies.map(e=>e.bundle.bodyId));
  show('Combined CAD and settings export requested. Run python tools/lafea-mesh/native_midwall_mesh.py native-shell-mesher-job.json --output shell-output, then import shell-return-batch.json. '+job.warnings.join(' '));
 });
 q('result-case').onchange=resultBodies;
 q('result-joint').onchange=()=>{
  if(caseDraft.dirty(q('case-json').value)||!matchesWorkspaceStamp(workspace,resultSignature)||source!==getDocument()){q('result-joint-summary').textContent='Stale result: solve current workspace.';return;}
  const c=interfaceRows.find(x=>x.loadCaseId===q('result-case').value),j=c?.interfaceResultants?.find(x=>x.jointId===q('result-joint').value);
  q('result-joint-summary').textContent=j?JSON.stringify({reference:j.reference,host:j.host,attachment:j.attachment,forceResidual:j.forceResidual,momentResidual:j.momentResidual,lineResultants:j.lineResultants?{state:j.lineResultants.state,lengthMm:j.lineResultants.lengthMm,units:j.lineResultants.units,stationCount:j.lineResultants.stations?.length,meaning:j.lineResultants.meaning}:null,adjacentStress:c.interfaceStress.filter(x=>x.jointId===j.jointId),traceSamples:(c.interfaceTraceSamples??[]).filter(x=>x.jointId===j.jointId).map(({edges,...p})=>({...p,stationEdges:edges.length,location:'Full world-frame integration samples in downloaded result'}))},null,2):'';
 };
 q('result-highlight').onclick=()=>{
  try{
   if(caseDraft.dirty(q('case-json').value)||!matchesWorkspaceStamp(workspace,resultSignature)||source!==getDocument())throw Error('Results belong to an earlier workspace; solve current case');
   const body=resultRows.find(r=>r.caseId===q('result-case').value)?.bodies.find(b=>b.bodyId===q('result-body').value);
   const bundle=workspace.bodies.find(e=>e.bundle.bodyId===body?.bodyId)?.bundle;
   if(!body||!bundle)throw Error('Select result case and body');
   const threshold=number(q('result-threshold'));
   if(threshold!==null&&(!Number.isFinite(threshold)||threshold<0))throw Error('Enter nonnegative stress threshold or leave blank for peak');
   const indices=threshold===null?[body.maximum.index]:body.facets.filter(f=>f.stress>=threshold).map(f=>f.index);
   onOverlay({meshes:[{bodyId:body.bodyId,nodes:bundle.nodes,boundaryTriangles:indices.map(i=>bundle.triangles[i]).filter(Boolean),regions:[],qualityHighlight:true}]},'');
   show(body.bodyId+' · '+indices.length+' highlighted facets · peak '+body.maximum.stress.toPrecision(6)+' MPa (not code acceptance)');
  }catch(e){show(e.message);}
 };
 q('delete-joint').onclick=action(()=>{if(q('remove-joint').value!=='')workspace.joints.splice(Number(q('remove-joint').value),1);render();});
 q('preview').onclick=action(()=>{
  const body=q('a-body').value,loop=hostJointTraces(bodyObs(body)).find(l=>l.id===q('a-loop').value),b=workspace.bodies.find(e=>e.bundle.bodyId===body)?.bundle;
  if(!loop||!b)throw Error('Select audited loop');onOverlay({meshes:[{bodyId:body,nodes:b.nodes,boundaryTriangles:b.triangles,regions:[],boundaryLoops:[loop]}]},JSON.stringify([body,loop.id,'loop']));
 });
 q('delete-case').onclick=action(()=>{commitCases();const id=q('case').value;if(id)workspace.cases=workspace.cases.filter(c=>c.id!==id);render();});
 q('add-case').onclick=action(()=>{commitCases();const id=q('case-name').value.trim();if(!id||workspace.cases.some(c=>c.id===id))throw Error('Unique case name required');workspace.cases.push({id,bodies:[]});render();q('case').value=id;});
 q('add-pressure').onclick=action(()=>{const regionId=q('region').value,pressure=number(q('pressure')),sense=q('pressure-sense').value,wallSide=q('case-wall-side').value;if(!regionId||!Number.isFinite(pressure)||pressure<0||!sense||!['reference','inner','outer'].includes(wallSide))throw Error('Explicit region, pressure, sense and wall side required');const b=bodyCase();b.pressureZones=retainManualPressure(b.pressureZones??[],{regionId,pressure,sense,wallSide});render();show('Pressure assigned to '+wallSide+' side; other physical wall loads retained. '+pressureSourceEvidence(b,getDocument().revision,workspace.bodies.find(e=>e.bundle.bodyId===b.bodyId)?.bundle.sourceBinding).warnings.join(' '));});
 const importPressure=document.createElement('button');importPressure.type='button';importPressure.textContent='Use linked modeller pressure for selected region';q('add-pressure').after(importPressure);
 importPressure.onclick=action(()=>{if(source!==getDocument())throw Error('Audit current shell workspace');const id=q('case-body').value,regionId=q('region').value,transfer=linkedShellPressure(getSnapshot(source),id,regionId,bodyObs(id));const b=bodyCase();b.pressureZones=adoptLinkedPressure(b,transfer,source.revision,workspace.bodies.find(e=>e.bundle.bodyId===id).bundle.sourceBinding);render();show('Mapped physical inner pressure '+transfer.intentId+' copied into case draft. Source thrust basis '+transfer.thrustBasis+'; no end thrust added. '+pressureSourceEvidence(b,source.revision,workspace.bodies.find(e=>e.bundle.bodyId===id).bundle.sourceBinding).warnings.join(' '));});
 q('preview-pressure').onclick=action(()=>{const body=q('case-body').value,b=workspace.bodies.find(e=>e.bundle.bodyId===body)?.bundle,r=bodyObs(body)?.regions.find(r=>r.id===q('region').value);if(!b)throw Error('Select body');const triangles=q('region').value==='whole-body'?b.triangles:r?.facetIds.map(id=>b.triangles[Number(id.slice(6))]);if(!triangles?.length)throw Error('Region has no corroborated facets');onOverlay({meshes:[{bodyId:body,nodes:b.nodes,boundaryTriangles:triangles,regions:[],qualityHighlight:true}]},'');});
 const values=keys=>keys.map(k=>number(q(k)));
 q('add-wrench').onclick=action(()=>{const b=bodyCase(),loopId=q('case-loop').value,reference=values(['rx','ry','rz']),force=values(['fx','fy','fz']),moment=values(['mx','my','mz']);if(!loopId||![...reference,...force,...moment].every(Number.isFinite))throw Error('Explicit boundary and all nine values required');b.wrenches=(b.wrenches??[]).filter(w=>w.loopId!==loopId);b.wrenches.push({loopId,reference,force,moment});render();});
 q('add-thrust').onclick=action(()=>{const b=bodyCase(),loopId=q('case-loop').value,reference=values(['rx','ry','rz']),direction=values(['dx','dy','dz']),pressure=number(q('thrust-pressure')),areaMm2=number(q('area')),thrustBasis=q('basis').value;if(!loopId||![...reference,...direction,pressure,areaMm2].every(Number.isFinite)||pressure<0||areaMm2<=0||thrustBasis!=='excluded')throw Error('Explicit excluded-thrust basis, area, direction and reference required');b.endThrusts=(b.endThrusts??[]).filter(w=>w.loopId!==loopId);b.endThrusts.push({loopId,reference,direction,pressure,areaMm2,thrustBasis});render();const warnings=pressureSourceEvidence(b,getDocument().revision,workspace.bodies.find(e=>e.bundle.bodyId===b.bodyId)?.bundle.sourceBinding).warnings;if(warnings.length)show(warnings.join(' '));});
 q('apply-cases').onclick=action(()=>{commitCases();render();});
 q('case-json').oninput=()=>{if(caseDraft.dirty(q('case-json').value)){resultRows=[];interfaceRows=[];resultSignature=null;select(q('result-case'),[],'Apply or solve edited cases');resultBodies();}};
 q('replacement').onchange=action(async()=>{
  const token=epoch,doc=getDocument(),files=[...q('replacement').files];if(!files.length)return;
  const replacements=unpackShellReturns(await Promise.all(files.map(parse)));if(token!==epoch||doc!==getDocument())return;
  if(source!==doc||replacements.some(b=>!bodyObs(b.bodyId))||new Set(replacements.map(b=>b.bodyId)).size!==replacements.length)throw Error('Inspect existing assembly and select unique replacement bodies');
  const tolerance=number(q('remesh-tol')),draftState=caseDraft.prepareRemesh(workspace,q('case-json').value),original=workspaceStamp(workspace);
  proposed=null;
  run('remesh',workspace,data=>{const p=data.remesh;show(JSON.stringify(p.reviews)+(draftState.warning?' · '+draftState.warning:''));if(p.state==='proposed'&&matchesWorkspaceStamp(workspace,original))proposed={...p,original,draftState};},{replacements,tolerance});
 });
 q('apply-remesh').onclick=action(()=>{if(proposed?.state!=='proposed'||!matchesWorkspaceStamp(workspace,proposed.original))throw Error('No current uniquely associated replacement proposal; re-inspect after edits');const draftResult=proposed.draftState?caseDraft.afterRemesh(proposed.workspace,q('case-json').value,proposed.draftState):null;workspace=proposed.workspace;proposed=null;if(draftResult)q('case-json').value=draftResult.text;render();run('inspect',workspace,draftResult?.warning?data=>{observed=data.observed;source=getDocument();render();show('Remeshed assembly inspected. '+draftResult.warning);}:undefined);});
 q('prepare').onclick=()=>run('prepare');
 q('solve').onclick=()=>{workspace.preconditioner=q('preconditioner').value;if(!workspace.joints.length&&!['IC0','JACOBI'].includes(workspace.preconditioner)){show('Choose existing preconditioner for uncoupled calculation');return;}run('solve');};
 q('cancel').onclick=()=>{stop();show('Assembly action cancelled.');};
 bodyEditor=mountAssemblyBodyEditor(root,{workspace:()=>workspace,observation:bodyObs,mutate:fn=>action(()=>{fn();render();})(),getSnapshot,getDocument,onOverlay,show,download});
 render();
 return {cancel(){stop();observed=[];source=null;proposed=null;render();show('Model changed; workspace retained as draft. Inspect against current geometry.');}};
}
