import {expect,test} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const study=process.env.LAFEA_REFINEMENT_STUDY==='1';
const cases=['cylinder','elbow','sphere'].flatMap(family=>study?[24,30,36].map(half=>({family,intent:'penetration',half})):['penetration','external'].map(intent=>({family,intent,half:24})));
for(const {family,intent,half} of cases)test('actual native paired shell CAD '+family+' '+intent+' cut half '+half,async({page})=>{
 test.setTimeout(180000);
 await page.goto('/modeller.html');
 const result=await page.evaluate(async ({family,intent,half,linked})=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient},{surfaceFrame},{initialNativeJointJob},{buildShellMesherJob,shellMesherJobPacket}]=await Promise.all([
   import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),
   import('/src/app/modeller/surface-frame.js'),import('/src/app/modeller/native-shell-initial-joint.js'),import('/src/app/modeller/native-shell-mesher-job.js')]);
  const F=(id,op,params={},inputs=[])=>({id,op,params,inputs});
  const features=family==='sphere'?[F('root','sphere-shell',{outerRadius:52,thickness:4})]:[
   F('host-section','annulus',{outerRadius:family==='elbow'?27:52,thickness:4}),
   F('host-path',family==='elbow'?'arc-path':'line-path',family==='elbow'?{radius:80,angle:90}:{length:120}),
   F('root','sweep-annulus',{},['host-section','host-path'])];
  const evaluator=createEvaluator(operations),root=evaluator.evaluate(createDocument(features,0)).values.get('root');
  const placement={station:.5,azimuth:family==='elbow'?0:45,offset:-16,inclination:0,roll:0};
  const frame=surfaceFrame(root,placement),[x,y,z]=frame.point;
  // Finite local patch with actual remote cut boundary, not a global closed shell.
  features.push(F('patch-box','solid-box',{x:2*half,y:2*half,z:2*half}),F('patch-position','translate',{dx:x-half,dy:y-half,dz:z-half},['patch-box']),F('patch','intersect',{},['root','patch-position']),
   F('tube-section','annulus',{outerRadius:12,thickness:2}),F('tube-path','line-path',{length:48}),F('tube','sweep-annulus',{},['tube-section','tube-path']),
   F('placed','place-on-surface',placement,['tube','root']),F('attachment','trim-exterior',{},['placed','root']));
  let hostId='patch';
  if(intent==='penetration'){
   features.push(F('bore','solid-cylinder',{radius:10,length:48}),F('bore-position','place-on-surface',placement,['bore','root']),F('opened','subtract',{},['patch','bore-position']));
   hostId='opened';
  }
  if(linked){features.push(F('host-inner','engineering-region',{family:'pipe',role:'inner',tolerance:.001},[hostId,'root']),F('attachment-inner','engineering-region',{family:'pipe',role:'inner',tolerance:.001},['attachment','tube']),F('attachment-end','engineering-region',{family:'pipe',role:'end',tolerance:.001},['attachment','tube']),F('steel','material-definition',{grade:'Explicit benchmark steel',source:'Analytic benchmark properties',elasticModulus:200000,poissonRatio:.3,density:7850}),F('host-material','material-assignment',{thickness:4},[hostId,'steel']),F('attachment-material','material-assignment',{thickness:2},['attachment','steel']),F('host-pressure','pressure-intent',{pressure:2,thrustBasis:'excluded'},['host-inner']),F('attachment-pressure','pressure-intent',{pressure:2,thrustBasis:'excluded'},['attachment-inner']),F('remote-free','support-intent',{x:'free',y:'free',z:'free'},['attachment-end']));}
  const doc=createDocument(features,0),e=evaluator.evaluate(doc),bodyIds=[hostId,'attachment'];
  const {regionPlan}=await import('/src/app/modeller/engineering-regions.js');
  const out=await new Promise((resolve,reject)=>{
   const client=createKernelClient(r=>{client.destroy();resolve(r)},err=>{client.destroy();reject(Error(err))});
   client.submit({solids:kernelPlan(doc,e.values),regions:regionPlan(doc,e.values),tolerance:.08,angularTolerance:.12,volumeTolerance:1e-5,preparation:{revision:0,bodyIds,idealization:'shell',meshSizeMm:8,format:'packet',includeShell:false,token:1}});
  });
  const job=initialNativeJointJob(buildShellMesherJob({bodies:[],joints:[]},[],doc,8,.03),bodyIds,hostId,'attachment',{hostTraceKind:intent==='external'?'interior':'boundary',segments:24,witnessSamples:192,toleranceMm:.03,maxOffsetMm:2.8});
  const packet=shellMesherJobPacket({...out.preparation,sourceBinding:JSON.stringify(doc),idealization:'shell',bodyIds,warnings:out.preparation.warnings??[]},job);
  if(linked){const {engineeringSnapshot}=await import('/src/app/modeller/engineering-ownership.js'),exact=new Map(out.results);packet.engineering=engineeringSnapshot(doc,e.values,out.regions,exact);packet.current={revision:doc.revision,sourceBinding:JSON.stringify(doc),bodies:bodyIds.map(id=>{const b=exact.get(id);return {id,volumeMm3:b.volume,surface:{vertices:Array.from(b.mesh.vertices),triangles:Array.from(b.mesh.triangles)}};}),regions:packet.engineering.regionOwnership};}
  return {...packet,benchmark:{family,intent,hostId,attachmentId:'attachment',reference:frame.point,axis:frame.normal,domainHalfMm:half}};
 },{family,intent,half,linked:!study&&family==='cylinder'&&intent==='penetration'});
 expect(result.bodies).toHaveLength(2);
 if(result.engineering){expect(result.engineering.regionOwnership.filter(r=>r.state==='mapped')).toHaveLength(3);expect(result.engineering.assignments).toHaveLength(2);expect(result.engineering.solverIntents.every(i=>i.mapping==='mapped')).toBe(true);}
 for(const b of result.bodies)expect(b.midwall?.state,b.id+': '+(b.midwall?.reason??'')).toBe('exported');
 await mkdir('reports/native-paired-input',{recursive:true});
 await writeFile('reports/native-paired-input/'+family+'-'+intent+(study?'-cut-'+half:'')+'.json',JSON.stringify(result));
 console.log('native paired CAD '+family+' '+intent+' '+JSON.stringify(result.bodies.map(b=>({bodyId:b.id,volumeMm3:b.volumeMm3,areaMm2:b.midwall.areaMm2}))));
});
