import {physicalShellPlans} from './physical-shell-source.js';
export {physicalShellPlans} from './physical-shell-source.js';
import {physicalShellFields,physicalShellOptionalFields} from './physical-shell.js';
import {buildPhysicalShell} from './physical-shell-build.js';
export {buildPhysicalShell} from './physical-shell-build.js';
import {LOAD_DIRECTION} from './local-loads.js';
import {localShellStudy} from './physical-shell-study.js';
import {createPhysicalShellRunner} from './physical-shell-run.js';
const runner=createPhysicalShellRunner();
export const cancelPhysicalShell=()=>runner.cancel();

export function renderPhysicalShells(summary,model,values){
  runner.cancel();
  for(const plan of physicalShellPlans(model,values)){
    const row=document.createElement('div'),status=document.createElement('p'),button=document.createElement('button');
    row.dataset.physicalShell=plan.id;row.dataset.state='not-built';
    status.textContent=plan.id+': shell FE of the whole host and the attachment on their mid-walls, joined by rigid offsets, with the load at the attachment\'s free end. '+LOAD_DIRECTION+' The download is the mesh alone, not a result. '+plan.engineering.warnings.join(' · ');
    button.type='button';button.textContent='Prepare and download shell mesh: '+plan.id;
    row.append(status,button);summary.append(row);
    const {settings,load}=plan;
    runner.attach(row,()=>localShellStudy(plan,(s,beyond)=>buildPhysicalShell({...plan,settings:s},beyond)),{id:plan.id,plan:{host:plan.host,intent:plan.intent,settings},revision:plan.sourceRevision,notes:plan.engineering.warnings.join('. '),
      inputs:[...physicalShellFields.map(([k,label])=>[label,settings[k]]),...physicalShellOptionalFields.map(([k,label])=>[label,k==='beyondEnds'?settings[k]:settings.limits[k]]),['Host ends',settings.boundary],['Pressure thrust',settings.thrustBasis],['Attachment',plan.intent],['Host section (outer and inner radius, mm)',plan.host?.section],['Host path',plan.host?.path],['Attachment section (outer and inner radius, mm)',plan.tube?.section],['Attachment path',plan.tube?.path],['Placement',plan.placement],['Loads at the junction on the pipe, model axes (N, N·mm)',load?.global]]});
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
