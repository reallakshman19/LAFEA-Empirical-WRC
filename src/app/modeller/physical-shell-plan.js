import {localLoadPlan} from './local-loads.js';
import {preparePhysicalShell} from './physical-shell.js';
import {createPhysicalShellRunner} from './physical-shell-run.js';
const runner=createPhysicalShellRunner();
export const cancelPhysicalShell=()=>runner.cancel();

/** Generate on explicit request; do not regenerate a mesh on every load-only edit. */
export function physicalShellPlans(model,values){
  const byId=new Map(model.features.map(f=>[f.id,f]));
  const loads=new Map(localLoadPlan(model,values).map(l=>[l.id,l]));
  return model.features.filter(f=>values.get(f.id)?.kind==='physical-shell').map(f=>{
    const lc=byId.get(f.inputs[0]),w=byId.get(lc?.inputs[0]),trim=byId.get(w?.inputs[0]),placed=byId.get(trim?.inputs[0]);
    return {id:f.id,load:loads.get(f.inputs[0]),settings:values.get(f.id),host:values.get(trim?.inputs[1]),tube:values.get(placed?.inputs[0]),placement:placed?.params,intent:w?.params.intent,sourceIds:{host:w?.inputs[1],nativeHost:trim?.inputs[1],attachment:trim?.id,weld:w?.id,load:lc?.id}};
  });
}
export function buildPhysicalShell(plan){
  if(!plan.placement||!plan.load)throw Error('Local shell source unavailable');
  return {...preparePhysicalShell(plan.host,plan.placement,plan.tube,plan.intent,plan.load,plan.settings),sourceIds:plan.sourceIds};
}
export function renderPhysicalShells(summary,model,values){
  runner.cancel();
  for(const plan of physicalShellPlans(model,values)){
    const row=document.createElement('div'),status=document.createElement('p'),button=document.createElement('button');
    row.dataset.physicalShell=plan.id;row.dataset.state='not-built';
    status.textContent=plan.id+': Prepare native midsurfaces, separate offset interface pairs and conservative free-end forces. Not a solved or coupled FE model.';
    button.type='button';button.textContent='Prepare and download shell mesh: '+plan.id;
    row.append(status,button);summary.append(row);
    runner.attach(row,()=>buildPhysicalShell(plan));
    button.onclick=()=>{
      try{
        const mesh=buildPhysicalShell(plan),url=URL.createObjectURL(new Blob([JSON.stringify(mesh,null,2)],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download=plan.id+'-shell-preparation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        row.dataset.state='prepared';row.dataset.nodes=String(mesh.nodes.length);row.dataset.elements=String(mesh.elements.length);
        status.textContent=plan.id+': '+mesh.nodes.length+' nodes, '+mesh.elements.length+' triangular facets, '+mesh.interfacePairs.length+' offset interface pairs. '+mesh.limitations.join(' · ');
      }catch(error){row.dataset.state='unavailable';status.textContent=plan.id+': '+error.message;}
    };
  }
}
