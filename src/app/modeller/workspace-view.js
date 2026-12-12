const key='lafea/modeller/view/v1';
const views=['three','engineering','unrolled','split','drawing'];
const scaleSteps=[0.8,1,1.25,1.5,2];
function restore(){try{return JSON.parse(localStorage.getItem(key))??{};}catch{return {};}}
export function mountWorkspace(root,{fit3d,onWorkflow=()=>{}}){
 const q=s=>root.querySelector(s),layout=q('#workspace-layout'),pane=q('.model-drawing-pane'),view=q('.model-views');
 const slider=q('#canvas-height'),zoom=q('#drawing-zoom'),zoomReadout=q('#drawing-zoom-level'),fit=q('#fit');
 const tabs=[...root.querySelectorAll('[data-view-tab]')],saved=restore(),state={layout:views.includes(saved.layout)?saved.layout:'split',engineering:1,unrolled:1,drawing:1,split:1};
 for(const k of ['engineering','unrolled','drawing','split'])if(scaleSteps.includes(saved[k]))state[k]=saved[k];
 if(Number.isInteger(saved.splitShare)&&saved.splitShare>=30&&saved.splitShare<=70)slider.value=saved.splitShare;
 const positions={};
 const workflowTabs=[...root.querySelectorAll('[data-workflow]')],drawer=q('#workspace-results');
 let activeWorkflow='input',lastWork='input';
 function selectWorkflow(value){
  if(value!=='results')lastWork=value;
  activeWorkflow=value;root.dataset.activeWorkflow=value;drawer.open=value==='results';
  for(const tab of workflowTabs){
   const active=tab.dataset.workflow===value;
   tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
   q('#'+tab.getAttribute('aria-controls')).hidden=!active;
  }
  onWorkflow(value);
 }
 for(const tab of workflowTabs){
  tab.addEventListener('click',()=>selectWorkflow(tab.dataset.workflow));
  tab.addEventListener('keydown',event=>{
   const index=workflowTabs.indexOf(tab),n=workflowTabs.length;
   const next={ArrowLeft:(index+n-1)%n,ArrowRight:(index+1)%n,Home:0,End:n-1}[event.key];
   if(next===undefined)return;event.preventDefault();
   const target=workflowTabs[next];selectWorkflow(target.dataset.workflow);target.focus();
  });
 }
 q('#analysis-wrc-results').onclick=()=>selectWorkflow('results');
 drawer.addEventListener('toggle',()=>{
  if(drawer.open!==(activeWorkflow==='results'))selectWorkflow(drawer.open?'results':lastWork);
 });
 selectWorkflow('input');
 const persist=()=>{try{localStorage.setItem(key,JSON.stringify({...state,splitShare:+slider.value}));}catch{/* optional view settings */}};
 function setZoom(){
  const k=state.layout;view.style.setProperty('--drawing-zoom',String(state[k]??1));
  zoomReadout.value=Math.round((state[k]??1)*100)+'%';
  q('#drawing-smaller').disabled=(state[k]??1)<=scaleSteps[0];
  q('#drawing-larger').disabled=(state[k]??1)>=scaleSteps.at(-1);
 }
 function setLayout(value){
  if(!views.includes(value))return;
  if(view.dataset.layout)positions[state.layout]=[pane.scrollTop,pane.scrollLeft];
  if(state.layout!==value||!view.dataset.layout)q('#unrolled-panel').open=value==='unrolled'||value==='drawing';
  state.layout=value;layout.value=value;view.dataset.layout=value;
  const three=value==='three'||value==='split';
  for(const el of root.querySelectorAll('[data-only-3d]'))el.hidden=!three;
  q('#share-3d').hidden=value!=='split';zoom.hidden=value==='three';
  fit.textContent=value==='split'?'Fit both':'Fit';
  fit.setAttribute('aria-label','Fit');
  for(const tab of tabs){
   const active=tab.dataset.viewTab===value;tab.setAttribute('aria-pressed',String(active));
  }
  setZoom();persist();
  const [top,left]=positions[value]??[0,0];pane.scrollTop=top;pane.scrollLeft=left;
 }
 for(const tab of tabs)tab.addEventListener('click',()=>setLayout(tab.dataset.viewTab));
 layout.addEventListener('change',()=>setLayout(layout.value));
 slider.addEventListener('input',()=>{view.style.setProperty('--split',slider.value+'%');persist();});
 view.style.setProperty('--split',slider.value+'%');setLayout(state.layout);
 function zoomBy(delta){
  const k=state.layout;if(k==='three')return;
  const next=scaleSteps[scaleSteps.indexOf(state[k])+delta];if(next==null)return;
  state[k]=next;setZoom();persist();
 }
 q('#drawing-smaller').onclick=()=>zoomBy(-1);q('#drawing-larger').onclick=()=>zoomBy(1);
 fit.onclick=()=>{
  const k=state.layout;
  if(k==='three'||k==='split')fit3d();
  if(k!=='three'){state[k]=1;setZoom();pane.scrollTo(0,0);persist();}
 };
 return {setLayout};
}