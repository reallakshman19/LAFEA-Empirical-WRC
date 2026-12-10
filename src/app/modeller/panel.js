import '../theme.css';
import './modeller.css';
import { createDocument, createEvaluator, createHistory, restoreDocument } from './document.js';
import { operations } from './analytic-operations.js';
import { mountViewport } from './viewport.js';
import { createKernelClient } from './kernel-client.js';
import {kernelPlan,visibleBodies} from './solid-operations.js';
import {fields,labels,referenceFields} from './operation-fields.js';

const root = document.querySelector('#modeller');
const q = selector => root.querySelector(selector);
const form = q('form');
const idBox = q('#feature-id'), opBox = q('#operation'), fieldsBox = q('#fields');
const tree = q('#features'), status = q('#model-status'), summary = q('#model-summary');
const segments = q('#segments'), limit = q('#history-limit');
let historyCapacity = Number(limit.value), displaySegments = Number(segments.value);
let history = createHistory(createDocument([],0),historyCapacity);
let selection = null;
const engine = createEvaluator(operations);
const kernelStatus=q('#kernel-status'), kernelVolumes=q('#kernel-volumes');
const kernelSettings=['kernel-tolerance','kernel-angle','kernel-volume-tolerance'].map(id=>q('#'+id));
let currentAnalytic=new Map(), currentExact=new Map(), plan=[], fitPending=false;
const showInputs=q('#show-inputs');
function renderBodies(){
  const ids=visibleBodies(plan,showInputs.checked);
  const preview=new Map(currentAnalytic);
  for(const [id,value] of currentExact)preview.set(id,value);
  viewport?.sync(new Map([...preview].filter(([id])=>ids.has(id))),displaySegments);
}
const kernel=createKernelClient(result=>{
  kernelVolumes.replaceChildren();
  const exact=new Map(result.results);
  currentExact=exact;
  for (const [id,value] of exact) {
    const p=document.createElement('p');
    p.dataset.kernelFeature=id;
    p.dataset.volume=String(value.volume);
    p.dataset.centroid=JSON.stringify(value.centroid);
    p.textContent=id+': '+value.volume.toLocaleString('en-US',{maximumFractionDigits:3})+' mm³ (OCCT)';
    kernelVolumes.append(p);
  }
  try {renderBodies();if(fitPending)viewport?.fit();fitPending=false;}
  catch(error){kernelStatus.dataset.state='warning';kernelStatus.textContent='Display error: '+error.message;return;}
  kernelStatus.textContent=['OCCT: '+result.constructed+' constructed · '+result.reused+' reused',...result.diagnostics.map(([id,message])=>id+': '+message),result.diagnostics.length?'Unresolved or discrepant geometry is not kernel-verified.':'Kernel mass properties available; topology and engineering connectivity not yet validated.'].join('\n');
  kernelStatus.dataset.state=result.diagnostics.length?'warning':'ready';
},message=>{kernelStatus.dataset.state='warning';kernelStatus.textContent='OCCT unavailable: '+message+'. Analytic preview remains editable; retry or change geometry.';});
function requestKernel(){
  kernelVolumes.replaceChildren();
  const solids=plan;
  if(!solids.length){kernel.restart();kernelStatus.dataset.state='idle';kernelStatus.textContent='No solids to construct.';return;}
  if(kernelSettings.some(input=>!input.value||!input.checkValidity())){kernel.restart();kernelStatus.dataset.state='warning';kernelStatus.textContent='Correct kernel settings; analytic preview remains editable.';return;}
  const [tolerance,angularTolerance,volumeTolerance]=kernelSettings.map(input=>Number(input.value));
  kernelStatus.dataset.state='pending';kernelStatus.textContent='Constructing exact BRep in worker; showing analytic preview.';
  kernel.submit({solids,tolerance,angularTolerance,volumeTolerance});
}
let viewport;
let graphicsError = '';
try {
  viewport = mountViewport(q('#canvas'),id => select(id));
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
function rebuildFields(feature) {
  fieldsBox.replaceChildren();
  for (const [key,label] of fields[opBox.value] ?? []) {
    const input = document.createElement('input');
    input.type = 'number'; input.step = 'any'; input.required = true; input.name = key;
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
}
function select(id) {
  const feature = history.current().features.find(f=>f.id===id);
  selection = feature?.id ?? null;
  idBox.value = feature?.id ?? '';
  idBox.readOnly = Boolean(feature);
  if (feature) {
    if (!Object.hasOwn(fields,feature.op) && !Array.from(opBox.options).some(option=>option.value===feature.op)) {
      opBox.add(new Option('Unsupported: '+feature.op,feature.op));
    }
    opBox.value = feature.op;
  }
  rebuildFields(feature);
  for (const button of tree.querySelectorAll('button')) button.setAttribute('aria-pressed',String(button.dataset.feature===selection));
  viewport?.select(selection);
}
function update(message = '') {
  const documentModel = history.current();
  const result = engine.evaluate(documentModel);
  currentAnalytic=result.values;
  plan=kernelPlan(documentModel,currentAnalytic);
  currentExact=new Map();
  tree.replaceChildren();
  for (const feature of documentModel.features) {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.feature = feature.id;
    button.textContent = feature.id+' — '+(labels[feature.op] ?? feature.op);
    button.setAttribute('aria-pressed',String(feature.id===selection));
    button.addEventListener('click',()=>select(feature.id));
    tree.append(button);
  }
  summary.replaceChildren();
  for (const [id,value] of result.values) {
    if (!('volume' in value)) continue;
    const p = document.createElement('p');
    p.textContent = id+': '+value.volume.toLocaleString('en-US',{maximumFractionDigits:3})+' mm³';
    summary.append(p);
  }
  try { if (viewport) { renderBodies(); graphicsError=''; } } catch(error) { graphicsError = 'Display error: '+error.message; }
  status.textContent = [message,graphicsError,...[...result.diagnostics].map(([id,problem])=>id+': '+problem),
    'Revision '+result.revision+' · '+result.computed+' evaluated · '+result.reused+' reused'].filter(Boolean).join('\n');
  select(selection);
  requestKernel();
}
function action(fn) {
  try { fn(); } catch (error) { status.textContent = error.message; }
}
opBox.addEventListener('change',()=>rebuildFields(null));
form.addEventListener('submit',event=>{
  event.preventDefault();
  action(()=>{
    const id = idBox.value.trim();
    if (!selection && history.current().features.some(f=>f.id===id)) throw new Error('Feature name already exists');
    if (!Object.hasOwn(fields,opBox.value)) throw new Error('Select a supported operation to edit this feature');
    const params = Object.fromEntries(fields[opBox.value].map(([key])=>[key,Number(form.elements.namedItem(key).value)]));
    const inputs=referenceFields(opBox.value).map((_,i)=>form.elements.namedItem('ref'+i).value);
    history.apply([{type:'put',feature:{id,op:opBox.value,params,inputs}}]);
    selection = id;
    update('Feature saved');
  });
});
q('#new-feature').addEventListener('click',()=>select(null));
q('#delete-feature').addEventListener('click',()=>action(()=>{
  if (!selection) return;
  history.apply([{type:'remove',id:selection}]); selection=null; update('Feature deleted');
}));
q('#undo').addEventListener('click',()=>action(()=>{history.undo();update('Undo');}));
q('#redo').addEventListener('click',()=>action(()=>{history.redo();update('Redo');}));
q('#fit').addEventListener('click',()=>{viewport?.fit();fitPending=kernelStatus.dataset.state==='pending';});
q('#retry-kernel').addEventListener('click',()=>{kernel.restart();currentExact=new Map();renderBodies();requestKernel();});
for(const input of kernelSettings) input.addEventListener('change',()=>{currentExact=new Map();renderBodies();requestKernel();});
showInputs.addEventListener('change',()=>renderBodies());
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
q('#save').addEventListener('click',()=>action(()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(history.current(),null,2)],{type:'application/json'}));
  const a=document.createElement('a'); a.href=url; a.download='local-stress-model.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}));
q('#open').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if (!file) return;
  try {
    const candidate=restoreDocument(await file.text());
    history=createHistory(candidate,historyCapacity); selection=null;
    engine.clear(); kernel.restart(); update('Model opened'); viewport?.fit(); fitPending=true;
  } catch(error) { status.textContent='Open failed: '+error.message; }
  event.target.value='';
});
window.addEventListener('pagehide',event=>{ if (!event.persisted) {kernel.destroy();viewport?.destroy();} });
update('Create a solid or shell, then compose transforms and Boolean features. Show construction bodies to inspect operands.');
