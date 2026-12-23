/** Actual Gmsh return -> existing canonical shell -> existing coupled FE.
 * Report actual signed cases, pressure sides, reference invariance and refinement.
 * No stress/code acceptance claim from peak comparisons alone.
 * Roadmap 3.1: the three densities of each family and joint are judged by the app's convergence verdict
 * (src/app/modeller/native-density-verdict.js), written to paired-fe-matrix.json as `densityVerdicts` and printed;
 * with --gate the run fails when a series cannot be judged or its energy diverges (docs/NATIVE-MESH-GATE.md). */
import {readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {join,dirname} from 'node:path';
import {inspectShellAssembly,buildNativeShellAssembly} from '../src/app/modeller/native-shell-assembly.js';
import {nativeReturnedJointCandidates} from '../src/app/modeller/native-shell-initial-joint.js';
import {solveOffsetShellCases} from '../src/app/modeller/physical-shell-solve.js';
import {traceSectorSummary} from './lib/lafea-trace-sector-study.mjs';
import {densityVerdictLine,judgeNativeDensitySweep,nativeDensityGate} from '../src/app/modeller/native-density-verdict.js';
const gate=process.argv.includes('--gate');
const root=process.argv[2];if(!root)throw Error('Paired native return directory required');
const rows=JSON.parse(await readFile(join(root,'paired-matrix.json'),'utf8')),results=[];
const zero=[0,0,0],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],sub=(a,b)=>a.map((v,i)=>v-b[i]);
const near=(a,b,t=1e-6)=>Math.abs(a-b)<=t*Math.max(1,Math.abs(b));
function makeCases(meta,remote,density){
 const make=(id,reference,force,moment,pressureZones)=>({id,bodies:[{bodyId:meta.attachmentId,wrenches:[{loopId:remote,reference,force,moment}]},...(pressureZones?[{bodyId:meta.hostId,pressureZones}]:[])]});
 const out=[];
 for(let i=0;i<(density===0?6:1);i++)for(const sign of (density===0?[1,-1]:[1])){
  const f=[0,0,0],m=[0,0,0];if(i<3)f[i]=1000*sign;else m[i-3]=10000*sign;
  out.push(make('signed-'+i+'-'+sign,meta.reference,f,m));
 }
 if(density===0){
  const shifted=meta.reference.map((v,i)=>v+[3,-4,7][i]),force=[1000,0,0];
  out.push(make('shifted-reference',shifted,force,cross(sub(meta.reference,shifted),force)));
  for(const [wallSide,sense] of [['inner','ALONG_ELEMENT_NORMAL'],['outer','OPPOSITE_ELEMENT_NORMAL']])
   out.push(make('pressure-'+wallSide,meta.reference,zero,zero,[{regionId:'whole-body',wallSide,pressure:1,sense}]));
 }
 return out;
}
for(const row of rows){
 const record={family:row.family,intent:row.intent,densityIndex:row.densityIndex,domainHalfMm:row.domainHalfMm,stationCount:row.stationCount,meshSizeMm:row.meshSizeMm,study:row.study===true,state:'unresolved',cases:[]};
 try{
  if(row.state!=='paired')throw Error(row.reason??'Native pair unresolved');
  const packet=JSON.parse(await readFile(row.input,'utf8')),batch=JSON.parse(await readFile(row.batch,'utf8')),meta=packet.benchmark;
  const current={revision:packet.revision,sourceBinding:packet.sourceBinding,bodies:packet.bodies.map(b=>({id:b.id,volumeMm3:b.volumeMm3})),regions:[]};
  const tolerances={areaRelativeTolerance:.03,referenceRelativeTolerance:.0001};
  const workspace={schema:'native-shell-assembly-workspace/1',bodies:batch.bundles.map(bundle=>({bundle,intent:{materialLabel:'Explicit benchmark steel',elasticModulus:200000,poissonRatio:.3,nominalThicknessMm:bundle.thicknessMm,referenceMode:'native-reference',pressureSense:'none',boundaries:[]}})),joints:[],cases:[],tolerances};
  const observed=inspectShellAssembly(workspace,current,tolerances);
  const candidates=nativeReturnedJointCandidates(workspace,observed,.03);
  if(candidates.length!==1)throw Error('Unique returned native candidate unavailable');
  const c=candidates[0],host=observed.find(b=>b.bodyId===c.aBody),attachment=observed.find(b=>b.bodyId===c.bBody);
  if(c.hostTraceKind!==(meta.intent==='external'?'interior':'boundary'))throw Error('Native intent differs from physical host trace');
  const other=attachment.loops.filter(l=>l.id!==c.bLoop);
  if(other.length!==1||!host.loops.some(l=>l.id!==c.aLoop))throw Error('Actual local cut or free end unavailable');
  const remote=other[0].id;
  workspace.bodies.find(e=>e.bundle.bodyId===c.aBody).intent.boundaries=host.loops.map(l=>l.id===c.aLoop?{loopId:l.id,role:'weld',condition:'free'}:{loopId:l.id,role:'remote-cut',condition:'fixed'});
  workspace.bodies.find(e=>e.bundle.bodyId===c.bBody).intent.boundaries=attachment.loops.map(l=>l.id===c.bLoop?{loopId:l.id,role:'weld',condition:'free'}:{loopId:l.id,role:'free-end',condition:'wrench',reference:meta.reference,force:zero,moment:zero});
  workspace.joints=[{aBody:c.aBody,aLoop:c.aLoop,bBody:c.bBody,bLoop:c.bLoop,hostTraceKind:c.hostTraceKind,maxOffsetMm:c.maxOffsetMm,directorSinTolerance:.01,resultReference:meta.reference}];
  workspace.cases=makeCases(meta,remote,row.study?0:row.densityIndex);
  const started=performance.now(),heapStart=process.memoryUsage().heapUsed;
  const prepared=buildNativeShellAssembly(workspace,current,tolerances,observed);
  const actual=solveOffsetShellCases(prepared.model,prepared.pairs,prepared.fixedIds,prepared.tolerance);
  record.elapsedMs=performance.now()-started;record.heapDeltaBytes=process.memoryUsage().heapUsed-heapStart;
  record.nodes=prepared.model.nodes.length;record.facets=prepared.model.elements.length;record.pairingAuthority=prepared.jointEvidence.map(j=>j.pairingAuthority);
  record.cases=actual.map(r=>({id:r.loadCaseId,peakMPa:r.maximum?.vonMises,energy:r.strainEnergy,energyResidual:r.energyResidual,forceResidual:Math.hypot(...r.forceResidual),momentResidual:Math.hypot(...r.momentResidual),reducedResidual:r.reducedResidual,pressureApplied:r.pressureApplied,traceStress:r.interfaceStress.map(s=>({jointId:s.jointId,side:s.side,facetCount:s.facetCount,pointOnlyFacetCount:s.pointOnlyFacetCount,traceAdjacent:s.traceAdjacent}))}));
  record.traceSectors=actual.filter(r=>['signed-0-1','pressure-inner','pressure-outer'].includes(r.loadCaseId)).map(r=>({id:r.loadCaseId,...traceSectorSummary(r.interfaceTraceSamples,meta.reference,meta.axis,12)}));
  const byId=new Map(record.cases.map(c=>[c.id,c])),expected=workspace.cases.length;
  if(record.cases.length!==expected||record.cases.some(c=>!Number.isFinite(c.peakMPa)||c.peakMPa<=0||!Number.isFinite(c.energy)||c.energy<=0||c.forceResidual>.5||c.momentResidual>1||c.reducedResidual>.5||Math.abs(c.energyResidual)>1e-5*Math.max(1,c.energy)))throw Error('Actual FE residual/energy/stress discrepancy');
  if(row.study||row.densityIndex===0){
   for(let i=0;i<6;i++){const a=byId.get('signed-'+i+'-1'),b=byId.get('signed-'+i+'--1');if(!a||!b||!near(a.peakMPa,b.peakMPa)||!near(a.energy,b.energy))throw Error('Signed FE symmetry differs');}
   const a=byId.get('signed-0-1'),b=byId.get('shifted-reference');
   if(!near(a.peakMPa,b.peakMPa)||!near(a.energy,b.energy))throw Error('Equivalent moment reference stress differs');
   if(!byId.get('pressure-inner').pressureApplied||!byId.get('pressure-outer').pressureApplied)throw Error('Physical pressure not assembled');
   // A real source-bound one-case workspace for the existing browser worker.
   if(!row.study)await writeFile(join(dirname(row.batch),'workspace-browser.json'),JSON.stringify({...workspace,cases:[workspace.cases[0]]}));
  }
  record.state='solved';
 }catch(error){record.reason=String(error.message??error);}
 results.push(record);const {traceSectors,...summary}=record;console.log((row.study?'native refinement FE ':'native coupled FE ')+JSON.stringify(summary));
}
const refinements=[];
for(const family of ['cylinder','elbow','sphere'])for(const intent of ['penetration','external']){
 const levels=results.filter(r=>r.family===family&&r.intent===intent).map(r=>({densityIndex:r.densityIndex,state:r.state,peakMPa:r.cases.find(c=>c.id==='signed-0-1')?.peakMPa,facets:r.facets,traceStress:r.cases.find(c=>c.id==='signed-0-1')?.traceStress}));
 refinements.push({family,intent,levels,meaning:'observed ideal-joint peak sensitivity; not weld/code acceptance'});
}
const signed=results.filter(r=>r.state==='solved'&&(r.study||r.densityIndex===0)).reduce((n,r)=>n+r.cases.filter(c=>c.id.startsWith('signed-')).length,0);
const study=results.some(r=>r.study);
const densityVerdicts=study?[]:judgeNativeDensitySweep(results);
for(const j of densityVerdicts)console.log('native density verdict '+densityVerdictLine(j));
const densityGate=study?{ok:true,failures:[]}:nativeDensityGate(densityVerdicts);
if(!study)console.log('Native density gate: '+(densityGate.ok?'PASS':'FAIL: '+densityGate.failures.join('; ')));
await writeFile(join(root,'paired-fe-matrix.json'),JSON.stringify({signed,results,refinements,densityVerdicts:densityVerdicts.map(({energy,peak,...rest})=>({...rest,energy:{verdict:energy.verdict,trend:energy.trend,values:energy.values,change:energy.change,gci:energy.gci,reason:energy.reason},peak:{verdict:peak.verdict,trend:peak.trend,values:peak.values,change:peak.change,reason:peak.reason}})),densityGate},null,2));
const expectedSigned=rows.filter(r=>r.study||r.densityIndex===0).length*12;
console.log('Actual native coupled signed FE: '+signed+'/'+expectedSigned+'; solved density variants '+results.filter(r=>r.state==='solved').length+'/'+rows.length);
if(signed!==expectedSigned||results.some(r=>r.state!=='solved'))process.exitCode=1;
if(gate&&!densityGate.ok)process.exitCode=1;
