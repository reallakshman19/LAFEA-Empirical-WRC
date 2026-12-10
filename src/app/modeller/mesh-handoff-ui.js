/** External mesher return is audited in a separate worker, never auto-solved. */
export function mountMeshHandoff(root,{getDocument,getEvidence,getSnapshot}){
  const q=id=>root.querySelector('#'+id),status=q('mesh-return-status'),input=q('mesh-return-file');
  let worker=null,receipt=null,epoch=0;
  function cancel(){epoch++;worker?.terminate();worker=null;receipt=null;status.dataset.state='idle';status.textContent='Select a mesh handoff JSON for the current model.';}
  const show=(text,state)=>{status.textContent=text;status.dataset.state=state;};
  input.addEventListener('change',async()=>{
    cancel();const file=input.files[0];if(!file)return;
    const token=epoch,source=getDocument();
    try{
      const bundle=JSON.parse(await file.text());if(token!==epoch||source!==getDocument())return;
      const tolerances={volumeRelativeTolerance:Number(q('mesh-return-volume-tol').value),areaRelativeTolerance:Number(q('mesh-return-area-tol').value),referenceRelativeTolerance:Number(q('mesh-return-reference-tol').value)};
      if(bundle.nodeIdentity==='assembly-global')tolerances.coordinateToleranceMm=Number(q('mesh-return-coordinate-tol').value);
      if(!Object.values(tolerances).every(x=>Number.isFinite(x)&&x>0))throw Error('Enter explicit positive audit tolerances.');
      const current=getEvidence(source);
      worker=new Worker(new URL('./mesh-handoff-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        if(token!==epoch||source!==getDocument())return;
        worker?.terminate();worker=null;
        if(data.error){show(data.error,'warning');return;}
        receipt={bundle,review:data.result,tolerances};
        const r=data.result,n=r.results.filter(x=>x.state==='audited'&&x.bound).length;
        show(n+'/'+r.bodyIds.length+' current body meshes audited. '+r.warnings.join(' · ')+' No solver execution.','ready');
      };
      worker.onerror=event=>{if(token!==epoch)return;worker?.terminate();worker=null;show(event.message||'Mesh audit worker unavailable','warning');};
      show('Auditing actual mesh connectivity and source ownership…','pending');
      worker.postMessage({bundle,current,tolerances});
    }catch(error){if(token===epoch)show(error.message,'warning');}
  });
  q('mesh-return-export').addEventListener('click',()=>{
    if(!receipt){show('Import a mesh handoff to inspect and export.','warning');return;}
    const snapshot=getSnapshot(getDocument()),out={schema:'local-stress-engineering-mesh-handoff/1',...receipt,engineering:snapshot,solverReady:false};
    const url=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'})),a=document.createElement('a');
    a.href=url;a.download='local-stress-engineering-mesh-handoff.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  return {cancel};
}
