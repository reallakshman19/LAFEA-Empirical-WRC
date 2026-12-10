import '../theme.css';
import './modeller.css';
import { createDocument, createEvaluator, createHistory, restoreDocument } from './document.js';
import { operations } from './analytic-operations.js';
import { mountViewport } from './viewport.js';

const fields = Object.freeze({
  annulus: [['outerRadius','Outer radius (mm)'],['thickness','Thickness (mm)']],
  'line-path': [['length','Length (mm)']],
  'arc-path': [['radius','Bend radius (mm)'],['angle','Bend angle (degrees)']],
  'sweep-annulus': [],
  'sphere-shell': [['outerRadius','Outer radius (mm)'],['thickness','Thickness (mm)']]
});
const labels = {'annulus':'Annular section','line-path':'Straight path','arc-path':'Circular path','sweep-annulus':'Sweep section along path','sphere-shell':'Spherical shell'};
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
  node.append(label,input);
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
  if (opBox.value !== 'sweep-annulus') return;
  for (const [index,label,allowed] of [[0,'Section',['annulus']],[1,'Path',['line-path','arc-path']]]) {
    const input = document.createElement('select');
    input.name = 'ref'+index; input.required = true;
    input.add(new Option('Select feature',''));
    for (const candidate of history.current().features) {
      if (allowed.includes(candidate.op)) input.add(new Option(candidate.id,candidate.id));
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
  try { if (viewport) { viewport.sync(result.values,displaySegments); graphicsError=''; } } catch(error) { graphicsError = 'Display error: '+error.message; }
  status.textContent = [message,graphicsError,...[...result.diagnostics].map(([id,problem])=>id+': '+problem),
    'Revision '+result.revision+' · '+result.computed+' evaluated · '+result.reused+' reused'].filter(Boolean).join('\n');
  select(selection);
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
    const inputs = opBox.value==='sweep-annulus' ? [form.elements.ref0.value,form.elements.ref1.value] : [];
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
q('#fit').addEventListener('click',()=>viewport?.fit());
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
    engine.clear(); update('Model opened'); viewport?.fit();
  } catch(error) { status.textContent='Open failed: '+error.message; }
  event.target.value='';
});
window.addEventListener('pagehide',event=>{ if (!event.persisted) viewport?.destroy(); });
update('Create an annular section and path, then sweep; or create a spherical shell.');
