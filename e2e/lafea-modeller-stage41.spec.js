import {expect,test} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const F=(id,op,params={},inputs=[])=>({id,op,params,inputs});
test('native reference shell CAD faces for six host families and 24 modified bodies',async({page})=>{
 test.setTimeout(300000);await page.goto('/modeller.html');
 const features=[F('section','annulus',{outerRadius:100,thickness:10}),F('line','line-path',{length:500}),F('arc','arc-path',{radius:300,angle:90}),F('pipe','sweep-annulus',{},['section','line']),F('elbow','sweep-annulus',{},['section','arc']),F('sphere','sphere-shell',{outerRadius:200,thickness:10}),F('cone','cone-shell',{startRadius:100,endRadius:160,length:400,thickness:8}),F('ellipse','ellipsoid-head',{outerRadius:200,outerDepth:100,innerRadius:190,innerDepth:90}),F('dished','torisphere-head',{rimRadius:200,crownRadius:350,knuckleRadius:40,thickness:8})];
 const roots=['pipe','elbow','sphere','cone','ellipse','dished'],ids=[...roots];
 for(const id of roots){
   const threshold=id==='elbow'?200:0;
   features.push(F(id+'-cutter','solid-box',{x:1000,y:1200,z:1200}),F(id+'-placed-cutter','translate',{dx:threshold,dy:-600,dz:-600},[id+'-cutter']),
     F(id+'-shift','translate',{dx:23,dy:31,dz:17},[id]),F(id+'-rotate','rotate',{ax:0,ay:1,az:0,px:0,py:0,pz:0,angle:37},[id]),
     F(id+'-cut','subtract',{},[id,id+'-placed-cutter']),F(id+'-retain','intersect',{},[id,id+'-placed-cutter']));
   ids.push(id+'-shift',id+'-rotate',id+'-cut',id+'-retain');
 }

 const out=await page.evaluate(async ({features,ids})=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
  const m=createDocument(features,0),e=createEvaluator(operations).evaluate(m);
  return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({...r.preparation,sourceBinding:JSON.stringify(m)});},err=>{client.destroy();reject(Error(err));});client.submit({solids:kernelPlan(m,e.values),regions:[],tolerance:.15,angularTolerance:.15,volumeTolerance:1e-5,preparation:{revision:0,bodyIds:ids,idealization:'shell',meshSizeMm:8,format:'packet',includeShell:false,token:1}});});
 },{features,ids});
 await mkdir('reports',{recursive:true});await writeFile('reports/native-midwall-input.json',JSON.stringify({schema:'local-stress-mesh-preparation/1',idealization:'shell',units:{length:'mm'},revision:out.revision,sourceBinding:out.sourceBinding,bodyIds:out.bodyIds,bodies:out.bodies}));
 expect(out.bodies).toHaveLength(30);
 for(const b of out.bodies){
   console.log('native shell reference '+JSON.stringify({id:b.id,bodyState:b.state,bodyReason:b.reason,midwallState:b.midwall?.state,midwallReason:b.midwall?.reason,area:b.midwall?.areaMm2}));
   expect(b.midwall?.state,b.id+': '+(b.midwall?.reason??b.reason??'')).toBe('exported');
   expect(b.midwall.areaMm2).toBeGreaterThan(0);for(const f of b.midwall.faces)expect(f.step).toContain('ISO-10303-21;');
 }
 const byId=new Map(out.bodies.map(b=>[b.id,b.midwall]));
 const ref={pipe:2*Math.PI*95*500,elbow:2*Math.PI*95*300*Math.PI/2,sphere:4*Math.PI*195**2,cone:Math.PI*(260-8*Math.hypot(1,.15))*Math.hypot(400,60)};
 for(const [id,area] of Object.entries(ref))expect(Math.abs(byId.get(id).areaMm2-area)/area,id).toBeLessThan(.001);
 expect(byId.get('ellipse').offsetModel).toBe('ellipsoid-normal-intersections');expect(byId.get('ellipse').thicknessMm).toBeNull();
 for(const id of roots){
   const a=byId.get(id).areaMm2;
   for(const suffix of ['shift','rotate'])expect(Math.abs(byId.get(id+'-'+suffix).areaMm2-a)/a,id+'-'+suffix).toBeLessThan(.001);
   expect(Math.abs(byId.get(id+'-cut').areaMm2+byId.get(id+'-retain').areaMm2-a)/a,id+' partition').toBeLessThan(.001);
 }
});

test('source-linked native shell pressure, material and support packet',async({page})=>{
 test.setTimeout(120000);await page.goto('/modeller.html');
 const packet=await page.evaluate(async()=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{regionPlan},{createKernelClient},{engineeringSnapshot}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/engineering-ownership.js')]);
  const f=(id,op,params={},inputs=[])=>({id,op,params,inputs});
  const features=[f('section','annulus',{outerRadius:52,thickness:4}),f('path','line-path',{length:120}),f('pipe','sweep-annulus',{},['section','path']),f('inner','engineering-region',{family:'pipe',role:'inner',tolerance:.001},['pipe','pipe']),f('start','engineering-region',{family:'pipe',role:'start',tolerance:.001},['pipe','pipe']),f('end','engineering-region',{family:'pipe',role:'end',tolerance:.001},['pipe','pipe']),f('pressure','pressure-intent',{pressure:2,thrustBasis:'excluded'},['inner']),f('support','support-intent',{x:'fixed',y:'fixed',z:'fixed'},['start']),f('steel','material-definition',{grade:'Analytical steel',source:'Explicit benchmark E and nu; not ASME grade certification',elasticModulus:200000,poissonRatio:.3,density:7850}),f('assignment','material-assignment',{thickness:4},['pipe','steel'])];
  const doc=createDocument(features,0),e=createEvaluator(operations).evaluate(doc);
  const native=await new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r);},err=>{client.destroy();reject(Error(err));});client.submit({solids:kernelPlan(doc,e.values),regions:regionPlan(doc,e.values),tolerance:.08,angularTolerance:.08,volumeTolerance:1e-5,preparation:{revision:0,bodyIds:['pipe'],idealization:'shell',meshSizeMm:8,format:'packet',includeShell:false,token:1}});});
  const exact=new Map(native.results),engineering=engineeringSnapshot(doc,e.values,native.regions,exact),b=exact.get('pipe');
  return {...native.preparation,schema:'local-stress-mesh-preparation/1',idealization:'shell',units:{length:'mm'},sourceBinding:JSON.stringify(doc),engineering,current:{revision:doc.revision,sourceBinding:JSON.stringify(doc),bodies:[{id:'pipe',volumeMm3:b.volume,surface:{vertices:Array.from(b.mesh.vertices),triangles:Array.from(b.mesh.triangles)}}],regions:engineering.regionOwnership}};
 });
 expect(packet.bodies).toHaveLength(1);expect(packet.bodies[0].midwall.state).toBe('exported');expect(packet.engineering.regionOwnership.filter(r=>r.state==='mapped')).toHaveLength(3);expect(packet.engineering.solverIntents.every(i=>i.mapping==='mapped')).toBe(true);expect(packet.engineering.assignments[0].materialId).toBe('steel');
 await mkdir('reports',{recursive:true});await writeFile('reports/native-linked-shell-input.json',JSON.stringify(packet));
});
