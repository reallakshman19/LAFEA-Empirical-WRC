import {exchangeReport} from './external-exchange.js';
import {PROJECT_MAX_BYTES,readProject,restoreProjectWrc,validProjectSettings,writeProject} from './project-file.js';
import {mountClashInspector} from './clash-ui.js';
import {mountGeometryHealth} from './health-ui.js';
import {assemblyLinks,assemblyMembers,hostCutTip,linkedFeatureChanges,nativeRoot} from './assembly-links.js';
import {assemblyDrafts} from './assembly-preview.js';
import {copyRoundAssembly} from './assembly-copy.js';
import {mountVesselDrawing} from './vessel-drawing.js';
import {mountStressViewer} from './wrc-stress-viewer.js';
import {mountWorkspace} from './workspace-view.js';
import {mountAttachmentEditor} from './attachment-edit-ui.js';
import {createAttachmentNativeCheck} from './attachment-native-check.js';
import {inspectSelection,renderInspector} from './selection-inspector.js';
import {modellerWrcCase,modellerWrcVessel} from './wrc-case-export.js';
import {mountWrcComparison} from './wrc-case-comparison.js';
import {mountWrcGuide} from './wrc-guide.js';
import {wrcCaseBases,reconcileCaseVersions} from './wrc-case-identity.js';
import {wrcApplicability,checkWrcLimits} from './wrc-applicability.js';
import {renderWrcRoute,appendWrcLimitCheck} from './wrc-applicability-ui.js';
import {attachmentEditDescriptor} from './attachment-edit-plan.js';
import {CASE_SCHEMA} from '../wrc/vessel-model.js';
import {leaveModellerCase,cancelModellerCase} from '../project/modeller-handoff.js';
import {mountParameters,parameterRows} from './parameter-manager.js';
import {reportWrcRows} from './model-report.js';
import {mountModelReport} from './model-report-ui.js';
import {mountEngineeringTemplate} from './engineering-template.js';
import {mountGuidedModel} from './guided-model.js';
import {makeGeometryTemplate,openGeometryTemplate} from './geometry-template.js';
import {mountModelComparison} from './model-comparison.js';
import {downloadResultsCsv} from './results-csv.js';
import {mountPointMeasurement} from './measure-points.js';
import '../theme.css';
import './modeller.css';
import { createDocument, createEvaluator, createHistory, transact } from './document.js';
import { failedUpstream, geometryFailedNote } from './geometry-status.js';
import { MODELLER_SAMPLES, sampleFeatures } from './samples.js';
import { operations } from './analytic-operations.js';
import { mountViewport } from './viewport.js';
import {bodyColours} from './view-style.js';
import {mountViewControls} from './view-controls.js';
import {currentNativeFace} from './face-picking.js';
import {currentEdge} from './edge-picking.js';
import {mountProfileEditor} from './profile-editor.js';
import {mountCurvedProfileEditor} from './curved-profile-editor.js';
import {featureIndex,filterFeatures,featureConnections,featurePage,branchRemoval} from './feature-navigation.js';
import {renderRadialConnectionChecks} from './radial-connection-ui.js';
import {currentSessionRegions} from './region-face-ownership.js';
import {currentRegionEvidence,interfaceEvidence} from './interface-evidence.js';
import {mountAssemblyEditor} from './assembly-editor.js';
import {mountMaterialCopies,mountMaterialsTool} from './material-copy-ui.js';
import {materialDefinition} from './material-reference.js';
import {engineeringSnapshot} from './engineering-ownership.js';
import {mountMeshPreparation} from './mesh-preparation-ui.js';
import {mountMeshHandoff} from './mesh-handoff-ui.js';
import {planarFrame} from './planar-face-frame.js';
import {boxRoleFromPlane} from './box-face-frame.js';
import { createKernelClient } from './kernel-client.js';
import {kernelPlan,solidOperationNames,visibleBodies} from './solid-operations.js';
import {fields,labels,referenceFields} from './operation-fields.js';
import {regionPlan} from './engineering-regions.js';
import {localLoadPlan} from './local-loads.js';
import {wrcScreenPlan} from './wrc-screen.js';
import {createLegacyFeView} from './legacy-fe-view.js';
import {renderPhysicalShells,cancelPhysicalShell} from './physical-shell-plan.js';
import {elbowClockPositions,elbowClockPosition,isElbowSurfaceHost} from './surface-frame.js';
import {loadRecovery,saveRecovery,clearRecovery,recoveryPreference,setRecoveryPreference} from './recovery.js';

const root = document.querySelector('#modeller');
const q = selector => root.querySelector(selector);
const form = q('form');
const idBox = q('#feature-id'), opBox = q('#operation'), fieldsBox = q('#fields');
const tree = q('#features'), status = q('#model-status'), summary = q('#model-summary');
const segments = q('#segments'), limit = q('#history-limit');
const legacyFeView=createLegacyFeView(summary,q('#analysis-run-controls'));
let historyCapacity = Number(limit.value), displaySegments = Number(segments.value);
const recoveryStatus=q('#recovery-status'), recoveryEnabled=q('#recover-edits');
let initial=createDocument([],0), recoveryReadable=true;
try {recoveryEnabled.checked=recoveryPreference(sessionStorage,recoveryEnabled.checked);const saved=recoveryEnabled.checked?loadRecovery(sessionStorage):null;if(saved){initial=saved;recoveryStatus.textContent='Recovered revision '+saved.revision;}}catch(error){recoveryReadable=false;recoveryStatus.textContent='Recovery unavailable: '+error.message+'. Use Clear recovery to replace the record.';}
let history = createHistory(initial,historyCapacity);
function checkpoint(){
  if(!recoveryEnabled.checked||!recoveryReadable)return;
  try {
    const source=history.current();
    if(recoveredResultSource!==source){sessionStorage.removeItem(wrcRecoveryKey);recoveredResultSource=null;}
    saveRecovery(sessionStorage,source);recoveryStatus.textContent='Tab recovery saved: revision '+source.revision;
  }
  catch(error){recoveryStatus.textContent='Recovery save failed: '+error.message+'; download JSON to keep changes.';}
}
let selection = null, selectedFace=null;
let vesselDrawing,advisoryOwner=null,advisoryIds=[];
const selectedFeatureLabel=q("#canvas-feature-context");
const canvas=q('#canvas'),canvasContext=q('#canvas-context');
function ensure3D(){if(!['three','split'].includes(q('.model-views').dataset.layout))workspace.setLayout('split');}
function showContext(owner,ids,text,reveal=false){
  if(!text&&advisoryOwner!==owner||text&&!reveal&&advisoryOwner&&advisoryOwner!==owner)return;
  if(reveal)ensure3D();
  if(owner!=='assembly'&&advisoryOwner==='assembly')viewport?.showDraft([],displaySegments);
  advisoryOwner=text?owner:null;advisoryIds=text?ids:[];canvasContext.textContent=text;
  reflectAdvisory();
  showEdges();
}
function reflectAdvisory(){
  const visible=Boolean(advisoryOwner)&&root.dataset.activeWorkflow!=='results';canvasContext.hidden=!visible;
  viewport?.setAdvisory(visible?[...new Set(advisoryIds.filter(Boolean).map(id=>displayBody(id)).filter(Boolean))]:[]);
}
function displayBody(id){
  if(!id)return null;
  const drawn=viewport?.drawnIds()??[],visible=id=>drawn.includes(id)&&!hiddenBodies.has(id);
  if(visible(id))return id;
  const features=history.current().features;
  for(const link of assemblyLinks(features)){
    if(assemblyMembers(link).includes(id))return [link.world?.id,link.trim.id].find(visible)??null;
    if([link.host.id,link.hostSection?.id,link.hostPath?.id].includes(id)){
      let tip;try{tip=hostCutTip(features,link.host.id);}catch{/* An ambiguous host cut is not a selection target. */}
      return [tip,link.host.id].find(visible)??null;
    }
  }
  const parents=features.filter(feature=>feature.op==='sweep-annulus'&&feature.inputs.includes(id)&&visible(feature.id));
  return parents.length===1?parents[0].id:null;
}
function constructionSelection(id,body){
  if(!body)return null;
  const features=history.current().features,source=features.find(f=>f.id===id);
  const kind=source?.op==='annulus'?'section':['line-path','arc-path'].includes(source?.op)?'path':null;
  if(!kind)return null;
  const byId=new Map(features.map(feature=>[feature.id,feature])),owner=byId.get(nativeRoot(byId,body));
  const value=owner?.op==='sweep-annulus'&&owner.inputs.includes(id)?currentAnalytic.get(owner.id):null;
  return value?.kind==='annular-sweep'?{kind,value}:null;
}
function pickingBody(){return displayBody(selection);}
function reflectSelection(){const id=displayBody(selection);viewport?.select(id,id===selection?selectedFace:null);canvas.dataset.selectedFeature=selection??'';
 const reviewing=root.dataset.activeWorkflow==='results';
 const guide=reviewing?null:constructionSelection(selection,id);viewport?.showConstructionGuide(guide?.kind,guide?.value);
 selectedFeatureLabel.hidden=reviewing||!selection;selectedFeatureLabel.textContent=selection?(guide?.kind==='section'?'Section profile: ':guide?.kind==='path'?'Sweep path: ':'Selected feature: ')+selection+(id?'':' · No visible 3D body'):'';
 q('#selection-view-note').textContent=selection&&!id?'No visible 3D body for this feature. Show construction bodies or select a visible body.':'';
 updateViewActions();}
const faceMode=q('#pick-native-face'),faceInfo=q('#native-face-info');
const edgeBox=q('#native-edge'),edgeInfo=q('#native-edge-info'),edgeMode=q('#pick-native-edges'),edgeTolerance=q('#edge-pick-tolerance');
let edgePick=null;
function showEdges(reset=false){
  const body=pickingBody(),value=currentExact.get(body),groups=value?.mesh.edgeGroups??[];
  edgeBox.disabled=!groups.length;
  edgePick=reset?null:currentEdge(edgePick,value?.key,groups);
  edgeBox.replaceChildren(new Option('Select edge',''));
  for(const g of groups)edgeBox.add(new Option(g.type+' · '+g.length.toLocaleString('en-US',{maximumFractionDigits:3})+' mm · #'+g.edgeId,String(g.edgeId)));
  edgeBox.value=edgePick?String(edgePick.edgeId):'';
  edgeInfo.dataset.state=edgePick?'selected':'none';
  delete edgeInfo.dataset.length;
  if(edgePick)edgeInfo.dataset.length=String(edgePick.length);
  edgeInfo.textContent=edgePick?body+' · '+edgePick.type+' · '+edgePick.length+' mm (current native edge)':value?.mesh.edgeWarning||'No native edge selected.';
  viewport?.highlightEdge(body,edgePick);
}
function showFace(pick){
  selectedFace=pick;
  faceInfo.dataset.state=pick?'selected':'none';
  for(const key of ['feature','faceId','meshKey','area','surface'])delete faceInfo.dataset[key];
  if(pick){Object.assign(faceInfo.dataset,{feature:selection,faceId:String(pick.faceId),meshKey:pick.key,area:String(pick.area),surface:pick.type});faceInfo.textContent=selection+' · '+pick.type+' · '+pick.area.toLocaleString('en-US',{maximumFractionDigits:3})+' mm² (native face; current geometry only)';}
  else faceInfo.textContent=faceMode.checked?(currentExact.get(selection)?.mesh.faceWarning||'Click a face on current exact geometry.'):'No native face selected.';
}
const engine = createEvaluator(operations);
const kernelStatus=q('#kernel-status'), kernelVolumes=q('#kernel-volumes'), regionStatus=q('#region-status');
let regionRequests=[],regionEvidence=null,clashInspector,geometryHealth;
function renderConnections(){
  renderRadialConnectionChecks(q('#radial-connection-checks'),history.current(),currentAnalytic,regionEvidence?.signature===kernelSignature?currentExact:null);
  const host=q('#connection-status');host.replaceChildren();
  for(const c of interfaceEvidence(history.current(),currentAnalytic,currentRegionEvidence(regionEvidence,kernelSignature))){
    const row=document.createElement('p');row.dataset.connection=c.id;row.dataset.wall=c.hostWall;
    row.textContent=c.id+': '+c.intent+' · '+c.hostWall+' · contact '+(c.contact?.state??'pending')+' · bore '+c.bore.map(b=>b.id+': '+b.state).join(', ')+' · pads '+c.pads.map(p=>p.id+': '+p.state).join(', ')+' · structural coupling not verified. '+c.warnings.join(' · ');host.append(row);
  }
}
function renderRegions(resolved=[]){
  const map=new Map(resolved);regionStatus.replaceChildren();
  for(const request of regionRequests){
    const info=map.get(request.id),p=document.createElement('p');p.dataset.region=request.id;p.dataset.state=info?.state??'pending';
    if(info?.state==='resolved'||info?.state==='footprint'||info?.state==='candidate')p.dataset.area=String(info.area);
    if(['bore-inspection','pad-inspection'].includes(request.kind)){
      if(info?.measurements)p.dataset.measurements=JSON.stringify(info.measurements);
      p.textContent=request.id+': '+(info?.reason??'Pending current kernel')+(info?.measurements?' · '+Object.entries(info.measurements).map(([k,v])=>k+' '+v.toPrecision(5)+(k==='contactArea'?' mm²':' mm³')).join(' · '):'');
    }else if(request.kind==='weld-interface'){
      if(Number.isFinite(info?.traceLength))p.dataset.traceLength=String(info.traceLength);
      p.textContent=request.id+' ('+request.intent+' '+request.weldType+', size '+request.size+' mm): '+(Number.isFinite(info?.traceLength)?'Contact '+info.area.toFixed(3)+' mm² · '+(info.traceKind==='boundary-total'?'boundary trace ':'outer trace ')+info.traceLength.toFixed(3)+' mm · ':'')+(info?.reason??'Pending current kernel');
    }else p.textContent=request.id+' ('+request.role+'): '+(info?.state==='resolved'?info.faceCount+' current face(s), '+info.area.toFixed(3)+' mm²':info?.reason??'Pending current kernel');
    regionStatus.append(p);
  }
}
const kernelSettings=['kernel-tolerance','kernel-angle','kernel-volume-tolerance'].map(id=>q('#'+id));
let currentAnalytic=new Map(), currentExact=new Map(), plan=[], fitPending=false,kernelSignature=null;
// Bodies that failed to rebuild are shown faded from their last good build of this same model (history).
let lastGood={history:null,bodies:new Map()},staleBodies=new Map(),failedGeometry=new Set();
let kernelFailures=new Map(),analyticDiagnostics=new Map(),hiddenBodies=new Set(),visibilityHistory=null;
const showInputs=q('#show-inputs');
const meshPreparation=mountMeshPreparation(document,{getHealth:()=>geometryHealth?.receipt(),applyIntent:feature=>{
  history.apply([{type:'put',feature}]);checkpoint();update('Mesh intent saved');
},getDocument:()=>history.current(),getBodyIds:scope=>scope==='selected'?(plan.some(([id])=>id===selection)?[selection]:[]):[...visibleBodies(plan,false)],submit:request=>requestKernel(request),getSnapshot:source=>engineeringSnapshot(source,engine.evaluate(source).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact)});
const meshHandoff=mountMeshHandoff(document,{prepareShellJob:(job,bodyIds)=>meshPreparation.prepareShellJob(job,bodyIds),getDocument:()=>history.current(),getSnapshot:source=>engineeringSnapshot(source,engine.evaluate(source).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact),onOverlay:(bundle,region)=>viewport?.showReturnedMesh(bundle,region),getEvidence:(source,spatial)=>({revision:source.revision,sourceBinding:JSON.stringify(source),bodies:regionEvidence?.signature===kernelSignature?[...currentExact].map(([id,b])=>({id,volumeMm3:b.volume,centroidMm:b.centroid,...(spatial?{surface:{vertices:b.mesh.vertices,triangles:b.mesh.triangles}}:{})})):[],regions:engineeringSnapshot(source,engine.evaluate(source).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact).regionOwnership})});
function renderBodies(){
  const ids=visibleBodies(plan,showInputs.checked);
  if(selectedFace&&(!ids.has(selection)||!currentNativeFace(selectedFace,currentExact.get(selection)?.key,currentExact.get(selection)?.mesh.faceGroups)))showFace(null);
  const preview=new Map(currentAnalytic);
  for(const [id,value] of currentExact)preview.set(id,value);
  for(const [id,value] of staleBodies)if(!currentExact.has(id))preview.set(id,value);
  if(visibilityHistory!==history){visibilityHistory=history;hiddenBodies.clear();}
  const colours=bodyColours(history.current().features.filter(f=>solidOperationNames.includes(f.op)).map(f=>f.id));
  viewport?.setHidden(hiddenBodies);viewport?.sync(new Map([...preview].filter(([id])=>ids.has(id))),displaySegments,colours);measurement?.refresh();
  reflectSelection();showEdges();
}
function acceptKernelResult(result,timing,source='fresh-request'){
  kernelStatus.dataset.source=source;
  kernelVolumes.replaceChildren();
  const exact=new Map(result.results);
  currentExact=exact;
  if(lastGood.history!==history)lastGood={history,bodies:new Map()};
  for(const [id,value] of exact)lastGood.bodies.set(id,value);
  kernelFailures=new Map(result.diagnostics.filter(([id])=>!exact.has(id)));failedGeometry=new Set(kernelFailures.keys());
  staleBodies=new Map([...failedGeometry].filter(id=>lastGood.bodies.has(id)).map(id=>{const v=lastGood.bodies.get(id);return [id,{...v,stale:true,key:v.key+':stale'}];}));
  markWrcGeometry();stressViewer.refresh();refreshWrcGuide();
  if(screenStore.failures.size&&recoveredResultSource===history.current())checkpointWrc(history.current(),stressViewer.selectedCase());
  const regions=currentSessionRegions(result.regions,exact);
  regionEvidence={signature:kernelSignature,regions};renderRegions(regions);renderConnections();
  meshPreparation.accept(result.preparation);clashInspector?.accept(result.clashes);geometryHealth?.accept(result.geometryHealth);meshPreparation.refreshHandoff();
  for (const [id,value] of exact) {
    const p=document.createElement('p');
    p.dataset.kernelFeature=id;
    p.dataset.volume=String(value.volume);
    p.dataset.centroid=JSON.stringify(value.centroid);
    p.textContent=id+': '+value.volume.toLocaleString('en-US',{maximumFractionDigits:3})+' mm³ (OCCT)';
    kernelVolumes.append(p);
  }
  try {renderBodies();renderFeatureTree();if(fitPending)viewport?.fit();fitPending=false;}
  catch(error){kernelStatus.dataset.state='warning';kernelStatus.textContent='Display error: '+error.message;finishProjectWrc(true);return;}
  kernelStatus.textContent=['OCCT: '+result.constructed+' constructed · '+result.reused+' reused'+(Number.isFinite(timing?.roundTripMs)?' · worker round trip '+timing.roundTripMs.toFixed(1)+' ms':''),...result.diagnostics.map(([id,message])=>id+': '+message),...(staleBodies.size?['Faded orange: the last good shape of '+[...staleBodies.keys()].join(', ')+'; it was not rebuilt.']:[]),result.diagnostics.length?'Unresolved or discrepant geometry is not kernel-verified.':'Kernel mass properties available; topology and engineering connectivity not yet validated.'].join('\n');
  kernelStatus.dataset.state=result.diagnostics.length?'warning':'ready';
  finishProjectWrc(true);
}
function rejectKernelResult(message){clashInspector?.error(message);geometryHealth?.invalidate('Geometry check unavailable: '+message);meshPreparation.cancel('Geometry preparation failed: '+message);regionEvidence=null;renderConnections();renderRegions(regionRequests.map(r=>[r.id,{state:'unresolved',reason:'Kernel unavailable'}]));kernelStatus.dataset.state='warning';kernelStatus.textContent='OCCT unavailable: '+message+'. Analytic preview remains editable; retry or change geometry.';finishProjectWrc(false);}
let kernel=createKernelClient(acceptKernelResult,rejectKernelResult);
const nativeWorkSignature=(solids,regions,settings)=>JSON.stringify([solids,regions,settings]);
function requestKernel(preparation,clashes,health,promoted){
  if(!health)geometryHealth?.interrupted();
  if(!clashes)clashInspector?.invalidate();
  if(!preparation&&!health){meshPreparation.cancel();meshHandoff.cancel();}
  kernelSignature=nativeWorkSignature(plan,regionRequests,kernelSettings.map(input=>input.value));
  delete kernelStatus.dataset.source;
  kernelVolumes.replaceChildren();failedGeometry=new Set();kernelFailures.clear();
  regionEvidence=null;renderRegions();renderConnections();
  const solids=plan;
  if(!solids.length){kernel.restart();meshPreparation.cancel('No native geometry available.');kernelStatus.dataset.state='idle';kernelStatus.textContent='No solids to construct.';finishProjectWrc(false);return;}
  if(kernelSettings.some(input=>!input.value||!input.checkValidity())){kernel.restart();meshPreparation.cancel('Correct kernel settings before native export.');kernelStatus.dataset.state='warning';kernelStatus.textContent='Correct kernel settings; analytic preview remains editable.';finishProjectWrc(false);return;}
  if(promoted?.signature===kernelSignature&&!promoted.receipt.data.diagnostics.length){
    const next=attachmentNativeCheck.take(promoted.receipt,kernel);
    if(next){
      next.setHandlers(acceptKernelResult,rejectKernelResult);kernel=next;
      acceptKernelResult(promoted.receipt.data,promoted.receipt.timing,'validated-edit');return;
    }
  }
  const [tolerance,angularTolerance,volumeTolerance]=kernelSettings.map(input=>Number(input.value));
  kernelStatus.dataset.state='pending';kernelStatus.textContent='Constructing exact BRep in worker; showing analytic preview.';
  kernel.submit({solids,regions:regionRequests,tolerance,angularTolerance,volumeTolerance,...(preparation?{preparation}:{}),...(clashes?{clashes}:{}),...(health?{health}:{})});
}
let viewport,measurement;
let graphicsError = '';
try {
  viewport = mountViewport(q('#canvas'),(id,pick,edge) => {select(id,faceMode.checked?pick:null,false);if(edge){edgePick=edge;showEdges();}},()=>edgeMode.checked&&edgeTolerance.checkValidity()&&edgeTolerance.value!==''?Number(edgeTolerance.value):null,()=>measurement?.enabled()??false,(id,key,position)=>measurement?.pick(id,key,position));
} catch (error) {
  graphicsError = 'WebGL unavailable: '+error.message+'. Geometry editing and saving remain available.';
}
if(viewport)mountViewControls(canvas,viewport,()=>history.current().revision);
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
let draftMaterialCopies={};
function rebuildFields(feature) {
  fieldsBox.replaceChildren();
  for (const [key,label,choices,optional] of fields[opBox.value] ?? []) {
    const input = document.createElement(Array.isArray(choices)?'select':choices==='text'?'textarea':'input');
    if(Array.isArray(choices)){input.add(new Option('Select',''));for(const choice of choices)input.add(new Option(choice,choice));}
    else if(choices!=='text'){input.type = 'number'; input.step = 'any';}
    input.required = !optional; input.name = key;
    if (feature && key in feature.params) input.value = feature.params[key];
    field(label,input);
  }
  for (const [index,[label,allowed]] of referenceFields(opBox.value).entries()) {
    const input = document.createElement('select');
    input.name = 'ref'+index; input.required = true;
    input.add(new Option('Select feature',''));
    for (const candidate of history.current().features) {
      if (candidate.id!==selection && allowed.includes(candidate.op)) {
        const m=opBox.value==='material-assignment'&&index===1?currentAnalytic.get(candidate.id):null;
        input.add(new Option(m?.kind==='material-definition'?m.grade+' ('+candidate.id+')':candidate.id,candidate.id));
      }
    }
    if (feature) input.value = feature.inputs[index];
    field(label,input);
  }
  draftMaterialCopies=mountMaterialCopies(form,fieldsBox,feature,opBox.value,history.current(),currentAnalytic);
  if(opBox.value==='place-on-surface')bindElbowClock();
  if(['polygon-extrude','polygon-revolve','dimensioned-extrude'].includes(opBox.value))mountProfileEditor(fieldsBox,form.elements.namedItem('points'));
  if(opBox.value==='curved-profile-extrude')mountCurvedProfileEditor(fieldsBox,form.elements.namedItem('segments'));
}
function select(id,pick=null,expert=null) {
  viewport?.showDraft([],displaySegments);q('#draft-note').textContent='';
  const feature = history.current().features.find(f=>f.id===id);
  const changed=selection!==(feature?.id??null);
  if(changed&&advisoryOwner==='assembly')showContext('assembly',[],'');
  selection = feature?.id ?? null;
  meshPreparation.refreshHandoff();
  idBox.value = feature?.id ?? '';
  idBox.readOnly = Boolean(feature);
  if (feature) {
    if (!Object.hasOwn(fields,feature.op) && !Array.from(opBox.options).some(option=>option.value===feature.op)) {
      opBox.add(new Option('Unsupported: '+feature.op,feature.op));
    }
    opBox.value = feature.op;
  }
  rebuildFields(feature);
  const raw=q('#raw-feature-editor');
  if(expert!==null||changed)raw.open=expert===true;
  if(expert&&q('#properties-toggle').getAttribute('aria-expanded')==='false')q('#properties-toggle').click();
  if(!feature&&expert===null)raw.open=false;
  renderInspector(q('#selection-inspector'),inspectSelection(history.current().features,selection,currentAnalytic),feature,labels[feature?.op]??feature?.op,item=>{
    if(item.selectId)select(item.selectId,null,false);
    workspace.setLayout('engineering');vesselDrawing?.focusInputs();
  },id=>action(()=>attachmentEditor.open(id)));
  for (const button of tree.querySelectorAll('button[data-feature]')) button.setAttribute('aria-pressed',String(button.dataset.feature===selection));
  const exact=currentExact.get(selection);
  showFace(currentNativeFace(pick,exact?.key,exact?.mesh.faceGroups));
  reflectSelection();
  showEdges(true);renderRelations();vesselDrawing?.refresh();
}
let screenEpoch=0,screenStore={source:null,entries:new Map()},scheduledDrawingEpoch=null;
function refreshScreenDrawing(epoch){
  if(scheduledDrawingEpoch===epoch)return;scheduledDrawingEpoch=epoch;
  requestAnimationFrame(()=>{if(scheduledDrawingEpoch===epoch)scheduledDrawingEpoch=null;if(epoch===screenEpoch)vesselDrawing?.refreshResults();});
}
/** A WRC screen whose geometry failed to build says so: its numbers come from the entered sizes only. */
function markWrcGeometry(){
  const features=history.current().features;
  for(const row of summary.querySelectorAll('[data-wrc-screen]')){
    row.querySelector('.geometry-note')?.remove();
    const plan=screenStore.plans?.get(row.dataset.wrcScreen);
    const bad=[...new Set([...failedUpstream(features,row.dataset.wrcScreen,failedGeometry),...failedUpstream(features,plan?.padId,failedGeometry)])];
    if(bad.length)screenStore.failures?.set(row.dataset.wrcScreen,geometryFailedNote(bad).trim());
    else screenStore.failures?.delete(row.dataset.wrcScreen);
    row.dataset.geometry=bad.length?'failed':'built';
    if(bad.length){const note=document.createElement('strong');note.className='geometry-note';note.textContent=geometryFailedNote(bad);row.prepend(note);}
  }
}
const wrcRecoveryKey='lafea.local-stress.returned-wrc.v1';
const modelTitle=document.title;
const returnedWrc=new Map(),latestLaunch=new Map(),returnChannels=new Map();
let caseVersions=new Map(),modelEpoch=0,openingProject=null,openRequest=0;
let wrcGuide=null,wrcComparison=null,guidedCase=null,guidedTransfer=null;
function releaseReturn(id){const item=returnChannels.get(id);if(item){clearTimeout(item.timer);item.channel.close();returnChannels.delete(id);}}
const attachmentNativeCheck=createAttachmentNativeCheck();
function replaceModelHistory(model){
  attachmentNativeCheck.reset();
  returnedWrc.clear();latestLaunch.clear();caseVersions=new Map();modelEpoch++;
  guidedCase=null;guidedTransfer=null;
  openingProject=null;
  history=createHistory(model,historyCapacity);
}
let restoredWrcCase=null,recoveredResultSource=null;
const validWrcResult=result=>result?.ok&&Number.isFinite(result.governing?.stressIntensity)&&
  Array.isArray(result.locations)&&result.locations.length>0&&result.locations.every(loc=>Array.isArray(loc.result?.rows));
if(recoveryEnabled.checked&&recoveryReadable){
  try{
    const saved=JSON.parse(sessionStorage.getItem(wrcRecoveryKey));
    if(saved?.model===JSON.stringify(initial)&&Array.isArray(saved.entries)&&validProjectSettings(saved.settings)){
      kernelSettings.forEach((input,i)=>{input.value=saved.settings[i];});
      for(const [id,result,fe,revision,basis] of saved.entries)if(validWrcResult(result)&&typeof basis==='string')
        returnedWrc.set(id,{revision,result,fe,recovered:true,basis});
      restoredWrcCase=returnedWrc.has(saved.selected)?saved.selected:null;
      if(restoredWrcCase)recoveredResultSource=initial;
    }
  }catch{/* Keep model recovery independent of result recovery. */}
}
function checkpointWrc(source,selected){
  if(!recoveryEnabled.checked||!recoveryReadable)return false;
  try{
    if(JSON.stringify(loadRecovery(sessionStorage))!==JSON.stringify(source))return false;
    const entries=[...returnedWrc].filter(([id,entry])=>entry.version===caseVersions.get(id)&&screenStore.entries.has(id)&&!screenStore.failures?.has(id)).map(([id,entry])=>[id,entry.result,entry.fe,entry.revision,entry.version.basis]);
    if(!entries.length){sessionStorage.removeItem(wrcRecoveryKey);recoveredResultSource=null;return false;}
    sessionStorage.setItem(wrcRecoveryKey,JSON.stringify({model:JSON.stringify(source),settings:kernelSettings.map(input=>input.value),entries,selected:entries.some(([id])=>id===selected)?selected:entries[0]?.[0]}));
    recoveredResultSource=source;
    return true;
  }catch{return false;}
}
const sendCases=q('#wrc-send-cases'),limitChecks=new WeakMap();
function openMeshPreparation(){
 workspace.selectWorkflow('analysis');
 const panel=q('#mesh-preparation');panel.open=true;panel.querySelector('summary').focus();
}
const analysisLauncher=q('#solver-tools');
q('#model-analysis-launcher').addEventListener('click',()=>analysisLauncher.showModal());
q('#model-analysis-close').addEventListener('click',()=>analysisLauncher.close());
q('#model-open-wrc-cases').addEventListener('click',()=>{
 analysisLauncher.close();
 workspace.selectWorkflow('input');
 q('#model-wrc-cases-heading').focus();
});
q('#model-open-shell-fe').addEventListener('click',()=>{
 analysisLauncher.close();
 workspace.selectWorkflow('analysis');
 const panel=q('#model-shell-fe-tools');panel.open=true;panel.querySelector('summary').focus();
});
function editCaseFeature(id){
 workspace.selectWorkflow('input');select(id,null,true);idBox.focus();
}
function openWrc(packet,source,plans){
  const id=globalThis.crypto.randomUUID();
  const channel=new BroadcastChannel('lafea-wrc-return:'+id),openedEpoch=modelEpoch;
  const versions=new Map(plans.map(p=>[p.id,caseVersions.get(p.id)]));
  try{
    const url=leaveModellerCase(localStorage,id,packet),tab=window.open(url,'_blank');
    if(!tab)throw Error('Allow pop-ups or use Export case JSON.');
    tab.opener=null;
    if(returnChannels.size>=20)releaseReturn(returnChannels.keys().next().value);
    returnChannels.set(id,{channel,timer:setTimeout(()=>releaseReturn(id),30*60*1000)});
    for(const p of plans)latestLaunch.set(p.id,id);
    if(plans.length===1){guidedCase=plans[0].id;guidedTransfer={id:guidedCase,version:versions.get(guidedCase)};refreshWrcGuide();}
    const tabLabel=modelTitle+' • '+id.slice(0,8);
    document.title=tabLabel;
    channel.onmessage=({data})=>{
      if(data?.kind!=='wrc-result')return;
      const plan=plans.find(p=>p.id===data.source?.screenId&&p.load===data.source?.loadId);
      const reply=message=>channel.postMessage({kind:'receipt',message});
      if(!plan||data.source.sourceRevision!==source.revision||!validWrcResult(data.result))return reply('Could not match the returned result to its model case.');
      const current=history.current(),version=caseVersions.get(plan.id);
      if(openedEpoch!==modelEpoch||!version||versions.get(plan.id)!==version||
         failedUpstream(current.features,plan.id,failedGeometry).length||
         failedUpstream(current.features,screenStore.plans.get(plan.id)?.padId,failedGeometry).length)
        return reply('Model changed or geometry is unavailable. Resend from the model before using this result.');
      if(latestLaunch.get(plan.id)!==id)return reply('A newer calculator tab was opened for this case. Return the result from that tab.');
      returnedWrc.set(plan.id,{revision:source.revision,version,result:data.result,fe:data.fe??null});
      guidedCase=plan.id;guidedTransfer=null;
      const link=assemblyLinks(current.features).find(item=>item.trim.id===plan.attachment);
      const padEdge=data.result.governing.locationId==='PAD_EDGE';
      select((padEdge?link?.pad?.id:null)??plan.attachment,null,false);
      renderWrcScreens([...screenStore.plans.values()]);
      workspace.selectWorkflow('results');
      ensure3D();stressViewer.refresh(plan.id,true,true);refreshWrcGuide();
      const displayed=screenStore.entries.get(plan.id);
      if(!displayed)return reply('The modeller could not display this result. Resend from the current model.');
      const recoverable=checkpointWrc(current,plan.id);
      channel.postMessage({kind:'receipt',accepted:true,tabLabel,message:
        'Result received: '+(screenStore.plans.get(plan.id)?.caseName||plan.id)+' · '+data.result.governing.stressIntensity.toFixed(2)+' MPa.'+
        (recoverable?' Use Save project for a durable WRC result file.':' Use Save project before closing; this result is not recoverable after refresh.')});
    };
    return '';
  }catch(error){channel.close();try{cancelModellerCase(localStorage,id);}catch{/* storage unavailable */}status.textContent=error.message;return error.message;}
}
function sendWrcScreen(id){
  const {source,plans}=screenStore;
  const plan=plans?.get(id);
  if(source!==history.current()||plan?.state!=='ready')return 'This case is no longer ready. Check the current model inputs.';
  if(failedUpstream(source.features,id,failedGeometry).length||failedUpstream(source.features,plan.padId,failedGeometry).length)return 'Resolve failed geometry before sending this case.';
  try{return openWrc(modellerWrcCase({...plan,sourceRevision:source.revision},CASE_SCHEMA),source,[plan]);}
  catch(error){return error.message;}
}
function renderWrcScreens(screens){
  const epoch=++screenEpoch,source=history.current();screenStore={source,entries:new Map(),plans:new Map(screens.map(p=>[p.id,p])),failures:new Map(),stale:new Map()};
  caseVersions=reconcileCaseVersions(caseVersions,wrcCaseBases(source,screens,kernelSettings.map(input=>input.value)));
  for(const [id,entry] of returnedWrc){
    if(!screenStore.plans.has(id)&&!source.features.some(f=>f.id===id)){returnedWrc.delete(id);latestLaunch.delete(id);}
    else if(entry.recovered){
      const version=caseVersions.get(id);
      if(entry.basis==null||entry.basis===version?.basis)entry.version=version;
      delete entry.recovered;delete entry.basis;
    }
  }
  sendCases.replaceChildren();
  for(const row of summary.querySelectorAll('[data-wrc-screen],.wrc-return-hint'))row.remove();
  const applicability=wrcApplicability(source,currentAnalytic,screens,analyticDiagnostics);
  if(!applicability.size){sendCases.textContent='Create or open an attachment to see its WRC path.';stressViewer.refresh();refreshWrcGuide();return;}
  const group=screens.filter(plan=>plan.state==='ready'&&plan.input.shellType==='CYLINDER');
  if(group.length>1&&group.length===screens.length&&new Set(group.map(p=>p.attachment)).size===group.length){
    const button=document.createElement('button');button.type='button';button.textContent='Send vessel to WRC 537';
    button.onclick=()=>{try{
      if(history.current()!==source)return;
      if(group.some(p=>failedUpstream(source.features,p.id,failedGeometry).length))throw Error('Resolve failed geometry before sending this vessel.');
      openWrc(modellerWrcVessel(group,source.revision),source,group);
    }catch(error){status.textContent=error.message;}};
    sendCases.append(button);
  }
  let count=0;const caseGroups=new Map();
  const rows=[...applicability.values()].flatMap(info=>(info.cases.length?info.cases:[null]).map(plan=>({info,plan})));
  for(const {info,plan} of rows){
    let group=caseGroups.get(info.id);
    if(!group){
      const section=document.createElement('section'),head=document.createElement('header'),title=document.createElement('b');
      section.className='wrc-case-group';section.setAttribute('aria-label','WRC cases for '+(info.id||'unlinked geometry'));title.textContent=info.id||'Unlinked WRC cases';head.append(title);section.append(head);
      group={section,head,newButton:false};caseGroups.set(info.id,group);sendCases.append(section);
      let addCase=null;
      if(!info.cases.length&&info.route.kind==='cylinder'){
        try{attachmentEditDescriptor(source,info.id,{mode:'new'});
          addCase=()=>action(()=>attachmentEditor.open(info.id,{mode:'new'}));}catch{/* Existing expert forms remain available. */}
      }
      section.append(renderWrcRoute(info,{addCase,openFeature:editCaseFeature,mesh:openMeshPreparation}));
    }
    if(!plan)continue;
    const actions=document.createElement('div');actions.className='wrc-case-actions';
    const label=document.createElement('strong');label.textContent=plan.caseName||plan.id;actions.append(label);group.section.append(actions);
    actions.dataset.caseId=plan.id;
    const prior=returnedWrc.get(plan.id),current=!!prior?.version&&prior.version===caseVersions.get(plan.id);
    const state=document.createElement('span');state.textContent=plan.state!=='ready'?'Unavailable':current?'Calculated':prior?'Out of date':'Not run';actions.append(state);
    let editable=false;try{attachmentEditDescriptor(source,plan.attachment,{caseId:plan.id,mode:'edit'});editable=true;}catch{/* Expert forms remain available. */}
    const command=(label,fn)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=()=>action(fn);return button;};
    if(editable){
      const edit=document.createElement('details'),menu=document.createElement('summary');menu.textContent='Manage case';edit.append(menu,
        command('Edit / rename',()=>attachmentEditor.open(plan.attachment,{caseId:plan.id,mode:'edit'})),
        command('Duplicate case',()=>attachmentEditor.open(plan.attachment,{caseId:plan.id,mode:'duplicate'})),
        command('Delete case',()=>removeWrcCase(source,plan)));
      actions.append(edit);
      if(!group.newButton){
        group.newButton=true;
        const add=command('New load case',()=>attachmentEditor.open(plan.attachment,{mode:'new'}));
        add.setAttribute('aria-label','New load case for '+plan.attachment);group.head.append(add);
      }
    }
    if(prior&&!current){
      screenStore.stale.set(plan.id,prior.revision);
      const row=document.createElement('section');row.className='guided-result';row.dataset.wrcScreen=plan.id;row.dataset.state='stale';
      row.textContent=(plan.caseName||plan.id)+': WRC result out of date (calculated for revision '+prior.revision+'; current revision '+source.revision+'). '+(prior.reopenNote?prior.reopenNote+' ':'')+'Recalculate from View Result.';
      summary.prepend(row);
    }
    if(plan.state!=='ready'){
      const note=document.createElement('p');note.textContent=plan.reason;actions.append(note,command('Inspect case inputs',()=>editCaseFeature(plan.id)));continue;
    }
    const packet=()=>modellerWrcCase({...plan,sourceRevision:source.revision},CASE_SCHEMA);
    const exportCase=document.createElement('button');exportCase.type='button';exportCase.textContent='Export case JSON';
    exportCase.setAttribute('aria-label','Export WRC case: '+plan.id);
    exportCase.onclick=()=>{
      try{const url=URL.createObjectURL(new Blob([JSON.stringify(packet())],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download=plan.id+'-wrc-case.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }catch(error){status.textContent=plan.id+': case export: '+error.message;}
    };
    const openCase=document.createElement('button');openCase.type='button';openCase.textContent='Send to WRC 537';
    openCase.setAttribute('aria-label','Send to WRC 537: '+plan.id);actions.append(openCase,exportCase);
    openCase.onclick=()=>{const error=sendWrcScreen(plan.id);if(error)status.textContent=error;};
    const version=caseVersions.get(plan.id);
    appendWrcLimitCheck(actions,{prior:limitChecks.get(version),mesh:openMeshPreparation,run:()=>{
      if(history.current()!==source||caseVersions.get(plan.id)!==version)throw Error('The case changed. Run the limit check again for the current inputs.');
      const receipt=checkWrcLimits(plan,source.revision);
      limitChecks.set(version,receipt);return receipt;
    }});
    if(!current)continue;
    const row=document.createElement('section');row.className='guided-result';row.dataset.wrcScreen=plan.id;
    summary.prepend(row);
    count++;
    const result=prior.result;
    screenStore.entries.set(plan.id,{plan,result,calculatedRevision:prior.revision});row.dataset.state='calculated';
    row.dataset.stress=String(result.governing.stressIntensity);
    const headline=document.createElement('h4'),lead=document.createElement('p');
    headline.textContent=plan.caseName?'WRC 537 result: '+plan.caseName:'WRC 537 result';lead.textContent='Governing stress intensity: '+result.governing.stressIntensity.toFixed(3)+' MPa at '+result.governing.location+' · '+result.governing.label;
    row.append(headline,lead);
    const link=assemblyLinks(source.features).find(item=>item.trim.id===plan.attachment);
    for(const loc of result.locations){
      const section=document.createElement('details'),title=document.createElement('summary'),table=document.createElement('table'),cols=['Point','Circ./radial','Long./tangential','Shear','Stress intensity (MPa)'];
      title.textContent=loc.label+' · '+loc.result.rows.length+' points';title.dataset.wrcLocation=loc.id;section.append(title);section.open=result.governing.locationId===loc.id;
      const view=document.createElement('button');view.type='button';view.textContent=loc.id==='PAD_EDGE'?'Highlight reinforcing pad':'Highlight attachment';
      view.onclick=()=>{select((loc.id==='PAD_EDGE'?link?.pad?.id:null)??plan.attachment,null,false);};
      section.append(view);
      const headers=table.createTHead().insertRow();
      for(const col of cols){const cell=document.createElement('th');cell.scope='col';cell.textContent=col;headers.append(cell);}
      const body=table.createTBody();
      for(const item of loc.result.rows){
        const tr=body.insertRow();if(loc.id===result.governing.locationId&&item.location===result.governing.location)tr.className='is-gov';
        for(const value of [item.location,item.circumferential??item.radial,item.longitudinal??item.tangential,item.shear,item.stressIntensity])tr.insertCell().textContent=typeof value==='number'?value.toFixed(3):value??'';
      }
      section.append(table);row.append(section);
    }
    const limits=document.createElement('p');limits.textContent=[plan.warning,...(result.warnings??[])].join(' ');row.append(limits);
  }
  if(!count){const hint=document.createElement('p');hint.className='wrc-return-hint';hint.textContent='No current WRC result. In Model, send the case to WRC 537, then use Send result to model in the calculator.';summary.prepend(hint);}
  markWrcGeometry();refreshScreenDrawing(epoch);stressViewer.refresh();refreshWrcGuide();
}
function removeWrcCase(source,plan){
 if(history.current()!==source)throw Error('The model changed. Select the case again.');
 if(source.features.some(f=>f.inputs.includes(plan.id)))throw Error('This case has dependent features. Remove those links first.');
 if(!window.confirm('Delete load case “'+(plan.caseName||plan.id)+'”? Geometry stays unchanged.'))return;
 const changes=[{type:'remove',id:plan.id}];
 if(source.features.some(f=>f.id===plan.load&&f.op==='local-load')&&
    !source.features.some(f=>f.id!==plan.id&&f.inputs.includes(plan.load)))changes.push({type:'remove',id:plan.load});
 history.apply(changes);checkpoint();update('Load case deleted. Undo restores its inputs.');
}
let guidedModel;
let assemblyEditor,navigationIndex=featureIndex([]);
const featureSearch=q('#feature-search'),featureCount=q('#feature-count'),relations=q('#feature-relations');
const pageSize=q('#feature-page-size'),prevFeatures=q('#feature-prev'),nextFeatures=q('#feature-next');let featurePageIndex=0,acceptedPageSize=pageSize.value;
function renderFeatureTree(){
  const all=history.current().features,matched=filterFeatures(all,featureSearch.value,labels);
  q('#feature-browse').hidden=!all.length;
  const page=featurePage(matched,featurePageIndex,Number(acceptedPageSize));featurePageIndex=page.page;
  const scroll=tree.scrollTop,drawn=new Set(viewport?.drawnIds()??[]),planned=new Set(plan.map(([id])=>id));tree.replaceChildren();featureCount.textContent=matched.length+' / '+all.length+' features';
  q('#feature-page-nav').hidden=page.pages===1;q('#feature-page-status').textContent=(page.page+1)+' / '+page.pages;prevFeatures.disabled=page.page===0;nextFeatures.disabled=page.page+1===page.pages;
  for(const feature of page.items){
    const button=document.createElement('button');button.type='button';button.dataset.feature=feature.id;
    button.textContent=feature.id+' — '+(labels[feature.op]??feature.op);
    button.setAttribute('aria-pressed',String(feature.id===selection));
    button.addEventListener('click',()=>select(feature.id,null,true));
    button.addEventListener('dblclick',()=>{select(feature.id,null,true);fieldsBox.querySelector('input,select,textarea')?.focus();});
    const row=document.createElement('div'),mark=document.createElement('span'),failure=kernelFailures.get(feature.id)??analyticDiagnostics.get(feature.id);row.className='feature-row';row.dataset.featureRow=feature.id;row.dataset.state=failure?'failed':currentAnalytic.has(feature.id)?(planned.has(feature.id)&&!currentExact.has(feature.id)?'waiting':'built'):'waiting';mark.textContent={failed:'✗ ',built:'✓ ',waiting:'… '}[row.dataset.state];mark.setAttribute('aria-hidden','true');button.prepend(mark);if(failure)button.title=failure+(staleBodies.has(feature.id)?' · last good body shown':'');row.append(button);
    if(drawn.has(feature.id)){const eye=document.createElement('input');eye.type='checkbox';eye.className='feature-eye';eye.setAttribute('aria-label','Show '+feature.id+' in 3-D');eye.checked=!hiddenBodies.has(feature.id);eye.onchange=()=>{if(eye.checked)hiddenBodies.delete(feature.id);else hiddenBodies.add(feature.id);viewport?.setHidden(hiddenBodies);reflectSelection();showEdges();};row.append(eye);}tree.append(row);
  }
  tree.scrollTop=scroll;
}
function renderRelations(){
  relations.replaceChildren();const c=featureConnections(navigationIndex,selection);q('#feature-dependencies').hidden=!c||!c.inputs.length&&!c.usedBy.length;if(!c)return;
  for(const [label,ids] of [['Input',c.inputs],['Used by',c.usedBy]]){
    if(!ids.length)continue;
    const title=document.createElement('strong');title.textContent=label+' ('+ids.length+')';relations.append(title);
    for(const id of ids){const button=document.createElement('button');button.type='button';button.textContent=label+': '+id;
      button.addEventListener('click',()=>{featureSearch.value='';const index=history.current().features.findIndex(f=>f.id===id);featurePageIndex=Math.floor(index/Number(acceptedPageSize));renderFeatureTree();select(id,null,q('#raw-feature-editor').open);});relations.append(button);}
  }
  if(c.usedBy.length){
    const changes=branchRemoval(navigationIndex,selection),id=selection,details=document.createElement('details'),caption=document.createElement('summary'),names=document.createElement('textarea'),remove=document.createElement('button');
    caption.textContent='Review '+changes.length+' features in deletion branch';names.readOnly=true;names.rows=5;names.setAttribute('aria-label','Features affected by branch deletion');names.value=changes.map(x=>x.id).join('\n');details.append(caption,names);
    remove.type='button';remove.textContent='Delete branch ('+changes.length+' features)';remove.addEventListener('click',()=>action(()=>{history.apply(branchRemoval(featureIndex(history.current().features),id));selection=null;checkpoint();update('Branch deleted; Undo restores all '+changes.length+' features');}));details.append(remove);relations.append(details);
  }
}
featureSearch.addEventListener('input',()=>{featurePageIndex=0;renderFeatureTree();});
pageSize.addEventListener('change',()=>{if(!pageSize.checkValidity()||!pageSize.value){pageSize.value=acceptedPageSize;return;}acceptedPageSize=pageSize.value;featurePageIndex=0;renderFeatureTree();});
prevFeatures.addEventListener('click',()=>{featurePageIndex--;renderFeatureTree();});nextFeatures.addEventListener('click',()=>{featurePageIndex++;renderFeatureTree();});
function update(message = '',promoted=null) {
  meshPreparation.cancel();meshHandoff.cancel();
  const documentModel = history.current();
  const result = engine.evaluate(documentModel);
  currentAnalytic=result.values;analyticDiagnostics=result.diagnostics;guidedModel?.refresh();
  assemblyEditor?.refreshHosts();
  plan=kernelPlan(documentModel,currentAnalytic);
  regionRequests=regionPlan(documentModel,currentAnalytic);
  const changedGeometry=kernelSignature!==nativeWorkSignature(plan,regionRequests,kernelSettings.map(input=>input.value));
  if(changedGeometry){currentExact=new Map();regionEvidence=null;}
  navigationIndex=featureIndex(documentModel.features);if(selection&&!featureSearch.value){const index=documentModel.features.findIndex(f=>f.id===selection);if(index>=0)featurePageIndex=Math.floor(index/Number(acceptedPageSize));}
  summary.replaceChildren();
  for(const [id,value] of currentAnalytic)if(value.dimensionStatus){const row=document.createElement('p'),s=value.dimensionStatus;row.dataset.dimensionSolve=id;row.dataset.state=s.state;row.textContent=id+': '+s.state+'; residual '+s.maxResidual+' mm; '+s.iterations+' iterations. '+s.reason;summary.append(row);}
  for(const [id,value] of currentAnalytic)if(value.kind==='profile-check'){
    const row=document.createElement('p');row.dataset.profileCheck=id;row.dataset.state=value.satisfied?'satisfied':'warning';row.textContent=id+': '+value.results.map(r=>r.kind+' residual '+r.residual.toPrecision(6)+' mm').join(' · ')+' (advisory; no constraint solve)';summary.append(row);
  }
  const exchange=exchangeReport(documentModel);
  if(exchange.sourceRecords.length||exchange.warnings.length){const row=document.createElement('p');row.textContent='External source: '+exchange.sourceRecords.length+' provenance records; '+exchange.nozzles.length+' linked imported nozzles. Identity preserved, not proof of unchanged source dimensions.';summary.append(row);for(const warning of exchange.warnings){const note=document.createElement('p');note.textContent=warning;summary.append(note);}}
  const ownership=engineeringSnapshot(documentModel,currentAnalytic);
  materialsTool.refresh(ownership.materials??[]);
  for(const a of ownership.assignments){const row=document.createElement('p');row.dataset.engineeringAssignment=a.id;row.textContent=a.target+': '+a.material+' · '+a.thicknessMm+' mm (assigned intent; analysis inputs unchanged)';summary.append(row);}
  for(const warning of ownership.warnings){const row=document.createElement('p');row.textContent=warning;summary.append(row);}
  for (const [id,value] of result.values) {
    if (!('volume' in value)) continue;
    const p = document.createElement('p');
    p.textContent = id+': '+value.volume.toLocaleString('en-US',{maximumFractionDigits:3})+' mm³';
    summary.append(p);
  }
  for(const load of localLoadPlan(documentModel,currentAnalytic)){
    const row=document.createElement('p');
    row.dataset.localLoad=load.id;row.dataset.state=load.state;
    if(load.state==='mapped'){
      row.dataset.global=JSON.stringify(load.global);
      row.dataset.hostLocal=JSON.stringify(load.hostLocal);
      row.dataset.wrc=JSON.stringify(load.wrc);
      const format=values=>Object.entries(values).map(([key,value])=>key+'='+Number(value.toPrecision(8))).join(', ');
      row.textContent=load.id+' @ '+load.weld+': junction global '+format(load.global)+'; host-local '+format(load.hostLocal)+' (N, N·mm); '+(load.wrc?'WRC coordinate mapping '+format(load.wrc):'No WRC mapping for this host/orientation')+'. '+load.reason;
    }else row.textContent=load.id+': '+load.reason;
    summary.append(row);
  }
  const details=document.createElement('details'),detailTitle=document.createElement('summary');detailTitle.textContent='Calculation details, model volumes and load transfers';details.append(detailTitle,...summary.childNodes);
  const screens=wrcScreenPlan(documentModel,currentAnalytic);
  if(!screens.length){const hint=document.createElement('p');hint.textContent=documentModel.features.length?'No WRC case in this model. Add a supported geometry and its loads to send to WRC 537.':'Start a guided model to enter geometry first.';summary.append(hint);}
  renderWrcScreens(screens);
  // Commit recovery against the reconciled case versions after every model change, including Undo/Redo.
  if(returnedWrc.size||recoveredResultSource===documentModel)checkpointWrc(documentModel,stressViewer.selectedCase());
  if(details.childNodes.length>1)summary.append(details);
  const analysisRuns=q('#analysis-run-controls');analysisRuns.replaceChildren();
  legacyFeView.render(documentModel,currentAnalytic,screens);
  renderPhysicalShells(summary,documentModel,currentAnalytic,analysisRuns);
  try { if (viewport) { renderBodies(); graphicsError=''; } } catch(error) { graphicsError = 'Display error: '+error.message; }
  status.textContent = [message,graphicsError,...[...result.diagnostics].map(([id,problem])=>id+': '+problem),
    'Revision '+result.revision+' · '+result.computed+' evaluated · '+result.reused+' reused'].filter(Boolean).join('\n');
  renderFeatureTree();clashInspector?.refresh();geometryHealth?.refresh();meshPreparation.refreshHandoff();select(selection);renderConnections();parameterManager.refresh();modelComparison.refresh();
  if(changedGeometry)requestKernel(undefined,undefined,undefined,promoted);
}
const designerTools=q('#feature-utilities');
const materialsTool=mountMaterialsTool(q('#wrc-send-cases').parentElement.parentElement,{define:()=>{select(null,null,true);opBox.value='material-definition';rebuildFields(null);idBox.focus();},open:id=>select(id,null,true)});
const selectionViewNote=document.createElement('p');selectionViewNote.id='selection-view-note';q('#selection-inspector').after(selectionViewNote);
const propToggle=q('#properties-toggle'),propBody=q('#properties-body');
propToggle.onclick=()=>{propBody.hidden=!propBody.hidden;propToggle.setAttribute('aria-expanded',String(!propBody.hidden));propToggle.textContent=propBody.hidden?'Show properties':'Collapse properties';q('.model-layout').classList.toggle('properties-collapsed',propBody.hidden);};
measurement=mountPointMeasurement(designerTools,{getDocument:()=>history.current(),getCurrentBody:id=>currentExact.get(id),onPoints:points=>viewport?.showMeasurement(points)});
const xrayLabel=document.createElement('label'),xrayInput=document.createElement('input'),xrayButton=document.createElement('button');xrayLabel.textContent='X-ray opacity (0–1; blank = off)';xrayInput.type='number';xrayInput.step='any';xrayLabel.append(xrayInput);xrayButton.type='button';xrayButton.textContent='Apply X-ray display';xrayButton.onclick=()=>action(()=>viewport?.setXray(xrayInput.value.trim()?Number(xrayInput.value):null));const xrayTools=document.createElement('details'),xrayTitle=document.createElement('summary');xrayTitle.textContent='X-ray display';xrayTools.append(xrayTitle,xrayLabel,xrayButton);designerTools.append(xrayTools);
function updateViewActions(){
 const id=displayBody(selection);viewActions.children[0].hidden=!id;viewActions.children[1].hidden=!hiddenBodies.size;viewActions.children[2].hidden=!id;
}
const viewActions=document.createElement('div');viewActions.className='feature-view-actions';for(const [label,act] of [['Isolate selected',()=>{const ids=viewport?.drawnIds()??[];const target=displayBody(selection);if(!ids.includes(target)){status.textContent='Select a drawn body';return;}hiddenBodies=new Set(ids.filter(id=>id!==target));viewport.setHidden(hiddenBodies);renderFeatureTree();reflectSelection();showEdges();}],['Show all',()=>{hiddenBodies.clear();viewport?.setHidden(hiddenBodies);renderFeatureTree();reflectSelection();showEdges();}],['Zoom to selected',()=>{const target=displayBody(selection);if(!target){status.textContent='Select a visible body';return;}ensure3D();viewport.fit([target]);}]]){const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=act;viewActions.append(button);}tree.after(viewActions);
const parameterManager=mountParameters(designerTools,{getDocument:()=>history.current(),apply:changes=>{history.apply(changes);checkpoint();update('Engineering parameter saved');}});
const createEngineeringModel=model=>{replaceModelHistory(model);selection=null;engine.clear();kernel.restart();kernelSignature=null;checkpoint();update('Engineering model created');viewport?.fit();fitPending=true;};
mountEngineeringTemplate(q('#feature-relations').closest('section'),{create:createEngineeringModel});
guidedModel=mountGuidedModel(q('#guided-model-actions'),{create:createEngineeringModel,
  hasModel:()=>history.current().features.length>0,
  getPipe:()=>{const h=currentAnalytic.get('pipe');return h?.kind==='annular-sweep'&&h.path?.kind==='line-path'?
    {document:history.current(),od:2*h.section.outer,wall:h.section.outer-h.section.inner,length:h.path.length}:null;},
  append:model=>{
    const before=new Map(history.current().features.map(f=>[f.id,f]));
    history.apply(model.features.filter(f=>JSON.stringify(f)!==JSON.stringify(before.get(f.id))).map(feature=>({type:'put',feature})));
    selection=null;checkpoint();update('Attachment added to the existing main pipe');
  }});
const templates=document.createElement('details');templates.className='geometry-templates';
const templatesTitle=document.createElement('summary');templatesTitle.textContent='Reusable geometry templates';
const templatesNote=document.createElement('p');templatesNote.textContent='Keep editable shapes, dimensions, welds and region references. Loads, pressure, restraints, material assignments, meshes and results are not copied.';
const saveTemplate=document.createElement('button');saveTemplate.type='button';saveTemplate.textContent='Save geometry template';
const openTemplateLabel=document.createElement('label');openTemplateLabel.textContent='Open geometry template';
const openTemplateFile=document.createElement('input');openTemplateFile.type='file';openTemplateFile.accept='.json,application/json';openTemplateLabel.append(openTemplateFile);
const templateStatus=document.createElement('p');templateStatus.setAttribute('role','status');
templates.append(templatesTitle,templatesNote,saveTemplate,openTemplateLabel,templateStatus);q('#guided-model-actions').append(templates);
saveTemplate.onclick=()=>{
 try{
  const {model,omitted}=makeGeometryTemplate(history.current());
  const blob=new Blob([JSON.stringify(model,null,2)],{type:'application/json'});
  if(blob.size>PROJECT_MAX_BYTES)throw Error('Template exceeds 32 MiB.');
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='local-stress-geometry-template.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  templateStatus.textContent='Saved '+model.features.length+' geometry features; omitted '+omitted.length+' analysis setup features. Current model unchanged.';
 }catch(error){templateStatus.textContent=error.message;}
};
openTemplateFile.onchange=async()=>{
 const file=openTemplateFile.files[0];if(!file)return;
 openTemplateFile.value='';
 const source=history.current(),epoch=modelEpoch,request=++openRequest;
 try{
  if(file.size>PROJECT_MAX_BYTES)throw Error('Template exceeds 32 MiB.');
  const model=openGeometryTemplate(await file.text());
  if(request!==openRequest||source!==history.current()||epoch!==modelEpoch)return;
  if(source.features.length&&!window.confirm('Replace the current model with this geometry template? Save your current model first if needed.')){
   templateStatus.textContent='Template not opened. Current model unchanged.';return;
  }
  failedGeometry=new Set();createEngineeringModel(model);
  templateStatus.textContent='Template opened as a new model. Add fresh loads and pressure before running WRC.';
 }catch(error){if(request===openRequest)templateStatus.textContent='Template not opened: '+error.message;}
};
const modelComparison=mountModelComparison(designerTools,()=>history.current());
const attachmentEditor=mountAttachmentEditor(root,{getDocument:()=>history.current(),apply:async(source,id,edit)=>{
  if(!edit.changes.length)return;
  const encodedSettings=kernelSettings.map(input=>input.value),settings=encodedSettings.map(Number);
  let promoted=null;
  if(edit.geometryChanged){
    const solids=kernelPlan(edit.doc,edit.evaluation.values),regions=regionPlan(edit.doc,edit.evaluation.values);
    const signature=nativeWorkSignature(solids,regions,encodedSettings);
    const receipt=await attachmentNativeCheck.check(solids,settings,edit.affected,regions);
    promoted={signature,receipt};
  }
  if(history.current()!==source||encodedSettings.some((value,i)=>value!==kernelSettings[i].value))
    throw Error('The model or geometry tolerances changed. Reopen the attachment editor.');
  history.apply(edit.changes);
  selection=id;checkpoint();update('Attachment changes saved.',promoted);
}});
mountModelReport(root,{
  getModel:()=>history.current(),
  collect:source=>{
    const snapshot=engineeringSnapshot(source,currentAnalytic,currentRegionEvidence(regionEvidence,kernelSignature),currentExact);
    const intents=snapshot.solverIntents??[];
    const numeric=parameterRows(source),byKey=new Set(numeric.map(p=>JSON.stringify([p.id,p.key])));
    // Preserve optional units, allowables and explicit choices that are absent from the numeric editor.
    const extra=source.features.flatMap(f=>(fields[f.op]??[]).flatMap(([key,label,kind])=>{
      const value=f.params[key];
      return !byKey.has(JSON.stringify([f.id,key]))&&(Number.isFinite(value)||typeof value==='string'&&value.trim()&&(kind!=='text'||f.op==='material-definition'||f.op==='engineering-assignment'))?
        [{id:f.id,operation:labels[f.op]??f.op,label,value}]:[];
    }));
    return {drawingSvg:vesselDrawing.printSvg(),parameterRows:[...numeric,...extra],wrcRows:reportWrcRows(source,screenStore,failedGeometry),
      readiness:meshPreparation.readiness(snapshot),assignments:snapshot.assignments,
      supports:intents.filter(i=>i.kind==='support-intent').map(i=>i.id+' / '+i.regionId+' · '+i.mapping+' · Fixed global translations: '+(i.fixed.join(', ')||'none')+'.'),
      pressures:intents.filter(i=>i.kind==='pressure-intent').map(i=>i.id+' / '+i.regionId+' · '+i.mapping+' · '+i.pressureMPa+' MPa · Entered thrust: '+i.thrustBasis+'.'),
      limitations:['Engineering record only. Not a code compliance assessment or a certified design.',
        'Mesh readiness is advisory. Support and pressure records are intent, not proof of solver application.',
        'WRC values are empirical results at defined points, not a solved FE field.',...snapshot.warnings]};
  },
  capture:()=>{
    if(!viewport||!viewport.drawnIds().some(id=>currentExact.has(id)&&!hiddenBodies.has(id))||kernelStatus.dataset.state!=='ready'||q('#draft-note').textContent)
      throw Error('No current exact 3D image available. Build and display the geometry to include an image.');
    return viewport.capture({includeLabels:false});
  },
});
const resultsExport=document.createElement('button');resultsExport.type='button';resultsExport.textContent='Export current WRC results CSV';resultsExport.onclick=()=>action(()=>downloadResultsCsv(history.current(),screenStore));summary.after(resultsExport);
vesselDrawing=mountVesselDrawing(q('#vessel-drawing'),{getDoc:()=>history.current(),getScreens:()=>screenStore,getSelection:()=>selection,select:id=>select(id),copy:(id,spec)=>{const recipe=copyRoundAssembly(history.current(),currentAnalytic,id,spec);history.apply([...recipe.features,...(recipe.updates??[])].map(feature=>({type:'put',feature})));selection=recipe.world??recipe.attachment;checkpoint();update('Attachment geometry copied; assign loads explicitly');},apply:changes=>{history.apply(changes);checkpoint();update('Drawing dimension saved');},remove:changes=>{history.apply(changes);selection=null;checkpoint();update('Attachment removed');},undo:()=>{history.undo();checkpoint();update('Undo');},redo:()=>{history.redo();checkpoint();update('Redo');}});
geometryHealth=mountGeometryHealth(q('#mesh-preparation'),{
  onChange:meshPreparation.refreshHandoff,
  getDoc:()=>history.current(),getBodyIds:()=>[...visibleBodies(plan,false)],getMeshSize:()=>q('#prepare-size').value,
  getUnbuilt:()=>[...analyticDiagnostics].map(([id,reason])=>({id,state:'unavailable',findings:[reason]})),
  submit:request=>{
    if(kernelSettings.some(input=>!input.value||!input.checkValidity()))throw Error('Correct the geometry kernel settings before checking.');
    if(kernelStatus.dataset.state==='pending')throw Error('Wait for the current geometry operation to finish, then check again.'); requestKernel(undefined,undefined,request);
  },highlight:(ids,message)=>{
    if(message&&ids.some(id=>hiddenBodies.delete(id))){viewport?.setHidden(hiddenBodies);renderFeatureTree();}
    showContext('geometry-health',ids,message,Boolean(message));
  }
});
q('#prepare-size').addEventListener('input',geometryHealth.refresh);
clashInspector=mountClashInspector(q('#clash-inspector'),{getDoc:()=>history.current(),getBodyIds:()=>[...visibleBodies(plan,false)],submit:request=>requestKernel(undefined,request),select:id=>select(id),onPreview:(ids,description,reveal)=>showContext('clash',ids,description,reveal)});
assemblyEditor=mountAssemblyEditor(q('#assembly-editor'),{
  getDocument:()=>history.current(),getValues:()=>currentAnalytic,
  apply:recipe=>{history.apply([...recipe.features,...(recipe.updates??[])].map(feature=>({type:'put',feature})));selection=recipe.world??recipe.attachment;checkpoint();update('Assembly created');},
  onError:error=>{status.textContent=error.message;},
  onPreview:(ids,recipe,description,reveal)=>{
    if(!description&&advisoryOwner!=='assembly')return;
    let drafts=[];
    if(recipe){
      const changes=[...recipe.features,...(recipe.updates??[])].map(feature=>({type:'put',feature}));
      const draft=transact(history.current(),changes),evaluated=draftEngine.evaluate(draft);
      drafts=assemblyDrafts(draft,evaluated.values,recipe.features.map(f=>f.id));
      description+=drafts.length?' · Green: untrimmed draft, not saved.':' · Exact shape appears after Create editable assembly.';
    }
    showContext('assembly',ids,description,reveal);viewport?.showDraft(drafts,displaySegments);
  }
});
function action(fn) {
  try { fn(); } catch (error) { status.textContent = error.message; }
}
edgeBox.addEventListener('change',()=>{
  if(advisoryOwner)showContext(advisoryOwner,[],'');ensure3D();const value=currentExact.get(pickingBody()),g=value?.mesh.edgeGroups?.find(e=>String(e.edgeId)===edgeBox.value);
  edgePick=g?{...g,key:value.key}:null;showEdges();
});
faceMode.addEventListener('change',()=>{if(faceMode.checked){edgeMode.checked=false;ensure3D();}q('#edge-pick-setting').hidden=!edgeMode.checked;showFace(null);reflectSelection();showEdges(true);});
edgeMode.addEventListener('change',()=>{if(edgeMode.checked){faceMode.checked=false;ensure3D();}q('#edge-pick-setting').hidden=!edgeMode.checked;showFace(null);reflectSelection();showEdges(true);});
opBox.addEventListener('change',()=>{rebuildFields(null);viewport?.showDraft([],displaySegments);});
q('#edge-pick-setting').hidden=true;
const draftEngine=createEvaluator(operations);
function formFeature(){
  const params=Object.fromEntries(fields[opBox.value].map(([key,,choices,optional])=>{const value=form.elements.namedItem(key).value;return [key,choices||optional&&value===''?value:Number(value)];}));
  const inputs=referenceFields(opBox.value).map((_,i)=>form.elements.namedItem('ref'+i).value);
  const prior=history.current().features.find(f=>f.id===idBox.value.trim()&&f.op===opBox.value);
  return {id:idBox.value.trim(),op:opBox.value,params:{...(prior&&JSON.stringify(prior.inputs)===JSON.stringify(inputs)?prior.params:{}),...params,...(Object.keys(draftMaterialCopies).length?{materialCopies:draftMaterialCopies}:{})},inputs};
}
function previewPropertyEdit(){
  const note=q('#draft-note');viewport?.showDraft([],displaySegments);note.textContent='';
  if(!q('#live-draft').checked||!selection||!form.checkValidity()||!Object.hasOwn(fields,opBox.value))return;
  try{
    const changes=linkedFeatureChanges(history.current(),formFeature());if(!changes.length)return;
    const draft=transact(history.current(),changes),evaluated=draftEngine.evaluate(draft);
    const drafts=assemblyDrafts(draft,evaluated.values,changes.map(c=>c.feature.id));if(drafts.length)ensure3D();viewport?.showDraft(drafts,displaySegments);
    note.textContent=drafts.length?'Green: untrimmed analytic draft. Apply feature to rebuild exact OCCT geometry.':'Apply feature to rebuild and display the exact geometry.';
  }catch(error){note.textContent='Draft: '+error.message;}
}
form.addEventListener('input',previewPropertyEdit);q('#live-draft').addEventListener('change',previewPropertyEdit);
form.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();select(selection);}});
const stressViewer=mountStressViewer(q('#results-tools'),{getCases:()=>[...(screenStore.plans?.values()??[])].filter(p=>p.state==='ready').map(p=>({id:p.id,name:p.caseName||p.id,attachment:p.attachment})),getStaleCases:()=>[...(screenStore.stale??[])].map(([id,revision])=>{
  const plan=screenStore.plans.get(id),source=screenStore.source;
  const reason=plan.state!=='ready'?plan.reason
    :(failedUpstream(source.features,id,failedGeometry).length||failedUpstream(source.features,plan.padId,failedGeometry).length)?'Resolve failed geometry before sending this case.':'';
  return {id,name:plan.caseName||id,revision,currentRevision:source.revision,reason,note:returnedWrc.get(id)?.reopenNote};
}),sendCase:sendWrcScreen,onCaseChange:id=>{guidedCase=id;refreshWrcGuide();},getEntries:()=>[...screenStore.entries].filter(([id])=>!screenStore.failures?.has(id)).map(([id,entry])=>({...entry,fe:returnedWrc.get(id)?.fe})),getHost:id=>currentAnalytic.get(id),isVisible:()=>root.dataset.activeWorkflow==='results',show:overlay=>viewport?.showStress(overlay),fit:()=>{ensure3D();viewport?.fitStress();}});
const workspace=mountWorkspace(root,{onWorkflow:value=>{reflectAdvisory();reflectSelection();showEdges();stressViewer.refresh(value==='results'?guidedCase:undefined);refreshWrcGuide();},fit3d:()=>{viewport?.fit();fitPending=kernelStatus.dataset.state==='pending';}});
function refreshWrcGuide(){
 if(!wrcGuide)return;
 const plans=[...(screenStore.plans?.values()??[])],doc=history.current();
 const plan=plans.find(p=>p.id===guidedCase)??plans[0];
 guidedCase=plan?.id??null;
 wrcComparison?.({attachment:plan?.attachment,active:guidedCase,rows:plans.filter(p=>p.attachment===plan?.attachment).map(p=>{
  const missing=p.state!=='ready'||screenStore.failures?.has(p.id);
  const result=missing?null:screenStore.entries.get(p.id)?.result;
  return {id:p.id,name:p.caseName||p.id,state:missing?'Unavailable':result?'Current':screenStore.stale.has(p.id)?'Out of date':'Not run',
   stress:result?.governing.stressIntensity,location:result?result.governing.location+' · '+result.governing.label:undefined};
 })});
 const state=(phase,message,button,disabled)=>wrcGuide({options:plans.map(p=>[p.id,
   (p.caseName||p.id)+(p.attachment?' · '+p.attachment:'')]),plan,phase,message,button,disabled});
 if(!plan)return doc.features.length?state('no-case','No WRC case is linked. Review the attachment and add its loads.','Review Model'):
   state('blank','Build the geometry and enter signed loads and pressure.','Build model');
 if(plan.state!=='ready')return state('unavailable',plan.reason||'Review the linked geometry and load inputs.','Review case inputs');
 if(failedUpstream(doc.features,plan.id,failedGeometry).length||failedUpstream(doc.features,plan.padId,failedGeometry).length)
  return state('geometry','Linked geometry could not be built. Review the model before transferring this case.','Review Model');
 if(guidedTransfer?.id===plan.id&&guidedTransfer.version===caseVersions.get(plan.id))
  return state('sent','In the WRC tab, use Send result to model.','Reopen in WRC 537');
 const result=screenStore.entries.get(plan.id)?.result;
 if(result){const g=result.governing;
   return state('current',g.stressIntensity.toFixed(3)+' MPa at '+g.location+' · '+g.label,'Show governing result');
 }
 if(screenStore.stale.has(plan.id))return state('stale','Inputs changed. The old result is out of date.','Recalculate in WRC 537');
 return state('ready','Transfer the current geometry and load inputs without typing them again.','Open selected case in WRC 537');
}
function showGuidedResult(id){
 const entry=screenStore.entries.get(id);
 if(!entry||screenStore.failures?.has(id))return 'The case changed. Review the current inputs.';
 guidedCase=id;
 const focus=entry.result.governing.locationId==='PAD_EDGE'?entry.plan.padId:entry.plan.attachment;
 select(focus,null,false);workspace.selectWorkflow('results');ensure3D();stressViewer.refresh(id,false,true);viewport?.fitStress();
}
wrcComparison=mountWrcComparison(q('#wrc-case-comparison'),{show:id=>showGuidedResult(id)});
wrcGuide=mountWrcGuide(q('#wrc-guide'),{
 pick:id=>{guidedCase=id;refreshWrcGuide();if(root.dataset.activeWorkflow==='results'&&screenStore.entries.has(id))stressViewer.refresh(id,false,true);},
 run:({phase,plan})=>{
  if(phase==='blank'){workspace.selectWorkflow('input');q('#guided-model-actions .guided-start').click();return;}
  if(phase==='unavailable'){editCaseFeature(plan.id);return;}
  if(phase==='no-case'||phase==='geometry'){
   workspace.selectWorkflow('input');sendCases.scrollIntoView({block:'nearest'});return;
  }
  if(phase==='current')return showGuidedResult(plan.id);
  return sendWrcScreen(plan.id);
 }
});
// Help text, as in the WRC calculator: the intro and the longer hints show only when it is ticked.
q('#help-toggle').addEventListener('change',event=>root.classList.toggle('show-help',event.target.checked));
// Settings is a drop-down: a click outside it or Esc closes it.
const settingsMenu=q('#model-settings');
document.addEventListener('pointerdown',event=>{if(settingsMenu.open&&!settingsMenu.contains(event.target))settingsMenu.open=false;});
settingsMenu.addEventListener('keydown',event=>{if(event.key==='Escape'&&settingsMenu.open){settingsMenu.open=false;settingsMenu.querySelector('summary').focus();}});
// Workspace layout and drawing zoom are managed together.
form.addEventListener('submit',event=>{
  event.preventDefault();
  action(()=>{
    const id = idBox.value.trim();
    if (!selection && history.current().features.some(f=>f.id===id)) throw new Error('Feature name already exists');
    if (!Object.hasOwn(fields,opBox.value)) throw new Error('Select a supported operation to edit this feature');
    const feature=formFeature();
    if(feature.op==='material-definition')materialDefinition(feature.params,feature.inputs);
    history.apply(linkedFeatureChanges(history.current(),feature));
    selection = id;
    checkpoint();update('Feature saved');
  });
});
q('#new-feature').addEventListener('click',()=>{select(null,null,true);idBox.focus();});
q('#delete-feature').addEventListener('click',()=>action(()=>{
  if (!selection) return;
  history.apply([{type:'remove',id:selection}]); selection=null; checkpoint();update('Feature deleted');
}));
q('#undo').addEventListener('click',()=>action(()=>{history.undo();checkpoint();update('Undo');}));
q('#redo').addEventListener('click',()=>action(()=>{history.redo();checkpoint();update('Redo');}));
// The active workspace supplies Fit for the relevant viewport.
q('#aligned-view').addEventListener('change',event=>viewport?.alignedView(event.target.value));
q('#projection-mode').addEventListener('change',event=>viewport?.projection(event.target.value));
const sectionAxis=q('#section-axis'),sectionOffset=q('#section-offset');
// An axis with no offset used to do nothing; cut at 0 so the choice always shows.
const updateSection=()=>{if(sectionAxis.value&&sectionOffset.value==='')sectionOffset.value='0';viewport?.section(sectionAxis.value,sectionOffset.value===''?NaN:Number(sectionOffset.value));};
sectionAxis.addEventListener('change',updateSection);sectionOffset.addEventListener('input',updateSection);
q('#face-workplane').addEventListener('click',()=>action(()=>{
  const exact=currentExact.get(selection),pick=currentNativeFace(selectedFace,exact?.key,exact?.mesh.faceGroups);
  const p=planarFrame(pick?.plane);select(null,null,true);opBox.value='place-in-frame';rebuildFields(null);
  for(const [key,value] of Object.entries(p))form.elements.namedItem(key).value=String(value);
  status.textContent='Workplane snapshot from current native plane; select a source body and enter a feature name. This does not store a persistent face hash.';
}));
q('#box-face-attach').addEventListener('click',()=>action(()=>{
  const hostId=selection,exact=currentExact.get(hostId),pick=currentNativeFace(selectedFace,exact?.key,exact?.mesh.faceGroups);
  const role=boxRoleFromPlane(currentAnalytic.get(hostId),pick?.plane,Number(kernelSettings[0].value));
  select(null,null,true);opBox.value='place-on-box-face';rebuildFields(null);
  form.elements.namedItem('role').value=role;form.elements.namedItem('ref1').value=hostId;
  status.textContent='Associative box face '+role+'; choose source body and explicit offsets.';
}));
const cancelKernel=document.createElement('button');cancelKernel.type='button';cancelKernel.textContent='Cancel geometry computation';q('#retry-kernel').before(cancelKernel);cancelKernel.onclick=()=>{geometryHealth?.invalidate();kernel.restart();meshPreparation.cancel('Canceled by user');meshHandoff.cancel();clashInspector?.invalidate();regionEvidence=null;kernelSignature=null;currentExact=new Map();staleBodies=new Map();measurement?.refresh();renderRegions();renderConnections();renderBodies();renderFeatureTree();kernelStatus.dataset.state='idle';kernelStatus.textContent='Geometry canceled; model remains editable. Retry exact geometry to rebuild.';finishProjectWrc(false);};
q('#retry-kernel').addEventListener('click',()=>{geometryHealth?.invalidate();kernel.restart();currentExact=new Map();renderBodies();requestKernel();});
for(const input of kernelSettings) input.addEventListener('change',()=>{attachmentNativeCheck.reset();geometryHealth?.invalidate();kernelSignature=null;update('Geometry settings changed');});
showInputs.addEventListener('change',()=>{renderBodies();renderFeatureTree();});
segments.addEventListener('change',()=>action(()=>{
  if (!segments.checkValidity() || !segments.value) { segments.value=displaySegments; throw new Error('Tessellation must be between 8 and 128 segments'); }
  displaySegments=Number(segments.value);
  update();
}));
limit.addEventListener('change',()=>action(()=>{
  if (!limit.checkValidity() || !limit.value) { limit.value=historyCapacity; throw new Error('History limit must be a positive integer'); }
  historyCapacity=Number(limit.value);
  history=createHistory(history.current(),historyCapacity);
  update('History capacity changed; previous undo history cleared');
}));
q('#export-engineering').addEventListener('click',()=>action(()=>{
  const model=history.current(),snapshot=engineeringSnapshot(model,engine.evaluate(model).values,currentRegionEvidence(regionEvidence,kernelSignature),currentExact);
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='local-stress-engineering.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}));
function finishProjectWrc(kernelChecked){
 const pending=openingProject;
 if(!pending)return;
 openingProject=null;
 const source=history.current();
 if(source!==pending.source){
  status.textContent='Project opened; edited before saved results could be checked. Recalculate from the current model.';
  return;
 }
 const receipt=restoreProjectWrc(pending.project,[...screenStore.plans.values()],new Map([...caseVersions].map(([id,version])=>[id,version.basis])));
 let checked=0,abandoned=receipt.skipped;
 for(const [id,entry] of receipt.results){
  if(returnedWrc.has(id))continue; // A new calculator return takes precedence over a saved result.
  const p=screenStore.plans.get(id);
  if(entry.result&&(!kernelChecked||failedUpstream(source.features,id,failedGeometry).length||
      failedUpstream(source.features,p?.padId,failedGeometry).length)){
   returnedWrc.set(id,{revision:entry.revision,reopenNote:'The linked geometry did not rebuild; the saved result was not restored.'});
   abandoned++;
  }else{
   returnedWrc.set(id,entry);
   if(entry.result)checked++;
  }
 }
 renderWrcScreens([...screenStore.plans.values()]);
 if(checked){
  const selected=screenStore.entries.has(receipt.selected)?receipt.selected:screenStore.entries.keys().next().value;
  guidedCase=selected;workspace.selectWorkflow('results');ensure3D();stressViewer.refresh(selected);checkpointWrc(source,selected);
 }
 status.textContent='Project opened; '+checked+' WRC '+(checked===1?'result':'results')+' restored'+
   (abandoned?'; '+abandoned+' not restored (see Model or View Result)':'')+'. '+pending.project.warning;
}
q('#save-project').addEventListener('click',()=>action(()=>{
 const source=history.current(),featureIds=new Set(source.features.map(f=>f.id));
 const entries=[...returnedWrc].filter(([id])=>featureIds.has(id)).map(([id,entry])=>{
  const current=entry.version&&entry.version===caseVersions.get(id)&&screenStore.entries.has(id)&&!screenStore.failures?.has(id);
  return {id,revision:entry.revision,...(current?{state:'current',basis:entry.version.basis,result:entry.result}:{state:'stale'})};
 });
 const packet=writeProject(source,kernelSettings.map(input=>input.value),entries,stressViewer.selectedCase()||null);
 const blob=new Blob([JSON.stringify(packet,null,2)],{type:'application/json'});
 if(blob.size>PROJECT_MAX_BYTES)throw Error('Project exceeds 32 MiB. Use Save model to keep editable geometry and inputs.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='local-stress-project.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 status.textContent='Project saved with '+entries.filter(e=>e.state==='current').length+' current WRC results. FE meshes and contours are not included.';
}));
q('#save').addEventListener('click',()=>action(()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(history.current(),null,2)],{type:'application/json'}));
  const a=document.createElement('a'); a.href=url; a.download='local-stress-model.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}));
q('#open').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if (!file) return;
  const request=++openRequest,source=history.current(),epoch=modelEpoch;
  event.target.value='';
  try {
    const project=readProject(await file.text());
    if(request!==openRequest||epoch!==modelEpoch||source!==history.current())return;
    const candidate=project.model;
    replaceModelHistory(candidate); selection=null;
    if(project.settings)kernelSettings.forEach((input,i)=>{input.value=project.settings[i];});
    if(project.resultCases?.length)openingProject={source:candidate,project};
    engine.clear(); kernel.restart();kernelSignature=null;failedGeometry=new Set();checkpoint();fitPending=true;
    update(project.resultCases
     ? 'Project opened. '+(openingProject?'Checking saved WRC results against the model. ': 'No WRC results to restore. ')+project.warning
     :'Model opened');
    viewport?.fit();
  } catch(error) { if(request===openRequest)status.textContent='Open failed: '+error.message; }
});
// Sample models: one icon button each; loading one replaces the current model, as Open model does.
for (const sample of MODELLER_SAMPLES) {
  const button=document.createElement('button');
  button.type='button';button.dataset.sample=sample.id;button.title=sample.title+' (replaces the current model). '+sample.description;
  button.setAttribute('aria-label',sample.title);
  button.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">'+sample.icon+'</svg>';
  button.addEventListener('click',()=>{
    try {
      replaceModelHistory(createDocument(sampleFeatures(sample.id),0)); selection=null;
      engine.clear(); kernel.restart();kernelSignature=null; checkpoint();update(sample.title+' loaded'); viewport?.fit(); fitPending=true;
    } catch(error) { status.textContent='Sample failed: '+error.message; }
  });
  q('#sample-models').append(button);
}
q('#clear-recovery').addEventListener('click',()=>{try{clearRecovery(sessionStorage);sessionStorage.removeItem(wrcRecoveryKey);recoveredResultSource=null;recoveryReadable=true;recoveryStatus.textContent='Recovery cleared; next committed edit will save.';}catch(error){recoveryStatus.textContent=error.message;}});
recoveryEnabled.addEventListener('change',()=>{try{setRecoveryPreference(sessionStorage,recoveryEnabled.checked);if(recoveryEnabled.checked)checkpoint();else{clearRecovery(sessionStorage);sessionStorage.removeItem(wrcRecoveryKey);recoveredResultSource=null;recoveryReadable=true;recoveryStatus.textContent='Recovery disabled';}}catch(error){recoveryStatus.textContent=error.message;}});
q('#new-model').addEventListener('click',()=>{replaceModelHistory(createDocument([],0));selection=null;engine.clear();kernel.restart();kernelSignature=null;checkpoint();update('New model');});
window.addEventListener('pagehide',event=>{ attachmentNativeCheck.reset();if (!event.persisted) {legacyFeView.cancel();cancelPhysicalShell();kernel.destroy();viewport?.destroy();} });
update('Create a solid or shell, then compose transforms and Boolean features. Show construction bodies to inspect operands.');
if(restoredWrcCase&&screenStore.entries.has(restoredWrcCase)){
  guidedCase=restoredWrcCase;
  workspace.selectWorkflow('results');
  ensure3D();stressViewer.refresh(restoredWrcCase,true);
}
