import {isShellReturn,returnedMeshes} from './mesh-return-format.js';
import {projectMeshEngineering} from './mesh-engineering-projection.js';
/** External mesher return is audited in a separate worker, never auto-solved. */
export function mountMeshHandoff(root,{getDocument,getEvidence,getSnapshot,onOverlay}){
  const q=id=>root.querySelector('#'+id),status=q('mesh-return-status'),input=q('mesh-return-file');
  let worker=null,receipt=null,epoch=0;
  const overlay=q('mesh-return-overlay'),region=q('mesh-return-region');
  const refreshOverlay=()=>onOverlay?.(overlay.checked&&receipt?{meshes:returnedMeshes(receipt.bundle)}:null,region.value);
  overlay.addEventListener('change',refreshOverlay);region.addEventListener('change',refreshOverlay);
  function cancel(){epoch++;worker?.terminate();worker=null;receipt=null;region.replaceChildren(new Option('All returned boundaries',''));refreshOverlay();status.dataset.state='idle';status.textContent='Select a mesh handoff JSON for the current model.';}
  const show=(text,state)=>{status.textContent=text;status.dataset.state=state;};
  input.addEventListener('change',async()=>{
    cancel();const file=input.files[0];if(!file)return;
    const token=epoch,source=getDocument();
    try{
      const bundle=JSON.parse(await file.text());if(token!==epoch||source!==getDocument())return;
      const tolerances={areaRelativeTolerance:Number(q('mesh-return-area-tol').value),referenceRelativeTolerance:Number(q('mesh-return-reference-tol').value)};
      if(!isShellReturn(bundle))tolerances.volumeRelativeTolerance=Number(q('mesh-return-volume-tol').value);
      const spatial=q('mesh-return-spatial-tol').value;
      if(spatial!=='')tolerances.spatialToleranceMm=Number(spatial);
      if(bundle.nodeIdentity==='assembly-global')tolerances.coordinateToleranceMm=Number(q('mesh-return-coordinate-tol').value);
      if(!Object.values(tolerances).every(x=>Number.isFinite(x)&&x>0))throw Error('Enter explicit positive audit tolerances.');
      const current=getEvidence(source);
      worker=new Worker(new URL('./mesh-handoff-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        if(token!==epoch||source!==getDocument())return;
        worker?.terminate();worker=null;
        if(data.error){show(data.error,'warning');return;}
        receipt={bundle,review:data.result,tolerances};
        region.replaceChildren(new Option('All returned boundaries',''));
        for(const mesh of returnedMeshes(bundle))for(const r of mesh.regions??[])if(r.state==='mapped')region.add(new Option(mesh.bodyId+' · '+r.id,JSON.stringify([mesh.bodyId,r.id])));
        refreshOverlay();
        const r=data.result,n=r.results.filter(x=>x.state==='audited'&&x.bound).length;
        const spatialCount=r.results.filter(x=>x.correspondence?.state==='corroborated').length;
        show(n+'/'+r.bodyIds.length+' current body meshes audited. Spatial correspondence '+spatialCount+'/'+r.bodyIds.length+' (finite tessellation witness). '+r.warnings.join(' · ')+' No solver execution.','ready');
      };
      worker.onerror=event=>{if(token!==epoch)return;worker?.terminate();worker=null;show(event.message||'Mesh audit worker unavailable','warning');};
      show('Auditing actual mesh connectivity and source ownership…','pending');
      worker.postMessage({bundle,current,tolerances});
    }catch(error){if(token===epoch)show(error.message,'warning');}
  });
  q('mesh-return-export').addEventListener('click',()=>{
    if(!receipt){show('Import a mesh handoff to inspect and export.','warning');return;}
    const snapshot=getSnapshot(getDocument()),out={schema:'local-stress-engineering-mesh-handoff/1',...receipt,engineering:snapshot,meshEngineering:projectMeshEngineering(receipt.bundle,receipt.review,snapshot),solverReady:false};
    const url=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'})),a=document.createElement('a');
    a.href=url;a.download='local-stress-engineering-mesh-handoff.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  return {cancel};
}
