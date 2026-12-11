import {selectQualityFacets} from './native-shell-result-map.js';
import {linkedShellMaterial,linkedShellSupport} from './native-shell-intent-transfer.js';
import {mountTranslationControls} from './translation-restraint-ui.js';
import {copiedSupport} from './support-source.js';
import {copiedMaterial} from './material-source.js';
import {boundaryRoles,boundaryConditions,resolveBoundaryIntent} from './boundary-intent.js';
const num=e=>e.value.trim()===''?null:Number(e.value);
const list=(el,items,placeholder)=>{const old=el.value;el.replaceChildren(new Option(placeholder,''),...items.map(([id,label])=>new Option(label,id)));if(items.some(([id])=>id===old))el.value=old;};
export function shellMeshSettings(workspace){
 const bodies=workspace.bodies.filter(e=>e.targetMeshSizeMm!=null);
 if(!bodies.length)throw Error('Enter at least one per-body shell mesh size');
 const first=bodies[0].bundle;
 if(bodies.some(e=>e.bundle.sourceBinding!==first.sourceBinding||e.bundle.sourceRevision!==first.sourceRevision||!Number.isFinite(e.targetMeshSizeMm)||e.targetMeshSizeMm<=0))throw Error('Per-body sizes require one exact source and positive values');
 return {schema:'native-shell-mesh-settings/1',sourceBinding:first.sourceBinding,sourceRevision:first.sourceRevision,bodySizes:Object.fromEntries(bodies.map(e=>[e.bundle.bodyId,e.targetMeshSizeMm]))};
}
export function mountAssemblyBodyEditor(root,{workspace,observation,mutate,getSnapshot,getDocument,onOverlay,show,download}){
 const q=id=>root.querySelector('#assembly-'+id),body=q('edit-body'),loop=q('edit-loop'),role=q('edit-role'),condition=q('edit-condition');
 const translation=mountTranslationControls(condition);let supportSource=null,materialSource=null;
 const entry=()=>workspace().bodies.find(e=>e.bundle.bodyId===body.value),obs=()=>observation(body.value);
 const keys=['rx','ry','rz','fx','fy','fz','mx','my','mz'],fields=keys.map(k=>q('edit-'+k));
 for(const r of boundaryRoles)role.add(new Option(r,r));for(const c of boundaryConditions)condition.add(new Option(c,c));
 const chooseLoop=()=>{
  const a=entry()?.intent.boundaries.find(a=>a.loopId===loop.value);
  role.value=a?.role??'unassigned';condition.value=a?.condition??'unassigned';translation.set(a?.fixedTranslations);supportSource=a?.modellerSupport??null;
  const vals=[...(a?.reference??[null,null,null]),...(a?.force??[null,null,null]),...(a?.moment??[null,null,null])];fields.forEach((el,i)=>el.value=vals[i]??'');
 };
 function refreshBody(){
  const e=entry(),i=e?.intent??{},o=obs(),a=o?.review.results[0]?.audit;
  materialSource=i.modellerMaterial??null;q('edit-material').value=i.materialLabel??'';q('edit-e').value=i.elasticModulus??'';q('edit-nu').value=i.poissonRatio??'';q('edit-thickness').value=i.nominalThicknessMm??'';
  q('edit-reference-mode').value=i.referenceMode??'native-reference';q('edit-wall-side').value=i.pressureWallSide??'reference';q('edit-pressure-sense').value=i.pressureSense??'';q('edit-pressure').value=i.pressure??'';q('edit-size').value=e?.targetMeshSizeMm??'';
  list(loop,(o?.loops??[]).map(l=>[l.id,l.id+' · '+(i.boundaries?.find(x=>x.loopId===l.id)?.role??'unassigned')]),'Select boundary');
  const snapshot=e?getSnapshot(getDocument()):{assignments:[],geometryTransfers:[]},assignments=snapshot.assignments.filter(x=>x.target===body.value);
  q('edit-evidence').textContent=(a?'Native thickness '+a.minThicknessMm+'–'+a.maxThicknessMm+' mm. ':'Native audit unavailable. ')+(assignments.length===1?'CAD assignment: '+assignments[0].material+' / '+assignments[0].thicknessMm+' mm':assignments.length?'Multiple CAD assignments; no precedence assumed.':'No CAD material assignment.');
  list(q('edit-load'),snapshot.geometryTransfers.filter(x=>x.state==='mapped'&&[x.sourceIds?.host,x.sourceIds?.attachment].includes(body.value)).map(x=>[x.id,x.id]),'Select mapped load');
  chooseLoop();
 }
 body.onchange=refreshBody;loop.onchange=chooseLoop;
 q('edit-copy-cad').onclick=()=>{const a=getSnapshot(getDocument()).assignments.filter(x=>x.target===body.value);if(a.length!==1){show('Unique CAD material assignment unavailable');return;}q('edit-material').value=a[0].material;q('edit-thickness').value=a[0].thicknessMm;try{const m=linkedShellMaterial(getSnapshot(getDocument()),body.value,obs()?.review);q('edit-material').value=m.materialLabel;q('edit-e').value=m.elasticModulus;q('edit-nu').value=m.poissonRatio;materialSource=copiedMaterial(m,entry().bundle);show('Linked material properties copied; save explicit body intent. Native wall thickness remains authoritative.');}catch(error){show('CAD label and nominal thickness copied; linked properties not adopted: '+error.message+'. Review explicit E and Poisson ratio.');}};
 q('edit-copy-load').onclick=()=>{const t=getSnapshot(getDocument()).geometryTransfers.find(x=>x.id===q('edit-load').value&&x.state==='mapped'&&[x.sourceIds?.host,x.sourceIds?.attachment].includes(body.value));if(!t?.global||!t.reference){show('Select current mapped body load');return;}const g=t.global;[...t.reference,g.Fx,g.Fy,g.Fz,g.Mx,g.My,g.Mz].forEach((v,i)=>fields[i].value=v);condition.value='wrench';translation.set();show('Signed junction load copied at source reference. Select explicit boundary role and save.');};
 q('edit-save-body').onclick=()=>mutate(()=>{
  const e=entry();if(!e)throw Error('Select body');
  const nominalThicknessMm=num(q('edit-thickness')),targetMeshSizeMm=num(q('edit-size'));
  if([nominalThicknessMm,targetMeshSizeMm].some(v=>v!==null&&(!Number.isFinite(v)||v<=0)))throw Error('Positive nominal thickness and mesh size or leave unset');
  Object.assign(e.intent,{...(materialSource?{modellerMaterial:materialSource}:{}),materialLabel:q('edit-material').value.trim(),elasticModulus:num(q('edit-e')),poissonRatio:num(q('edit-nu')),nominalThicknessMm,referenceMode:q('edit-reference-mode').value,pressureWallSide:q('edit-wall-side').value,pressureSense:q('edit-pressure-sense').value,pressure:num(q('edit-pressure'))});e.targetMeshSizeMm=targetMeshSizeMm;
  show('Body intent saved; native wall thickness remains authoritative. Draft can be incomplete.');
 });
 const supportButton=document.createElement('button');supportButton.type='button';supportButton.textContent='Copy mapped modeller support';q('edit-save-boundary').before(supportButton);supportButton.onclick=()=>{try{const s=linkedShellSupport(getSnapshot(getDocument()),body.value,loop.value,obs()?.review);condition.value=s.condition;translation.set(s.fixedTranslations);supportSource=copiedSupport(s,entry().bundle,loop.value);show('Copied '+s.intentId+' from '+s.regionId+'; select explicit boundary role and save. Shell rotations remain free.');}catch(e){show(e.message);}};
 q('edit-save-boundary').onclick=()=>mutate(()=>{
  const e=entry(),o=obs(),id=loop.value;if(!e||!o?.loops.some(l=>l.id===id))throw Error('Inspect and select current boundary');
  const [rx,ry,rz,fx,fy,fz,mx,my,mz]=fields.map(num),a={loopId:id,role:role.value,condition:condition.value,...translation.value(),...(supportSource?{modellerSupport:supportSource}:{}),reference:[rx,ry,rz],force:[fx,fy,fz],moment:[mx,my,mz]};
  if(a.condition==='wrench'&&![rx,ry,rz,fx,fy,fz,mx,my,mz].every(Number.isFinite))throw Error('Enter all nine signed load/reference values');
  resolveBoundaryIntent(o.loops,[a]);e.intent.boundaries=[...e.intent.boundaries.filter(x=>x.loopId!==id),a];show('Boundary intent updated.');
 });
 q('edit-highlight').onclick=()=>{const e=entry(),l=obs()?.loops.find(l=>l.id===loop.value);if(!e||!l){show('Inspect and select boundary');return;}onOverlay({meshes:[{bodyId:e.bundle.bodyId,nodes:e.bundle.nodes,boundaryTriangles:e.bundle.triangles,regions:[],boundaryLoops:[l]}]},JSON.stringify([e.bundle.bodyId,l.id,'loop']));};
 q('edit-quality-highlight').onclick=()=>{
  try{const e=entry();if(!e)throw Error('Select body');const result=selectQualityFacets(e.bundle,obs()?.quality,num(q('edit-quality-threshold')));
  onOverlay({meshes:[{bodyId:e.bundle.bodyId,nodes:e.bundle.nodes,boundaryTriangles:result.indices.map(i=>e.bundle.triangles[i]),regions:[],qualityHighlight:true}]},'');
  show(result.indices.length+'/'+result.total+' facets below selected quality threshold; minimum '+(result.minimum??'unavailable')+'. Enter an explicit target mesh size and export settings to remesh.');
  }catch(e){show(e.message);}
 };
 q('edit-mesh-settings').onclick=()=>{try{download('native-shell-mesh-settings.json',shellMeshSettings(workspace()));show('Settings exported for native_midwall_mesh.py --workspace-settings.');}catch(e){show(e.message);}};
 return {refresh(){list(body,workspace().bodies.map(e=>[e.bundle.bodyId,e.bundle.bodyId]),'Select shell body');refreshBody();}};
}
