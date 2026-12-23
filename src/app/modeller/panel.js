import {openExchange,exchangeReport} from './external-exchange.js';
import {mountClashInspector} from './clash-ui.js';
import {linkedFeatureChanges} from './assembly-links.js';
import {assemblyDrafts} from './assembly-preview.js';
import {copyRoundAssembly} from './assembly-copy.js';
import {mountVesselDrawing} from './vessel-drawing.js';
import '../theme.css';
import './modeller.css';
import { createDocument, createEvaluator, createHistory, transact } from './document.js';
import { failedUpstream, geometryFailedNote, upstreamIds } from './geometry-status.js';
import {attachmentContacts,contactWarning} from './attachment-contact.js';
import {markKind,markText,selectionMarks,shownPlaces} from './selection-marks.js';
import {place} from './display-frames.js';
import {connectionText,kernelText,plainReason,regionText} from './plain-words.js';
import {renderLocalLoad,renderWrcResult} from './result-rows.js';
import { MODELLER_SAMPLES, sampleFeatures } from './samples.js';
import { operations } from './analytic-operations.js';
import { mountViewport } from './viewport.js';
import {currentNativeFace} from './face-picking.js';
import {currentEdge} from './edge-picking.js';
import {mountProfileEditor} from './profile-editor.js';
import {mountCurvedProfileEditor} from './curved-profile-editor.js';
import {featureIndex,filterFeatures,featureConnections,featurePage,branchRemoval} from './feature-navigation.js';
import {currentRegionEvidence,interfaceEvidence} from './interface-evidence.js';
import {mountAssemblyEditor} from './assembly-editor.js';
import {engineeringSnapshot} from './engineering-ownership.js';
import {mountMeshPreparation} from './mesh-preparation-ui.js';
import {mountMeshHandoff} from './mesh-handoff-ui.js';
import {planarFrame} from './planar-face-frame.js';
import {boxRoleFromPlane} from './box-face-frame.js';
import { createKernelClient } from './kernel-client.js';
import {kernelPlan,visibleBodies} from './solid-operations.js';
import {fields,labels,referenceFields} from './operation-fields.js';
import {regionPlan} from './engineering-regions.js';
import {localLoadPlan} from './local-loads.js';
import {wrcScreenPlan} from './wrc-screen.js';
import {createLegacyFeView} from './legacy-fe-view.js';
import {renderPhysicalShells,cancelPhysicalShell} from './physical-shell-plan.js';
import {elbowClockPositions,elbowClockPosition,isElbowSurfaceHost} from './surface-frame.js';
import {loadRecovery,saveRecovery,clearRecovery,recoveryPreference,setRecoveryPreference} from './recovery.js';
import {shoeModel} from './pipe-shoe-link.js';
import {mountShoeLink} from './pipe-shoe-link-ui.js';
import {storedShoeCase} from '../shoe/shoe-lazy.js';
import {trunnionModel} from './trunnion-link.js';
import {mountTrunnionLink,storedTrunnionCase} from './trunnion-link-ui.js';
import {branchModel} from './branch-link.js';
import {mountBranchLink,storedBranchCase} from './branch-link-ui.js';
import {lugModel} from './lug-link.js';
import {mountLugLink,storedVessel} from './lug-link-ui.js';
import {mountMethodRouter} from './method-router-view.js';

const root = document.querySelector('#modeller');
const q = selector => root.querySelector(selector);
const form = q('form');
const idBox = q('#feature-id'), opBox = q('#operation'), fieldsBox = q('#fields');
const tree = q('#features'), status = q('#model-status'), summary = q('#model-summary');
const segments = q('#segments'), limit = q('#history-limit');
const legacyFeView=createLegacyFeView(summary);
let historyCapacity = Number(limit.value), displaySegments = Number(segments.value);
const recoveryStatus=q('#recovery-status'), recoveryEnabled=q('#recover-edits');
let initial=createDocument([],0), recoveryReadable=true;
try {recoveryEnabled.checked=recoveryPreference(sessionStorage,recoveryEnabled.checked);const saved=recoveryEnabled.checked?loadRecovery(sessionStorage):null;if(saved){initial=saved;recoveryStatus.textContent='Recovered revision '+saved.revision;}}catch(error){recoveryReadable=false;recoveryStatus.textContent='Recovery unavailable: '+error.message+'. Use Clear recovery to replace the record.';}
let history = createHistory(initial,historyCapacity);
function checkpoint(){
  if(!recoveryEnabled.checked||!recoveryReadable)return;
  try {saveRecovery(sessionStorage,history.current());recoveryStatus.textContent='Tab recovery saved: revision '+history.current().revision;}
  catch(error){recoveryStatus.textContent='Recovery save failed: '+error.message+'; download JSON to keep changes.';}
}
let selection = null, selectedFace=null;
let vesselDrawing;
const faceMode=q('#pick-native-face'),faceInfo=q('#native-face-info');
const edgeBox=q('#native-edge'),edgeInfo=q('#native-edge-info'),edgeMode=q('#pick-native-edges'),edgeTolerance=q('#edge-pick-tolerance');
let edgePick=null;
function showEdges(reset=false){
  const value=currentExact.get(selection),groups=value?.mesh.edgeGroups??[];
  edgePick=reset?null:currentEdge(edgePick,value?.key,groups);
  edgeBox.replaceChildren(new Option('Select edge',''));
  for(const g of groups)edgeBox.add(new Option(g.type+' · '+g.length.toLocaleString('en-US',{maximumFractionDigits:3})+' mm · #'+g.edgeId,String(g.edgeId)));
  edgeBox.value=edgePick?String(edgePick.edgeId):'';
  edgeInfo.dataset.state=edgePick?'selected':'none';
  delete edgeInfo.dataset.length;
  if(edgePick)edgeInfo.dataset.length=String(edgePick.length);
  edgeInfo.textContent=edgePick?selection+' · '+edgePick.type+' · '+edgePick.length+' mm (this build of the shape only)':value?.mesh.edgeWarning||'No edge selected.';
  viewport?.highlightEdge(selection,edgePick);
}
function showFace(pick){
  selectedFace=pick;
  faceInfo.dataset.state=pick?'selected':'none';
  for(const key of ['feature','faceId','meshKey','area','surface'])delete faceInfo.dataset[key];
  if(pick){Object.assign(faceInfo.dataset,{feature:selection,faceId:String(pick.faceId),meshKey:pick.key,area:String(pick.area),surface:pick.type});faceInfo.textContent=selection+' · '+pick.type+' · '+pick.area.toLocaleString('en-US',{maximumFractionDigits:3})+' mm² (this build of the shape only)';}
  else faceInfo.textContent=faceMode.checked?(currentExact.get(selection)?.mesh.faceWarning||'Click a face on the 3-D view.'):'No face selected.';
}
const engine = createEvaluator(operations);
const kernelStatus=q('#kernel-status'), kernelVolumes=q('#kernel-volumes'), regionStatus=q('#region-status');
let regionRequests=[],regionEvidence=null,clashInspector;
function renderConnections(){
  const host=q('#connection-status');host.replaceChildren();
  for(const c of interfaceEvidence(history.current(),currentAnalytic,currentRegionEvidence(regionEvidence,kernelSignature))){
    const row=document.createElement('p');row.dataset.connection=c.id;row.dataset.wall=c.hostWall;row.textContent=connectionText(c);host.append(row);
  }
}
function renderRegions(resolved=[]){
  const map=new Map(resolved);regionStatus.replaceChildren();
  for(const request of regionRequests){
    const info=map.get(request.id),p=document.createElement('p');p.dataset.region=request.id;p.dataset.state=info?.state??'pending';
    if(info?.state==='resolved'||info?.state==='footprint'||info?.state==='candidate')p.dataset.area=String(info.area);
    if(info?.measurements)p.dataset.measurements=JSON.stringify(info.measurements);
    if(Number.isFinite(info?.traceLength))p.dataset.traceLength=String(info.traceLength);
    p.textContent=regionText(request,info);
    regionStatus.append(p);
  }
}
const kernelSettings=['kernel-tolerance','kernel-angle','kernel-volume-tolerance'].map(id=>q('#'+id));
let currentAnalytic=new Map(), currentExact=new Map(), plan=[], fitPending=false,kernelSignature=null;
// Bodies that failed to rebuild are shown faded from their last good build of this same model (history).
let lastGood={history:null,bodies:new Map()},staleBodies=new Map(),failedGeometry=new Set();
const showInputs=q('#show-inputs'),canvasNote=q('#canvas-note'),draftNote=q('#draft-note'),contactNotes=q('#contact-warnings');
const meshPreparation=mountMeshPreparation(document,{getDocument:()=>history.current(),getBodyIds:scope=>scope==='selected'?(plan.some(([id])=>id===selection)?[selection]:[]):[...visibleBodies(plan,false)],submit:request=>requestKernel(request),getSnapshot:source=>engineeringSnapshot(source,engine.evaluate(source).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact)});
const meshHandoff=mountMeshHandoff(document,{prepareShellJob:(job,bodyIds)=>meshPreparation.prepareShellJob(job,bodyIds),getDocument:()=>history.current(),getSnapshot:source=>engineeringSnapshot(source,engine.evaluate(source).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact),onOverlay:(bundle,region)=>viewport?.showReturnedMesh(bundle,region),getEvidence:(source,spatial)=>({revision:source.revision,sourceBinding:JSON.stringify(source),bodies:regionEvidence?.signature===kernelSignature?[...currentExact].map(([id,b])=>({id,volumeMm3:b.volume,centroidMm:b.centroid,...(spatial?{surface:{vertices:b.mesh.vertices,triangles:b.mesh.triangles}}:{})})):[],regions:engineeringSnapshot(source,engine.evaluate(source).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact).regionOwnership})});
function renderBodies(){
  const ids=visibleBodies(plan,showInputs.checked);
  if(selectedFace&&(!ids.has(selection)||!currentNativeFace(selectedFace,currentExact.get(selection)?.key,currentExact.get(selection)?.mesh.faceGroups)))showFace(null);
  const preview=new Map(currentAnalytic);
  for(const [id,value] of currentExact)preview.set(id,value);
  for(const [id,value] of staleBodies)if(!currentExact.has(id))preview.set(id,value);
  viewport?.sync(new Map([...preview].filter(([id])=>ids.has(id))),displaySegments);
  showEdges(!ids.has(selection));showMarks();
}
/** Gold: what is selected. Red: the base of an attachment that misses its host, and the line it should meet. */
let contacts=new Map();
function drawMarks(model,values,at,exact){
  const ids=visibleBodies(plan,showInputs.checked),regions=new Map(currentRegionEvidence(regionEvidence,kernelSignature));
  const marks=selectionMarks(model,values,selection,{visible:ids,regions,contacts:at})
    .map(m=>m.type==='body'&&exact&&currentExact.get(m.id)?.mesh.triangles.length?{...m,mesh:currentExact.get(m.id).mesh}:m);
  const missed=[...at].filter(([id,contact])=>contactWarning(id,contact)).flatMap(([id,contact])=>shownPlaces(model,values,id).flatMap(({frame})=>
    [contact.base,contact.trace.some(p=>p===null)?null:contact.trace].filter(Boolean).map(points=>({type:'line',points:points.map(p=>place(frame,p)),closed:true}))));
  const drawn=exact?marks:marks.filter(m=>m.type!=='body');
  viewport?.showMarks('selection',drawn,displaySegments);viewport?.showMarks('warning',missed,displaySegments);
  const text=markText(markKind(values.get(selection)),drawn);
  canvasNote.textContent=[text?'Gold: '+text+'.':'',missed.length?'Red: the base of an attachment that misses its host.':''].filter(Boolean).join(' ');
}
const showMarks=()=>drawMarks(history.current(),currentAnalytic,contacts,true);
const kernel=createKernelClient(result=>{
  kernelVolumes.replaceChildren();
  const exact=new Map(result.results);
  currentExact=exact;
  if(lastGood.history!==history)lastGood={history,bodies:new Map()};
  for(const [id,value] of exact)lastGood.bodies.set(id,value);
  failedGeometry=new Set(result.diagnostics.map(([id])=>id).filter(id=>!exact.has(id)));
  staleBodies=new Map([...failedGeometry].filter(id=>lastGood.bodies.has(id)).map(id=>{const v=lastGood.bodies.get(id);return [id,{...v,stale:true,key:v.key+':stale'}];}));
  markResultRows();
  regionEvidence={signature:kernelSignature,regions:result.regions};renderRegions(result.regions);renderConnections();
  meshPreparation.accept(result.preparation);clashInspector?.accept(result.clashes);
  for (const [id,value] of exact) {
    const p=document.createElement('p');
    p.dataset.kernelFeature=id;
    p.dataset.volume=String(value.volume);
    p.dataset.centroid=JSON.stringify(value.centroid);
    p.textContent=id+': '+value.volume.toLocaleString('en-US',{maximumFractionDigits:3})+' mm³';
    kernelVolumes.append(p);
  }
  try {renderBodies();if(fitPending)viewport?.fit();fitPending=false;}
  catch(error){kernelStatus.dataset.state='warning';kernelStatus.textContent='Display error: '+error.message;return;}
  kernelStatus.textContent=kernelText(result,result.diagnostics,[...staleBodies.keys()]);
  kernelStatus.dataset.state=result.diagnostics.length?'warning':'ready';
},message=>{clashInspector?.error(message);meshPreparation.cancel('Geometry preparation failed: '+message);regionEvidence=null;renderConnections();renderRegions(regionRequests.map(r=>[r.id,{state:'unresolved',reason:'Kernel unavailable'}]));kernelStatus.dataset.state='warning';kernelStatus.textContent='The exact geometry is not available: '+message+'. The quick preview still works; press "Retry exact geometry" in Settings, or change a size.';});
function requestKernel(preparation,clashes){
  if(!clashes)clashInspector?.invalidate();
  if(!preparation){meshPreparation.cancel();meshHandoff.cancel();}
  kernelSignature=JSON.stringify([plan,regionRequests,kernelSettings.map(input=>input.value)]);
  kernelVolumes.replaceChildren();failedGeometry=new Set();
  regionEvidence=null;renderRegions();renderConnections();
  const solids=plan;
  if(!solids.length){kernel.restart();meshPreparation.cancel('No native geometry available.');kernelStatus.dataset.state='idle';kernelStatus.textContent='Nothing to build yet.';return;}
  if(kernelSettings.some(input=>!input.value||!input.checkValidity())){kernel.restart();meshPreparation.cancel('Correct kernel settings before native export.');kernelStatus.dataset.state='warning';kernelStatus.textContent='Correct the mesh and volume tolerances in Settings; the quick preview is shown.';return;}
  const [tolerance,angularTolerance,volumeTolerance]=kernelSettings.map(input=>Number(input.value));
  kernelStatus.dataset.state='pending';kernelStatus.textContent='Building the exact geometry; the quick preview is shown.';
  kernel.submit({solids,regions:regionRequests,tolerance,angularTolerance,volumeTolerance,...(preparation?{preparation}:{}),...(clashes?{clashes}:{})});
}
let viewport;
let graphicsError = '';
try {
  viewport = mountViewport(q('#canvas'),(id,pick,edge) => {select(id,faceMode.checked?pick:null);if(edge){edgePick=edge;showEdges();}},()=>edgeMode.checked&&edgeTolerance.checkValidity()&&edgeTolerance.value!==''?Number(edgeTolerance.value):null);
} catch (error) {
  graphicsError = 'WebGL unavailable: '+error.message+'. Geometry editing and saving remain available.';
}
for (const [value,label] of Object.entries(labels)) opBox.add(new Option(label,value));
function field(label,input) {
  const node = document.createElement('label');
  input.id = 'model-field-'+input.name;
  node.htmlFor = input.id;
  const caption=document.createElement('span');
  caption.id=input.id+'-caption';
  caption.textContent=label;
  input.setAttribute('aria-labelledby',caption.id);
  node.append(caption,input);
  fieldsBox.append(node);
}
/** Named clock selector writes the existing numeric field only. */
function bindElbowClock(){
  const azimuth=form.elements.namedItem('azimuth'),hostRef=form.elements.namedItem('ref1');
  if(!azimuth||!hostRef)return;
  const clock=document.createElement('select');
  clock.name='elbow-clock';
  clock.add(new Option('Custom / enter angle',''));
  for(const position of elbowClockPositions)clock.add(new Option(position.label,String(position.angle)));
  field('Elbow attachment position',clock);
  const label=clock.parentElement;
  const sync=()=>{
    label.style.display=isElbowSurfaceHost(currentAnalytic.get(hostRef.value))?'':'none';
    const named=azimuth.value.trim()===''?null:elbowClockPosition(Number(azimuth.value));
    clock.value=named?String(named.angle):'';
  };
  clock.addEventListener('change',()=>{
    if(clock.value!=='')azimuth.value=clock.value;
    sync();
  });
  azimuth.addEventListener('input',sync);
  hostRef.addEventListener('change',sync);
  sync();
}
function rebuildFields(feature) {
  fieldsBox.replaceChildren();
  for (const [key,label,choices,rule] of fields[opBox.value] ?? []) {
    const input = document.createElement(Array.isArray(choices)?'select':choices==='text'?'textarea':'input');
    if(Array.isArray(choices)){input.add(new Option('Select',''));for(const choice of choices)input.add(new Option(choice,choice));}
    else if(choices!=='text'){input.type = 'number'; input.step = 'any';}
    input.required = !rule?.optional; input.name = key;
    if (feature && key in feature.params) input.value = feature.params[key];
    field(label,input);
  }
  for (const [index,[label,allowed]] of referenceFields(opBox.value).entries()) {
    const input = document.createElement('select');
    input.name = 'ref'+index; input.required = true;
    input.add(new Option('Select feature',''));
    for (const candidate of history.current().features) {
      if (candidate.id!==selection && allowed.includes(candidate.op)) input.add(new Option(candidate.id,candidate.id));
    }
    if (feature) input.value = feature.inputs[index];
    field(label,input);
  }
  if(opBox.value==='place-on-surface')bindElbowClock();
  if(['polygon-extrude','polygon-revolve','dimensioned-extrude'].includes(opBox.value))mountProfileEditor(fieldsBox,form.elements.namedItem('points'));
  if(opBox.value==='curved-profile-extrude')mountCurvedProfileEditor(fieldsBox,form.elements.namedItem('segments'));
}
function select(id,pick=null) {
  viewport?.showDraft([],displaySegments);showNote('');
  const feature = history.current().features.find(f=>f.id===id);
  selection = feature?.id ?? null;
  idBox.value = feature?.id ?? '';
  idBox.readOnly = Boolean(feature);
  if (feature) {
    if (!Object.hasOwn(fields,feature.op) && !Array.from(opBox.options).some(option=>option.value===feature.op)) {
      opBox.add(new Option('Not supported: '+feature.op,feature.op));
    }
    opBox.value = feature.op;
  }
  rebuildFields(feature);
  for (const button of tree.querySelectorAll('button')) button.setAttribute('aria-pressed',String(button.dataset.feature===selection));
  const exact=currentExact.get(selection);
  showFace(currentNativeFace(pick,exact?.key,exact?.mesh.faceGroups));
  viewport?.select(selection,selectedFace);
  showEdges(true);showMarks();renderRelations();vesselDrawing?.refresh();
}
let screenEpoch=0,screenStore={source:null,entries:new Map()};
/** Every result row whose attachment misses its host, or whose geometry failed to build, says so before its numbers. */
function markResultRows(){
  const features=history.current().features;
  for(const row of summary.querySelectorAll('[data-wrc-screen],[data-legacy-fe],[data-physical-shell]')){
    const id=row.dataset.wrcScreen??row.dataset.legacyFe??row.dataset.physicalShell,upstream=upstreamIds(features,id);
    for(const note of row.querySelectorAll('.geometry-note'))note.remove();
    const bad=failedUpstream(features,id,failedGeometry),off=[...contacts].filter(([trim,contact])=>upstream.has(trim)&&contactWarning(trim,contact));
    row.dataset.geometry=bad.length?'failed':'built';row.dataset.contact=off[0]?.[1].state??([...contacts].some(([trim,contact])=>upstream.has(trim)&&contact.state==='unknown')?'unknown':'full');
    // No record of a result that is not for this model.
    for(const button of row.querySelectorAll('[data-record]')){button.disabled=bad.length+off.length>0;button.title=button.disabled?'Not available: the result does not apply to the model as it is.':button.dataset.record;}
    const notes=[...(bad.length?[geometryFailedNote(bad)]:[]),...off.map(([trim])=>'Does not apply here: '+trim+' misses its host (see the warning above), and this result assumes that its whole base is joined.')];
    row.prepend(...notes.map(text=>{const note=document.createElement('strong');note.className='geometry-note';note.textContent=text+' ';return note;}));
  }
}
function renderContactWarnings(){
  contactNotes.replaceChildren(...[...contacts].map(([id,contact])=>[id,contact,contactWarning(id,contact)]).filter(([,,text])=>text).map(([id,contact,text])=>{
    const row=document.createElement('p'),go=document.createElement('button');row.dataset.contactWarning=id;row.dataset.state=contact.state;
    go.type='button';go.textContent='Edit '+contact.placement;go.addEventListener('click',()=>{select(contact.placement);form.elements.namedItem('offset')?.focus();});
    row.append(text+' ',go);return row;
  }));
}
function renderWrcScreens(screens){
  const epoch=++screenEpoch,source=history.current();screenStore={source,entries:new Map()};
  for(const plan of screens){
    const row=document.createElement('div');row.dataset.wrcScreen=plan.id;row.className='result-row';
    row.dataset.state=plan.state;
    summary.append(row);
    if(plan.state!=='ready'){row.textContent=plan.id+': '+plainReason(plan.reason);continue;}
    row.dataset.state='pending';row.textContent=plan.id+': calculating with the WRC 537 calculator…';
    import('../wrc/wrc-calc.js').then(({calculateWrcAttachment,wrcFeReference,WRC_TIER_TEXT})=>{
      if(epoch!==screenEpoch||!row.isConnected)return;
      const result=calculateWrcAttachment(plan.input),reference=wrcFeReference(plan.input);
      if(screenStore.source===source&&history.current()===source)screenStore.entries.set(plan.id,{plan,result});
      row.dataset.state=result.ok?'calculated':'unavailable';
      row.dataset.feMode=reference.feMode;
      if(result.ok)row.dataset.stress=String(result.governing.stressIntensity);
      renderWrcResult(row,{plan,result,revision:source.revision,tierText:WRC_TIER_TEXT[result.tier]});
      markResultRows();vesselDrawing?.refreshResults();
    }).catch(error=>{
      if(epoch!==screenEpoch||!row.isConnected)return;
      row.dataset.state='unavailable';row.textContent=plan.id+': the WRC 537 calculation did not run: '+error.message;
    });
  }
}
// Roadmap 2.2: which method checks each attachment, and why.
const methodRouter=mountMethodRouter(q('.model-results__grid'),{select:id=>select(id)});
let assemblyEditor,shoeLink,trunnionLink,branchLink,lugLink,navigationIndex=featureIndex([]);
const featureSearch=q('#feature-search'),featureCount=q('#feature-count'),relations=q('#feature-relations');
const pageSize=q('#feature-page-size'),prevFeatures=q('#feature-prev'),nextFeatures=q('#feature-next');let featurePageIndex=0,acceptedPageSize=pageSize.value;
function renderFeatureTree(){
  const all=history.current().features,matched=filterFeatures(all,featureSearch.value,labels);
  const page=featurePage(matched,featurePageIndex,Number(acceptedPageSize));featurePageIndex=page.page;
  tree.replaceChildren();featureCount.textContent=matched.length+' / '+all.length+' features';
  q('#feature-page-status').textContent=(page.page+1)+' / '+page.pages;prevFeatures.disabled=page.page===0;nextFeatures.disabled=page.page+1===page.pages;
  for(const feature of page.items){
    const button=document.createElement('button');button.type='button';button.dataset.feature=feature.id;
    button.textContent=feature.id+' — '+(labels[feature.op]??feature.op);
    button.setAttribute('aria-pressed',String(feature.id===selection));
    button.addEventListener('click',()=>select(feature.id));
    button.addEventListener('dblclick',()=>{select(feature.id);fieldsBox.querySelector('input,select,textarea')?.focus();});tree.append(button);
  }
}
function renderRelations(){
  relations.replaceChildren();const c=featureConnections(navigationIndex,selection);if(!c)return;
  for(const [label,ids] of [['Input',c.inputs],['Used by',c.usedBy]]){
    const title=document.createElement('strong');title.textContent=label+' ('+ids.length+')';relations.append(title);
    for(const id of ids){const button=document.createElement('button');button.type='button';button.textContent=label+': '+id;
      button.addEventListener('click',()=>{featureSearch.value='';const index=history.current().features.findIndex(f=>f.id===id);featurePageIndex=Math.floor(index/Number(acceptedPageSize));renderFeatureTree();select(id);});relations.append(button);}
  }
  if(c.usedBy.length){
    const changes=branchRemoval(navigationIndex,selection),id=selection,details=document.createElement('details'),caption=document.createElement('summary'),names=document.createElement('textarea'),remove=document.createElement('button');
    caption.textContent='Review '+changes.length+' features in deletion branch';names.readOnly=true;names.rows=5;names.setAttribute('aria-label','Features affected by branch deletion');names.value=changes.map(x=>x.id).join('\n');details.append(caption,names);
    remove.type='button';remove.textContent='Delete branch ('+changes.length+' features)';remove.addEventListener('click',()=>action(()=>{history.apply(branchRemoval(featureIndex(history.current().features),id));selection=null;checkpoint();update('Branch deleted; Undo restores all '+changes.length+' features');}));relations.append(details,remove);
  }
}
featureSearch.addEventListener('input',()=>{featurePageIndex=0;renderFeatureTree();});
pageSize.addEventListener('change',()=>{if(!pageSize.checkValidity()||!pageSize.value){pageSize.value=acceptedPageSize;return;}acceptedPageSize=pageSize.value;featurePageIndex=0;renderFeatureTree();});
prevFeatures.addEventListener('click',()=>{featurePageIndex--;renderFeatureTree();});nextFeatures.addEventListener('click',()=>{featurePageIndex++;renderFeatureTree();});
function update(message = '') {
  meshPreparation.cancel();meshHandoff.cancel();
  const documentModel = history.current();
  const result = engine.evaluate(documentModel);
  currentAnalytic=result.values;contacts=attachmentContacts(documentModel,currentAnalytic);renderContactWarnings();
  assemblyEditor?.refreshHosts();shoeLink?.refresh();
  plan=kernelPlan(documentModel,currentAnalytic);
  regionRequests=regionPlan(documentModel,currentAnalytic);
  const changedGeometry=kernelSignature!==JSON.stringify([plan,regionRequests,kernelSettings.map(input=>input.value)]);
  if(changedGeometry){currentExact=new Map();regionEvidence=null;}
  trunnionLink?.refresh();branchLink?.refresh();lugLink?.refresh();methodRouter.render(documentModel,currentAnalytic);
  navigationIndex=featureIndex(documentModel.features);if(selection&&!featureSearch.value){const index=documentModel.features.findIndex(f=>f.id===selection);if(index>=0)featurePageIndex=Math.floor(index/Number(acceptedPageSize));}renderFeatureTree();
  summary.replaceChildren();
  for(const [id,value] of currentAnalytic)if(value.dimensionStatus){const row=document.createElement('p'),s=value.dimensionStatus;row.dataset.dimensionSolve=id;row.dataset.state=s.state;row.textContent=id+': '+s.state+'; residual '+s.maxResidual+' mm; '+s.iterations+' iterations. '+s.reason;summary.append(row);}
  for(const [id,value] of currentAnalytic)if(value.kind==='profile-check'){
    const row=document.createElement('p');row.dataset.profileCheck=id;row.dataset.state=value.satisfied?'satisfied':'warning';row.textContent=id+': '+value.results.map(r=>r.kind+' residual '+r.residual.toPrecision(6)+' mm').join(' · ')+' (for information; nothing is changed)';summary.append(row);
  }
  const exchange=exchangeReport(documentModel);
  if(exchange.sourceRecords.length||exchange.warnings.length){const row=document.createElement('p');row.textContent='Imported model: '+exchange.sourceRecords.length+' source records kept, '+exchange.nozzles.length+' nozzles linked. Check the sizes against the source.';summary.append(row);for(const warning of exchange.warnings){const note=document.createElement('p');note.textContent=warning;summary.append(note);}}
  const ownership=engineeringSnapshot(documentModel,currentAnalytic);
  for(const a of ownership.assignments){const row=document.createElement('p');row.dataset.engineeringAssignment=a.id;row.textContent=a.target+': '+a.material+' · '+a.thicknessMm+' mm (a label; the analysis uses the sizes of the shape)';summary.append(row);}
  for(const warning of ownership.warnings){const row=document.createElement('p');row.textContent=warning;summary.append(row);}
  for (const [id,value] of result.values) {
    if (!('volume' in value)) continue;
    const p = document.createElement('p');
    p.textContent = id+': '+value.volume.toLocaleString('en-US',{maximumFractionDigits:3})+' mm³';
    summary.append(p);
  }
  for(const load of localLoadPlan(documentModel,currentAnalytic)){
    const row=document.createElement('div');row.className='result-row';
    row.dataset.localLoad=load.id;row.dataset.state=load.state;
    if(load.state==='mapped'){
      row.dataset.global=JSON.stringify(load.global);
      row.dataset.hostLocal=JSON.stringify(load.hostLocal);
      row.dataset.wrc=JSON.stringify(load.wrc);
      renderLocalLoad(row,load);
    }else row.textContent=load.id+': '+plainReason(load.reason);
    summary.append(row);
  }
  const screens=wrcScreenPlan(documentModel,currentAnalytic);
  renderWrcScreens(screens);
  legacyFeView.render(documentModel,currentAnalytic,screens);
  renderPhysicalShells(summary,documentModel,currentAnalytic);markResultRows();
  try { if (viewport) { renderBodies(); graphicsError=''; } } catch(error) { graphicsError = 'Display error: '+error.message; }
  status.textContent = [message,graphicsError,...[...result.diagnostics].map(([id,problem])=>id+': '+problem),
    'Model revision '+result.revision].filter(Boolean).join('\n');
  status.dataset.evaluated=String(result.computed);status.dataset.reused=String(result.reused);
  clashInspector?.refresh();select(selection);renderConnections();
  if(changedGeometry)requestKernel();
}
vesselDrawing=mountVesselDrawing(q('#vessel-drawing'),{getDoc:()=>history.current(),getScreens:()=>screenStore,getSelection:()=>selection,select:id=>select(id),copy:(id,spec)=>{const recipe=copyRoundAssembly(history.current(),currentAnalytic,id,spec);history.apply([...recipe.features,...(recipe.updates??[])].map(feature=>({type:'put',feature})));selection=recipe.world??recipe.attachment;checkpoint();update('Attachment geometry copied; assign loads explicitly');},apply:changes=>{history.apply(changes);checkpoint();update('Drawing dimension saved');},remove:changes=>{history.apply(changes);selection=null;checkpoint();update('Attachment removed');},undo:()=>{history.undo();checkpoint();update('Undo');},redo:()=>{history.redo();checkpoint();update('Redo');}});
clashInspector=mountClashInspector(q('#clash-inspector'),{getDoc:()=>history.current(),getBodyIds:()=>[...visibleBodies(plan,false)],submit:request=>requestKernel(undefined,request),select:id=>select(id)});
assemblyEditor=mountAssemblyEditor(q('#assembly-editor'),{
  getDocument:()=>history.current(),getValues:()=>currentAnalytic,
  apply:recipe=>{history.apply([...recipe.features,...(recipe.updates??[])].map(feature=>({type:'put',feature})));selection=recipe.world??recipe.attachment;checkpoint();update('Assembly created');},
  onError:error=>{status.textContent=error.message;}
});
// Batch 5b: the Pipe shoe tab's shoe on its pipe, replacing the model as one step (Undo brings the model back).
function openShoeFromTab(){
  const model=shoeModel(storedShoeCase());
  history.apply([...history.current().features.map(f=>({type:'remove',id:f.id})),...model.features.map(feature=>({type:'put',feature}))]);
  selection=model.attachment;checkpoint();update('The Pipe shoe tab\'s shoe opened on its pipe. Undo brings back the model before.');viewport?.fit();fitPending=true;
}
shoeLink=mountShoeLink(q('#shoe-link'),{getDocument:()=>history.current(),openFromTab:openShoeFromTab});
// Roadmap 2.1: the Pipe trunnion tab's trunnion on its pipe, the same way.
function openTrunnionFromTab(){
  const stored=storedTrunnionCase(),model=trunnionModel(stored.case);
  history.apply([...history.current().features.map(f=>({type:'remove',id:f.id})),...model.features.map(feature=>({type:'put',feature}))]);
  selection=model.attachment;checkpoint();
  update('The Pipe trunnion tab\'s trunnion opened on its pipe'+(stored.saved?'':' (its starting example: nothing is saved there yet)')+'. '+(stored.case.pad.on&&!model.padDrawn?'Its pad reaches the side of the pipe and is not drawn; it stays on the tab and in the shell FE. ':'')+'Undo brings back the model before.');
  viewport?.fit();fitPending=true;
}
trunnionLink=mountTrunnionLink(q('#shoe-link'),{resultsBefore:q('.model-results__grid'),getDocument:()=>history.current(),openFromTab:openTrunnionFromTab});
// Roadmap 2.1: the Branch connection tab's branch on its run, the same way.
function openBranchFromTab(){
  const stored=storedBranchCase(),model=branchModel(stored.case);
  history.apply([...history.current().features.map(f=>({type:'remove',id:f.id})),...model.features.map(feature=>({type:'put',feature}))]);
  selection=model.attachment;checkpoint();
  update('The Branch connection tab\'s branch opened on its run'+(stored.saved?'':' (its starting example: nothing is saved there yet)')+'. '+(stored.case.pad.on&&!model.padDrawn?'Its pad reaches the side of the run, or is no wider than the hole, and is not drawn; it stays on the tab. ':'')+(Number(stored.case.design.angle)===90?'':'The drawing beside the 3D view shows it square to the run; the 3D view has its angle. ')+'The lengths are for the picture only: the tab asks for none. Undo brings back the model before.');
  viewport?.fit();fitPending=true;
}
branchLink=mountBranchLink(q('#trunnion-link'),{resultsBefore:q('.model-results__grid'),getDocument:()=>history.current(),openFromTab:openBranchFromTab});
// Roadmap 2.1: the lug selected on the WRC 537 tab on its shell, the same way.
function openLugFromTab(){
  const model=lugModel(storedVessel().vessel);
  history.apply([...history.current().features.map(f=>({type:'remove',id:f.id})),...model.features.map(feature=>({type:'put',feature}))]);
  selection=model.attachment;checkpoint();
  update(model.name+', a lug from the WRC 537 tab, opened on its shell. '+(model.lengthBlank?'The tab gives no shell length, so it is drawn as the shell FE takes it: 8·Rm, the lug half way. ':'')+(model.padOnTab?'Its pad is not drawn; it stays on the tab and in the shell FE. ':'')+'The lug\'s height is for the picture only. Undo brings back the model before.');
  viewport?.fit();fitPending=true;
}
lugLink=mountLugLink(q('#branch-link'),{resultsBefore:q('.model-results__grid'),getDocument:()=>history.current(),openFromTab:openLugFromTab});
function action(fn) {
  try { fn(); } catch (error) { status.textContent = error.message; }
}
edgeBox.addEventListener('change',()=>{
  const value=currentExact.get(selection),g=value?.mesh.edgeGroups?.find(e=>String(e.edgeId)===edgeBox.value);
  edgePick=g?{...g,key:value.key}:null;showEdges();
});
faceMode.addEventListener('change',()=>{if(faceMode.checked)edgeMode.checked=false;showFace(null);viewport?.select(selection);showEdges(true);});
edgeMode.addEventListener('change',()=>{if(edgeMode.checked)faceMode.checked=false;showFace(null);viewport?.select(selection);showEdges(true);});
opBox.addEventListener('change',()=>{rebuildFields(null);viewport?.showDraft([],displaySegments);});
const draftEngine=createEvaluator(operations);
function formFeature(){
  // A blank optional box stays out of the feature: Number('') would make it 0.
  const params=Object.fromEntries(fields[opBox.value].filter(([key,,,rule])=>!rule?.optional||form.elements.namedItem(key).value.trim()!=='').map(([key,,choices])=>[key,choices?form.elements.namedItem(key).value:Number(form.elements.namedItem(key).value)]));
  const inputs=referenceFields(opBox.value).map((_,i)=>form.elements.namedItem('ref'+i).value);
  return {id:idBox.value.trim(),op:opBox.value,params,inputs};
}
function showNote(text,state='info'){draftNote.textContent=text;draftNote.dataset.state=form.dataset.note=state;}
/** Captions of the required boxes that are still blank. */
function blankInputs(){
  return [...form.elements].filter(e=>e.required&&!String(e.value).trim()).map(e=>e===idBox?'Feature name':document.getElementById(e.id+'-caption')?.textContent??e.name);
}
/** While a size is typed: green shapes at the new size, with any gap it would leave. Nothing is saved before Apply. */
function previewPropertyEdit(){
  viewport?.showDraft([],displaySegments);showMarks();showNote('');
  if(!Object.hasOwn(fields,opBox.value))return;
  const blank=blankInputs();
  if(blank.length){showNote('INPUT_REQUIRED: '+blank.join(', ')+'.','required');return;}
  if(!q('#live-draft').checked||!form.checkValidity())return;
  try{
    if(!selection&&history.current().features.some(f=>f.id===idBox.value.trim()))throw Error('Feature name already exists');
    const changes=linkedFeatureChanges(history.current(),formFeature());if(!changes.length)return;
    const draft=transact(history.current(),changes),evaluated=draftEngine.evaluate(draft),ids=new Set(changes.map(c=>c.feature.id));
    const problems=[...evaluated.diagnostics].filter(([id])=>[...upstreamIds(draft.features,id)].some(up=>ids.has(up)));
    if(problems.length){showNote('Not possible: '+problems.map(([id,problem])=>id+': '+problem).join(' · '),'problem');return;}
    const at=attachmentContacts(draft,evaluated.values);
    const warnings=[...at].filter(([id])=>[...upstreamIds(draft.features,id)].some(up=>ids.has(up))).map(([id,contact])=>contactWarning(id,contact)).filter(Boolean);
    viewport?.showDraft(assemblyDrafts(draft,evaluated.values,ids),displaySegments);drawMarks(draft,evaluated.values,at,false);
    const green=q('#canvas').dataset.draftBodies!=='0';
    showNote([green?'Green: preview at the typed size, before trimming.':'',...warnings,'Not saved yet: press Apply feature to keep it, Esc to go back.'].filter(Boolean).join(' '),warnings.length?'problem':'info');
  }catch(error){showNote('Not possible: '+error.message,'problem');}
}
form.addEventListener('input',previewPropertyEdit);form.addEventListener('change',previewPropertyEdit);q('#live-draft').addEventListener('change',previewPropertyEdit);
form.addEventListener('invalid',()=>{const blank=blankInputs();if(blank.length)showNote('INPUT_REQUIRED: '+blank.join(', ')+'.','required');},true);
form.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();select(selection);}});
const viewLayout=q('#workspace-layout'),viewHeight=q('#canvas-height');
// Workspace: 3-D and drawing side by side (or one of them); the slider is the 3-D view's share of the width.
function resizeWorkspace(){const views=q('.model-views');views.dataset.layout=viewLayout.value;views.style.setProperty('--split',viewHeight.value+'%');}
// Help text, as in the WRC calculator: the intro and the longer hints show only when it is ticked.
q('#help-toggle').addEventListener('change',event=>root.classList.toggle('show-help',event.target.checked));
// Settings is a drop-down: a click outside it or Esc closes it.
const settingsMenu=q('#model-settings');
document.addEventListener('pointerdown',event=>{if(settingsMenu.open&&!settingsMenu.contains(event.target))settingsMenu.open=false;});
settingsMenu.addEventListener('keydown',event=>{if(event.key==='Escape'&&settingsMenu.open){settingsMenu.open=false;settingsMenu.querySelector('summary').focus();}});
viewLayout.addEventListener('change',resizeWorkspace);viewHeight.addEventListener('input',resizeWorkspace);resizeWorkspace();
form.addEventListener('submit',event=>{
  event.preventDefault();
  action(()=>{
    const id = idBox.value.trim();
    if (!selection && history.current().features.some(f=>f.id===id)) throw new Error('Feature name already exists');
    if (!Object.hasOwn(fields,opBox.value)) throw new Error('Select a supported operation to edit this feature');
    history.apply(linkedFeatureChanges(history.current(),formFeature()));
    selection = id;
    checkpoint();update('Feature saved');
  });
});
q('#new-feature').addEventListener('click',()=>select(null));
q('#delete-feature').addEventListener('click',()=>action(()=>{
  if (!selection) return;
  history.apply([{type:'remove',id:selection}]); selection=null; checkpoint();update('Feature deleted');
}));
q('#undo').addEventListener('click',()=>action(()=>{history.undo();checkpoint();update('Undo');}));
q('#redo').addEventListener('click',()=>action(()=>{history.redo();checkpoint();update('Redo');}));
q('#fit').addEventListener('click',()=>{viewport?.fit();fitPending=kernelStatus.dataset.state==='pending';});
q('#aligned-view').addEventListener('change',event=>viewport?.alignedView(event.target.value));
q('#projection-mode').addEventListener('change',event=>viewport?.projection(event.target.value));
const sectionAxis=q('#section-axis'),sectionOffset=q('#section-offset');
// An axis with no offset used to do nothing; cut at 0 so the choice always shows.
const updateSection=()=>{if(sectionAxis.value&&sectionOffset.value==='')sectionOffset.value='0';viewport?.section(sectionAxis.value,sectionOffset.value===''?NaN:Number(sectionOffset.value));};
sectionAxis.addEventListener('change',updateSection);sectionOffset.addEventListener('input',updateSection);
q('#face-workplane').addEventListener('click',()=>action(()=>{
  const exact=currentExact.get(selection),pick=currentNativeFace(selectedFace,exact?.key,exact?.mesh.faceGroups);
  const p=planarFrame(pick?.plane);select(null);opBox.value='place-in-frame';rebuildFields(null);
  for(const [key,value] of Object.entries(p))form.elements.namedItem(key).value=String(value);
  status.textContent='Plane taken from the picked face. Choose the body to place and enter a feature name. The plane does not follow the face later.';
}));
q('#box-face-attach').addEventListener('click',()=>action(()=>{
  const hostId=selection,exact=currentExact.get(hostId),pick=currentNativeFace(selectedFace,exact?.key,exact?.mesh.faceGroups);
  const role=boxRoleFromPlane(currentAnalytic.get(hostId),pick?.plane,Number(kernelSettings[0].value));
  select(null);opBox.value='place-on-box-face';rebuildFields(null);
  form.elements.namedItem('role').value=role;form.elements.namedItem('ref1').value=hostId;
  status.textContent='Box face '+role+': choose the body to place and enter the offsets. It follows the box.';
}));
q('#retry-kernel').addEventListener('click',()=>{kernel.restart();currentExact=new Map();renderBodies();requestKernel();});
const angleBox=kernelSettings[1];
/** The two settings say the same thing, so each follows the other: segments per full circle, and the angle of one segment. */
angleBox.addEventListener('change',()=>{
  const n=2*Math.round(Math.PI/Number(angleBox.value));
  if(angleBox.value&&angleBox.checkValidity()&&Number.isFinite(n))segments.value=displaySegments=Math.min(Number(segments.max),Math.max(Number(segments.min),n));
});
for(const input of kernelSettings) input.addEventListener('change',()=>{currentExact=new Map();renderBodies();requestKernel();});
showInputs.addEventListener('change',()=>renderBodies());
segments.addEventListener('change',()=>action(()=>{
  if (!segments.checkValidity() || !segments.value) { segments.value=displaySegments; throw new Error('Enter 8 to 128 segments'); }
  displaySegments=Number(segments.value);angleBox.value=(2*Math.PI/displaySegments).toFixed(4);
  currentExact=new Map();renderBodies();requestKernel();
}));
limit.addEventListener('change',()=>action(()=>{
  if (!limit.checkValidity() || !limit.value) { limit.value=historyCapacity; throw new Error('Enter a whole number of undo steps, 1 or more'); }
  historyCapacity=Number(limit.value);
  history=createHistory(history.current(),historyCapacity);
  update('Undo steps changed; the earlier undo steps are cleared');
}));
q('#export-engineering').addEventListener('click',()=>action(()=>{
  const model=history.current(),snapshot=engineeringSnapshot(model,engine.evaluate(model).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact);
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='local-stress-engineering.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}));
q('#save').addEventListener('click',()=>action(()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(history.current(),null,2)],{type:'application/json'}));
  const a=document.createElement('a'); a.href=url; a.download='local-stress-model.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}));
q('#open').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if (!file) return;
  try {
    const candidate=openExchange(await file.text());
    history=createHistory(candidate,historyCapacity); selection=null;
    engine.clear(); kernel.restart();kernelSignature=null; checkpoint();update('Model opened'); viewport?.fit(); fitPending=true;
  } catch(error) { status.textContent='Open failed: '+error.message; }
  event.target.value='';
});
// Sample models: one icon button each; loading one replaces the current model, as Open model does.
for (const sample of MODELLER_SAMPLES) {
  const button=document.createElement('button');
  button.type='button';button.dataset.sample=sample.id;button.title=sample.title+' (replaces the current model). '+sample.description;
  button.setAttribute('aria-label',sample.title);
  button.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">'+sample.icon+'</svg>';
  button.addEventListener('click',()=>{
    try {
      history=createHistory(createDocument(sampleFeatures(sample.id),0),historyCapacity); selection=null;
      engine.clear(); kernel.restart();kernelSignature=null; checkpoint();update(sample.title+' loaded'); viewport?.fit(); fitPending=true;
    } catch(error) { status.textContent='Sample failed: '+error.message; }
  });
  q('#sample-models').append(button);
}
q('#clear-recovery').addEventListener('click',()=>{try{clearRecovery(sessionStorage);recoveryReadable=true;recoveryStatus.textContent='Recovery cleared; next committed edit will save.';}catch(error){recoveryStatus.textContent=error.message;}});
recoveryEnabled.addEventListener('change',()=>{try{setRecoveryPreference(sessionStorage,recoveryEnabled.checked);if(recoveryEnabled.checked)checkpoint();else{clearRecovery(sessionStorage);recoveryReadable=true;recoveryStatus.textContent='Recovery disabled';}}catch(error){recoveryStatus.textContent=error.message;}});
q('#new-model').addEventListener('click',()=>{history=createHistory(createDocument([],0),historyCapacity);selection=null;engine.clear();kernel.restart();kernelSignature=null;checkpoint();update('New model');});
window.addEventListener('pagehide',event=>{ if (!event.persisted) {legacyFeView.cancel();cancelPhysicalShell();kernel.destroy();viewport?.destroy();} });
update('Load a sample, or press New feature to add a body. Tick Construction to see the parts a body is made from.');
// Batch 5b: arriving from the Pipe shoe tab's "Open in modeller" (modeller.html#pipe-shoe).
if(location.hash==='#pipe-shoe'){window.history.replaceState(null,'',location.pathname+location.search);action(openShoeFromTab);}
if(location.hash==='#pipe-trunnion'){window.history.replaceState(null,'',location.pathname+location.search);action(openTrunnionFromTab);}
if(location.hash==='#branch'){window.history.replaceState(null,'',location.pathname+location.search);action(openBranchFromTab);}
if(location.hash==='#wrc-lug'){window.history.replaceState(null,'',location.pathname+location.search);action(openLugFromTab);}
