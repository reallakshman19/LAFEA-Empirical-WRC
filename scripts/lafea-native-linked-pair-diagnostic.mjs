/** Actual native penetrating cylinder/nozzle returns. Four explicit cases per density.
 * Local host cut remains explicitly fixed, attachment remote end linked free.
 * No automatic thrust or general code/stress acceptance. */
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {inspectShellAssembly,buildNativeShellAssembly} from '../src/app/modeller/native-shell-assembly.js';
import {nativeReturnedJointCandidates} from '../src/app/modeller/native-shell-initial-joint.js';
import {linkedShellMaterial,linkedShellSupport,linkedShellPressure,adoptLinkedPressure} from '../src/app/modeller/native-shell-intent-transfer.js';
import {copiedMaterial} from '../src/app/modeller/material-source.js';
import {copiedSupport} from '../src/app/modeller/support-source.js';
import {solveOffsetShellCases} from '../src/app/modeller/physical-shell-solve.js';
const root=process.argv[2];if(!root)throw Error('Actual paired return directory required');
const rows=JSON.parse(await readFile(join(root,'paired-matrix.json'),'utf8')).filter(r=>r.family==='cylinder'&&r.intent==='penetration'&&!r.study),results=[];
assert.equal(rows.length,3);assert.equal(new Set(rows.map(r=>r.densityIndex)).size,3);
const near=(a,b,t=1e-6)=>Math.abs(a-b)<=t*Math.max(1,Math.abs(b));
for(const row of rows){
 const report={density:row.densityIndex,meshSizeMm:row.meshSizeMm,state:'unresolved'};
 try{
  assert.equal(row.state,'paired',row.reason);const packet=JSON.parse(await readFile(row.input,'utf8')),batch=JSON.parse(await readFile(row.batch,'utf8')),current=packet.current,snapshot=packet.engineering,meta=packet.benchmark;
  const tolerances={areaRelativeTolerance:.03,referenceRelativeTolerance:.0001,spatialToleranceMm:.5};
  const workspace={schema:'native-shell-assembly-workspace/1',bodies:batch.bundles.map(bundle=>({bundle,intent:{boundaries:[]}})),joints:[],cases:[],tolerances};
  const observed=inspectShellAssembly(workspace,current,tolerances),candidates=nativeReturnedJointCandidates(workspace,observed,.03);
   report.sourceAudit=observed.map(o=>({bodyId:o.bodyId,sourceBound:o.review.results[0].sourceBound,bound:o.review.results[0].bound,correspondence:o.review.results[0].correspondence,warnings:o.review.warnings,loops:o.loops.map(l=>({id:l.id,nodes:l.nodeIds.length})),regions:o.regions.map(r=>({id:r.id,facets:r.facetIds.length})),nativeTraces:workspace.bodies.find(e=>e.bundle.bodyId===o.bodyId).bundle.nativeJointTraces?.map(t=>({jointId:t.jointId,state:t.state,traceTopology:t.traceTopology,nodes:t.nodeIds?.length}))}));
  assert.equal(candidates.length,1,'Inspect sourceAudit: physical wall witness and native station cycle must both agree');const c=candidates[0];assert.equal(c.hostTraceKind,'boundary');
  const host=observed.find(b=>b.bodyId===c.aBody),attachment=observed.find(b=>b.bodyId===c.bBody);
  assert.ok(observed.every(b=>b.review.results[0].correspondence.state==='corroborated'));
  const remote=attachment.loops.find(l=>l.id!==c.bLoop);assert.ok(remote);assert.equal(attachment.loops.length,2);
  const support=linkedShellSupport(snapshot,c.bBody,remote.id,attachment.review);assert.equal(support.condition,'free');
  const loads=[];
  for(const e of workspace.bodies){const b=e.bundle,o=observed.find(o=>o.bodyId===b.bodyId),material=linkedShellMaterial(snapshot,b.bodyId,o.review),isHost=b.bodyId===c.aBody;
   const boundaries=o.loops.map(l=>l.id===(isHost?c.aLoop:c.bLoop)?{loopId:l.id,role:'weld',condition:'free'}:isHost?{loopId:l.id,role:'remote-cut',condition:'fixed'}:{loopId:l.id,role:'free-end',condition:support.condition,modellerSupport:copiedSupport(support,b,l.id)});
   e.intent={...material,modellerMaterial:copiedMaterial(material,b),referenceMode:'native-reference',pressureSense:'none',boundaries};
   const transfer=linkedShellPressure(snapshot,b.bodyId,isHost?'host-inner':'attachment-inner',o);
   loads.push({bodyId:b.bodyId,pressureZones:adoptLinkedPressure({},transfer,packet.revision,packet.sourceBinding)});
  }
  workspace.joints=[{aBody:c.aBody,aLoop:c.aLoop,bBody:c.bBody,bLoop:c.bLoop,hostTraceKind:c.hostTraceKind,maxOffsetMm:c.maxOffsetMm,directorSinTolerance:.01,resultReference:meta.reference}];
  const hostLoad=loads.find(l=>l.bodyId===c.aBody),attachmentLoad=loads.find(l=>l.bodyId===c.bBody);
  workspace.cases=[{id:'host-pressure',bodies:[hostLoad]},{id:'attachment-pressure',bodies:[attachmentLoad]},{id:'combined-pressure',bodies:loads},{id:'doubled-explicit-pressure',bodies:loads.map(b=>({...b,pressureZones:b.pressureZones.map(z=>({...z,pressure:z.pressure*2}))}))}];
  const prepared=buildNativeShellAssembly(workspace,current,tolerances,observed);
  for(const e of prepared.evidence){assert.equal(e.linkedMaterialSource.state,'copied-current-source');if(e.bodyId===c.bBody)assert.equal(e.linkedSupportSources[0].state,'copied-current-source');assert.equal(e.thrusts.length,0);for(const s of e.linkedPressureSources)assert.equal(s.state,e.caseId==='doubled-explicit-pressure'?'edited-or-stale':'copied-current-source');for(const p of e.pressureRegionCoverage??[])assert.equal(p.state,'within-area-tolerance');}
  const r=solveOffsetShellCases(prepared.model,prepared.pairs,prepared.fixedIds,prepared.tolerance),[a,b,ab,twice]=r;
  assert.equal(r.length,4);
  for(const x of r){assert.equal(x.structuralConnectivity,'ideal-rigid-offset');assert.equal(x.pressureApplied,true);assert.ok(x.strainEnergy>0&&x.maximum.vonMises>0);assert.ok(Math.hypot(...x.forceResidual)<.5&&Math.hypot(...x.momentResidual)<1);assert.ok(near(x.strainEnergy,x.externalWork,1e-5));}
  for(const field of ['appliedForce','appliedMomentAboutOrigin'])for(let i=0;i<3;i++){assert.ok(near(ab[field][i],a[field][i]+b[field][i]));assert.ok(near(twice[field][i],2*ab[field][i]));}
  assert.ok(near(twice.strainEnergy,4*ab.strainEnergy));assert.ok(near(twice.maximum.vonMises,2*ab.maximum.vonMises));
  Object.assign(report,{state:'solved',nodes:prepared.model.nodes.length,facets:prepared.model.elements.length,cases:r.map(x=>({id:x.loadCaseId,peakMPa:x.maximum.vonMises,energy:x.strainEnergy,forceResidual:x.forceResidual,momentResidual:x.momentResidual,pressureApplied:x.pressureApplied})),coverage:prepared.evidence.map(e=>({caseId:e.caseId,bodyId:e.bodyId,pressure:e.pressureRegionCoverage??[]}))});
 }catch(e){report.reason=String(e.stack??e);}
 results.push(report);console.log('Native linked coupled shell '+JSON.stringify(report));
}
await writeFile(join(root,'linked-pair-results.json'),JSON.stringify(results,null,2));assert.equal(results.filter(r=>r.state==='solved').length,3);
