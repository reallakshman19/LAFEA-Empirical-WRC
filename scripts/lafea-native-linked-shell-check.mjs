/** Real OCCT STEP + Gmsh return -> production linked inputs -> existing shell solve.
 * Fixed translation at one end, other free, no end cap thrust.
 * Explicit benchmark tolerances (not application defaults). */
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {inspectShellAssembly,buildNativeShellAssembly} from '../src/app/modeller/native-shell-assembly.js';
import {linkedShellMaterial,linkedShellSupport,linkedShellPressure,adoptLinkedPressure} from '../src/app/modeller/native-shell-intent-transfer.js';
import {copiedSupport} from '../src/app/modeller/support-source.js';
import {copiedMaterial} from '../src/app/modeller/material-source.js';
import {solveOffsetShellCases} from '../src/app/modeller/physical-shell-solve.js';
const [packetPath,folder]=process.argv.slice(2);if(!packetPath||!folder)throw Error('Packet and actual native mesh folder required');
const packet=JSON.parse(await readFile(packetPath,'utf8')),rows=JSON.parse(await readFile(join(folder,'manifest.json'),'utf8')),results=[];
assert.equal(rows.length,3);assert.equal(new Set(rows.map(r=>r.densityIndex)).size,3);
const tolerances={areaRelativeTolerance:.03,referenceRelativeTolerance:.0001,spatialToleranceMm:.5};
for(const row of rows){
 const out={density:row.densityIndex,meshSizeMm:row.meshSizeMm,state:'unresolved'};
 try{
  assert.equal(row.state,'meshed',row.reason);
  const bundle=JSON.parse(await readFile(join(folder,row.returnFile),'utf8'));
  const workspace={schema:'native-shell-assembly-workspace/1',bodies:[{bundle,intent:{boundaries:[]}}],joints:[],cases:[],tolerances};
  const observed=inspectShellAssembly(workspace,packet.current,tolerances),obs=observed[0],review=obs.review;
  assert.equal(review.results[0].correspondence.state,'corroborated');
  assert.equal(obs.loops.length,2);
  const start=review.results[0].audit.termination.regionCandidates.find(r=>r.id==='start'&&r.role==='start'&&r.state==='corroborated');
  assert.ok(start,'Native start-loop correspondence missing');
  const material=linkedShellMaterial(packet.engineering,'pipe',review),support=linkedShellSupport(packet.engineering,'pipe',start.loopId,review),pressure=linkedShellPressure(packet.engineering,'pipe','inner',obs);
  workspace.bodies[0].intent={...material,modellerMaterial:copiedMaterial(material,bundle),referenceMode:'native-reference',pressureSense:'none',boundaries:obs.loops.map(l=>l.id===start.loopId?{loopId:l.id,role:'remote-cut',condition:support.condition,fixedTranslations:support.fixedTranslations,modellerSupport:copiedSupport(support,bundle,l.id)}:{loopId:l.id,role:'free-end',condition:'free'})};
  workspace.cases=[{id:'linked-pressure',bodies:[{bodyId:'pipe',pressureZones:adoptLinkedPressure({},pressure,packet.revision,packet.sourceBinding)}]}];
  const prepared=buildNativeShellAssembly(workspace,packet.current,tolerances,observed),e=prepared.evidence[0];
  assert.equal(e.linkedMaterialSource.state,'copied-current-source');assert.equal(e.linkedSupportSources[0].state,'copied-current-source');assert.equal(e.linkedPressureSources[0].state,'copied-current-source');
  assert.equal(e.pressureRegionCoverage[0].state,'within-area-tolerance');
  assert.equal(e.pressureFacetCount,bundle.triangles.length);assert.equal(e.thrusts.length,0);
  assert.equal(prepared.fixedIds.length,0);assert.equal(prepared.model.constraints.length,3*obs.loops.find(l=>l.id===start.loopId).nodeIds.length);
  assert.ok(prepared.model.constraints.every(c=>['UX','UY','UZ'].includes(c.dof)));
  const [r]=solveOffsetShellCases(prepared.model,prepared.pairs,prepared.fixedIds,prepared.tolerance);
  assert.equal(r.structuralConnectivity,'independent-shell');assert.equal(r.pressureApplied,true);
  assert.ok(r.maximum.vonMises>0&&Number.isFinite(r.maximum.vonMises));assert.ok(r.strainEnergy>0);
  assert.ok(Math.hypot(...r.appliedForce)<.5);assert.ok(Math.hypot(...r.forceResidual)<.5);assert.ok(Math.hypot(...r.momentResidual)<1);
  assert.ok(Math.abs(r.energyResidual)<=1e-5*Math.max(1,r.strainEnergy));
  Object.assign(out,{state:'solved',nodes:bundle.nodes.length,facets:bundle.triangles.length,restrainedDofs:prepared.model.constraints.length,pressureCoverage:e.pressureRegionCoverage[0],peakMPa:r.maximum.vonMises,forceResidual:r.forceResidual,momentResidual:r.momentResidual,energyResidual:r.energyResidual,strainEnergy:r.strainEnergy});
  if(row.densityIndex===0)await writeFile(join(folder,'linked-workspace.json'),JSON.stringify(workspace));
 }catch(error){out.reason=String(error.stack??error);}
 results.push(out);console.log('Native linked shell '+JSON.stringify(out));
}
await writeFile(join(folder,'linked-shell-results.json'),JSON.stringify(results,null,2));
assert.equal(results.filter(r=>r.state==='solved').length,3);
