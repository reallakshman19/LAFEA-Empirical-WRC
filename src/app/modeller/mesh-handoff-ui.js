import {mountNativeShellAssembly} from './native-shell-assembly-ui.js';
import {mountNativeShellDesigner} from './native-shell-designer-ui.js';
import {isShellReturn,returnedMeshes} from './mesh-return-format.js';
import {mountMeshDensityComparison} from './mesh-density-comparison.js';
import {projectMeshEngineering} from './mesh-engineering-projection.js';
/** One import session; repeat an audit without parsing the original file again.
 * Current source and request epoch still own all worker replies. */
export function mountMeshHandoff(root,{getDocument,getEvidence,getSnapshot,onOverlay,prepareShellJob}){
 const q=id=>root.querySelector('#'+id),status=q('mesh-return-status'),input=q('mesh-return-file');
 const overlay=q('mesh-return-overlay'),region=q('mesh-return-region'),details=q('mesh-return-details'),reaudit=q('mesh-return-reaudit');
 const assembly=mountNativeShellAssembly(root,{getDocument,getEvidence,getSnapshot,prepareShellJob,onOverlay:(bundle,selection)=>{overlay.checked=!!bundle;onOverlay?.(bundle,selection);}});
 const designer=mountNativeShellDesigner(root,{onOverlay:(bundle,selection)=>{overlay.checked=!!bundle;onOverlay?.(bundle,selection);},getSnapshot,getDocument});
 const densityComparison=mountMeshDensityComparison(details.parentElement);
 let worker=null,receipt=null,loaded=null,epoch=0;
 const show=(text,state)=>{status.textContent=text;status.dataset.state=state;if(state==='pending'||state==='warning')densityComparison.showState(state);};
 const refreshOverlay=()=>onOverlay?.(overlay.checked&&receipt?{meshes:returnedMeshes(receipt.bundle)}:null,region.value);
 overlay.addEventListener('change',refreshOverlay);region.addEventListener('change',refreshOverlay);
 function clearReceipt(){receipt=null;details.replaceChildren();region.replaceChildren(new Option('All returned boundaries',''));refreshOverlay();}
 function cancel(keepComparison=false){if(!keepComparison)densityComparison.clear();assembly.cancel();epoch++;worker?.terminate();worker=null;loaded=null;designer.cancel();clearReceipt();show('Select a mesh handoff JSON for the current model.','idle');}
 function renderReview(r,bundle){
  details.replaceChildren();
  for(const result of r.results){
   const p=document.createElement('p'),c=result.correspondence,a=result.audit;
   p.textContent=result.id+' · '+result.state+' · source '+(result.sourceBound?'matched':'unverified')+' · physical '+(c?.state??'unavailable')+
    (Number.isFinite(c?.surface?.maxDistanceMm)?' · max boundary distance '+c.surface.maxDistanceMm.toPrecision(5)+' mm':'')+
    (Number.isFinite(c?.centroidDistanceMm)?' · centroid difference '+c.centroidDistanceMm.toPrecision(5)+' mm':'')+
    (a?.termination?' · '+a.termination.loops.length+' shell edge loops':'')+(result.reason?' · '+result.reason:'');
   details.append(p);
   if(!isShellReturn(bundle)&&a){
    const size=document.createElement('p');size.dataset.returnedMeshSize=result.id;
    size.textContent=Number.isFinite(a.meshSizeMm)&&a.meshSizeMm>0?'Imported mesh target size: '+a.meshSizeMm+' mm':'Imported mesh target size: not recorded';
    details.append(size);
   }
   for(const x of c?.regions??[]){const row=document.createElement('p');row.textContent=x.id+' · '+x.state+(Number.isFinite(x.maxDistanceMm)?' · '+x.maxDistanceMm.toPrecision(5)+' mm':'');details.append(row);}
   for(const loop of a?.termination?.loops??[]){const row=document.createElement('p');row.textContent=loop.id+' · midpoint '+loop.midLengthMm.toPrecision(6)+' mm · outer '+loop.outerLengthMm.toPrecision(6)+' mm · inner '+loop.innerLengthMm.toPrecision(6)+' mm · condition unassigned';details.append(row);}
  }
  if(r.materialIntersection){const p=document.createElement('p');p.textContent='Material intersection: '+r.materialIntersection.state+(r.materialIntersection.witness?' · '+JSON.stringify(r.materialIntersection.witness):'');details.append(p);}
 }
 function audit(){
  if(!loaded){show('Select a mesh handoff file first.','warning');return;}
  const {bundle,source}=loaded;if(source!==getDocument()){cancel();return;}
  const token=++epoch;worker?.terminate();worker=null;designer.suspend();clearReceipt();
  try{
   const tolerances={areaRelativeTolerance:Number(q('mesh-return-area-tol').value),referenceRelativeTolerance:Number(q('mesh-return-reference-tol').value)};
   if(!isShellReturn(bundle))tolerances.volumeRelativeTolerance=Number(q('mesh-return-volume-tol').value);
   for(const [id,key] of [['mesh-return-spatial-tol','spatialToleranceMm'],['mesh-return-overlap-tol','overlapToleranceMm']]){
    const value=q(id).value;if(value!=='')tolerances[key]=Number(value);
   }
   if(bundle.nodeIdentity==='assembly-global')tolerances.coordinateToleranceMm=Number(q('mesh-return-coordinate-tol').value);
   if(!Object.values(tolerances).every(x=>Number.isFinite(x)&&x>0))throw Error('Enter explicit positive audit tolerances.');
   const current=getEvidence(source,Number.isFinite(tolerances.spatialToleranceMm));
   worker=new Worker(new URL('./mesh-handoff-worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{
    if(token!==epoch||source!==getDocument())return;
    worker?.terminate();worker=null;
    if(data.error){show(data.error,'warning');return;}
    receipt={bundle,review:data.result,tolerances};
    for(const mesh of returnedMeshes(bundle))for(const r of mesh.regions??[])if(r.state==='mapped')region.add(new Option(mesh.bodyId+' · '+r.id,JSON.stringify([mesh.bodyId,r.id])));
    refreshOverlay();const r=data.result,n=r.results.filter(x=>x.state==='audited'&&x.bound).length;
    renderReview(r,bundle);densityComparison.add(receipt);designer.accept(receipt,data.quality);
    const spatialCount=r.results.filter(x=>x.correspondence?.state==='corroborated').length;
    show(n+'/'+r.bodyIds.length+' current body meshes audited. Spatial correspondence '+spatialCount+'/'+r.bodyIds.length+' (finite tessellation witness). '+r.warnings.join(' · ')+' No solver execution.','ready');
   };
   const workerError=message=>{if(token!==epoch||source!==getDocument())return;worker?.terminate();worker=null;show(message,'warning');};
   worker.onerror=event=>workerError(event.message||'Mesh audit worker unavailable');
   worker.onmessageerror=()=>workerError('Mesh audit reply could not be decoded');
   show('Auditing actual mesh connectivity and source ownership…','pending');
   worker.postMessage({bundle,current,tolerances});
  }catch(error){if(token===epoch)show(error.message,'warning');}
 }
 input.addEventListener('change',async()=>{
  const file=input.files[0];if(!file)return;
  input.value='';cancel(true);
  show('Reading the mesh handoff file.','pending');
  const token=epoch,source=getDocument();
  try{const bundle=JSON.parse(await file.text());if(token!==epoch||source!==getDocument())return;loaded={bundle,source};audit();}
  catch(error){if(token===epoch)show(error.message,'warning');}
 });
 reaudit.addEventListener('click',audit);
 q('mesh-return-export').addEventListener('click',()=>{
  if(!receipt){show('Import a mesh handoff to inspect and export.','warning');return;}
  const snapshot=getSnapshot(getDocument()),out={schema:'local-stress-engineering-mesh-handoff/1',...receipt,engineering:snapshot,meshEngineering:projectMeshEngineering(receipt.bundle,receipt.review,snapshot),designerIntent:designer.getIntent(),solverReady:false};
  const url=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='local-stress-engineering-mesh-handoff.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 return {cancel};
}
