import {shellMesherJobPacket} from './native-shell-mesher-job.js';
import {mountMeshSizeAdvisory} from './mesh-size-advisory.js';
import {mountMeshIntent} from './mesh-intent-ui.js';
import {mountMeshHandoffSummary} from './mesh-handoff-summary.js';
import {preparationRequest,preparationMatches,preparationPacket,shellMatchesSelectedBodies} from './mesh-preparation.js';
import {buildPhysicalShell} from './physical-shell-plan.js';
/** Capture immutable source document; edits never silently export stale geometry. */
export function mountMeshPreparation(root,{getDocument,getBodyIds,submit,getSnapshot,getHealth,applyIntent}){
  const q=id=>root.querySelector('#'+id),state=q('prepare-status');
  let token=0,pending=null;
  mountMeshSizeAdvisory(root,getSnapshot,getDocument);
  const handoff=mountMeshHandoffSummary(q('mesh-preparation'),{getDocument,getSnapshot,getHealth,getBodyIds});
  const intent=mountMeshIntent(q('mesh-preparation'),{getDocument,getSnapshot,apply:applyIntent});
  const show=(message,kind='idle')=>{state.textContent=message;state.dataset.state=kind;};
  function cancel(message='Geometry preparation canceled by a model or kernel settings change.'){
    if(pending){pending=null;show(message,'warning');}
  }
  function download(value,name,type){
    const url=URL.createObjectURL(new Blob([value],{type})),a=document.createElement('a');
    a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  q('prepare-load-regions').onclick=()=>{
    const source=getDocument(),select=q('prepare-local-region'),ids=new Set(getBodyIds(q('prepare-scope').value));
    select.replaceChildren(new Option('None',''));
    for(const r of getSnapshot(source).regionOwnership)if(r.state==='mapped'&&ids.has(r.target))select.add(new Option(r.id+' · '+r.target,r.id));
    handoff.refresh();
  };
  q('prepare-geometry').addEventListener('click',()=>{
    handoff.clear();
    try{
      const source=getDocument(),format=q('prepare-format').value;
      const request=preparationRequest({revision:source.revision,bodyIds:getBodyIds(q('prepare-scope').value),idealization:q('prepare-idealization').value,meshSizeMm:q('prepare-size').value===''?null:Number(q('prepare-size').value),format,includeShell:q('prepare-shell').checked,token:++token});
      let localSizing=null;const regionId=q('prepare-local-region').value;
      if(regionId){const r=getSnapshot(source).regionOwnership.find(x=>x.id===regionId&&x.state==='mapped'&&request.bodyIds.includes(x.target));
        const sizeMm=Number(q('prepare-local-size').value),distanceMm=Number(q('prepare-local-distance').value);
        if(request.idealization==='solid'&&r&&[sizeMm,distanceMm].every(v=>Number.isFinite(v)&&v>0))localSizing={regionId,bodyId:r.target,sizeMm,distanceMm};
        else localSizing={regionId,warning:'Local solid refinement not applied: choose current solid region and explicit positive size/distance.'};
      }
      pending={request,source,localSizing,setup:handoff.setup()};show('Preparing native STEP geometry for '+request.bodyIds.length+' body/bodies…','pending');submit(request);
    }catch(error){pending=null;show(error.message,'warning');}
  });
  return {cancel,readiness:snapshot=>handoff.readiness(snapshot),refreshHandoff(){handoff.refresh();intent.refresh();},prepareShellJob(job,bodyIds){
    const source=getDocument();
    try{const request=preparationRequest({revision:source.revision,bodyIds:bodyIds.length?bodyIds:getBodyIds('visible'),idealization:'shell',meshSizeMm:job.baseSizeMm,format:'packet',includeShell:false,token:++token});
      pending={request,source,job};show('Preparing combined native CAD and shell mesher job…','pending');submit(request);
    }catch(error){pending=null;show(error.message,'warning');throw error;}
  },accept(response){
    if(!pending||!response)return;
    const {request,source,localSizing,job,setup}=pending;
    if(response.token!==request.token)return;
    pending=null;
    if(source!==getDocument()||!preparationMatches(request,response,source)){show('Model changed; request a current geometry export.','warning');return;}
    try{
      if(request.format==='step'){
        const body=response.bodies.find(b=>b.id===request.bodyIds[0]);
        if(body?.state!=='exported')throw Error(body?.reason??'Native STEP unavailable');
        download(body.step,'local-stress-body.step','application/STEP');show('Native STEP body downloaded.','ready');return;
      }
      const snapshot=getSnapshot(source),shellMeshes=[],warnings=[];
      if(request.includeShell){
        const selected=new Set(request.bodyIds);
        for(const plan of snapshot.physicalShellInputs){
          if(!shellMatchesSelectedBodies(plan,selected,request.revision)){if(plan.physicalBodyIds===null)warnings.push(plan.id+': selected native physical body identity is unresolved; standalone preparation remains available where supported.');continue;}
          try{shellMeshes.push(buildPhysicalShell(plan));}catch(error){warnings.push(plan.id+': '+error.message);}
        }
        if(!shellMeshes.length)warnings.push('No supported configured shell preparation for the selected bodies.');
      }
      const packet=preparationPacket(request,response,{...snapshot,warnings:[...snapshot.warnings,...warnings]},shellMeshes);
      if(localSizing){if(localSizing.warning)packet.warnings.push(localSizing.warning);else packet.localSizing=[localSizing];}
      const exported=job?shellMesherJobPacket(packet,job):packet;
      download(JSON.stringify(exported,null,2),job?'native-shell-mesher-job.json':'local-stress-mesh-preparation.json','application/json');
      if(!job)handoff.accept(packet,source,setup);
      show(packet.bodies.filter(b=>b.state==='exported').length+'/'+packet.bodies.length+' native bodies, '+packet.regions.filter(r=>r.state==='exported').length+' physical regions, '+packet.shellPreparations.length+' supported shell preparations exported. '+packet.warnings.length+' advisory warnings. Not a general solver-ready mesh.','ready');
    }catch(error){show(error.message,'warning');}
  }};
}
