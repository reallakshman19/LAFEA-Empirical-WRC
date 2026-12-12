import {expect,test} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const F=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const roots=[
 F('section','annulus',{outerRadius:100,thickness:10}),F('line','line-path',{length:500}),F('arc','arc-path',{radius:300,angle:90}),
 F('pipe','sweep-annulus',{},['section','line']),F('elbow','sweep-annulus',{},['section','arc']),
 F('sphere','sphere-shell',{outerRadius:200,thickness:10}),
 F('cone','cone-shell',{startRadius:100,endRadius:160,length:400,thickness:8}),
 F('ellipse','ellipsoid-head',{outerRadius:200,outerDepth:100,innerRadius:190,innerDepth:90}),
 F('dished','torisphere-head',{rimRadius:200,crownRadius:350,knuckleRadius:40,thickness:8})
];
const families=['pipe','elbow','sphere','cone','ellipse','dished'];
const open=async(page,features,revision=0)=>{await page.getByLabel('Open model').setInputFiles({name:'local.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'local-stress/1',revision,features}))});await expect(page.locator('#model-status')).toContainText('Model opened');};
const ready=page=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
test('30 native custom trims, 24 STEP exchanges and 20 placed attachment regions on six host families',async({page})=>{
 test.setTimeout(360000);await page.goto('/modeller.html');
 const result=await page.evaluate(async({roots,families})=>{
  const [{createDocument,createEvaluator},{operations},{buildAssembly},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/assembly-recipes.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
  // Independent meridian implicit and local normal frame for azimuth zero.
  const c=160,d=Math.sqrt(310**2-c*c),join=Math.atan2(d,c);
  const basis=(family,s)=>{
   let p,n,x,y;
   if(family==='pipe'){p=[100,0,500*s];n=[1,0,0];x=[0,0,1];y=[0,-1,0];}
   else if(family==='elbow'){const a=s*Math.PI/2;n=[Math.cos(a),Math.sin(a),0];p=n.map(v=>400*v);x=[-n[1],n[0],0];y=[0,0,1];}
   else if(family==='sphere'){const a=Math.PI*s;n=[Math.sin(a),0,Math.cos(a)];p=n.map(v=>200*v);x=[Math.cos(a),0,-Math.sin(a)];y=[0,1,0];}
   else{
    let r,z,dr,dz;
    if(family==='cone'){r=100+60*s;z=400*s;dr=60;dz=400;}
    else if(family==='ellipse'){const a=Math.PI*s/2;r=200*Math.cos(a);z=100*Math.sin(a);dr=-200*Math.sin(a);dz=100*Math.cos(a);}
    else{const distance=s*(40*join+350*(Math.PI/2-join)),k=distance<=40*join,a=k?distance/40:join+(distance-40*join)/350,R=k?40:350;r=(k?c:0)+R*Math.cos(a);z=(k?0:-d)+R*Math.sin(a);dr=-R*Math.sin(a);dz=R*Math.cos(a);}
    const q=Math.hypot(dr,dz);p=[r,0,z];x=[dr/q,0,dz/q];n=[dz/q,0,-dr/q];y=[0,-1,0];
   }
   return {p,n,x,y};
  };
  const inside=(family,[x,y,z])=>{const r=Math.hypot(x,y);
   if(family==='pipe')return r<=100&&z>=0&&z<=500;
   if(family==='elbow')return x>=0&&y>=0&&Math.hypot(r-300,z)<=100;
   if(family==='sphere')return Math.hypot(r,z)<=200;
   if(family==='cone')return z>=0&&z<=400&&r<=100+.15*z;
   if(family==='ellipse')return z>=0&&(r/200)**2+(z/100)**2<=1;
   if(z<0||z>350-d)return false;
   return z<=40*Math.sin(join)?r<=c+Math.sqrt(Math.max(0,1600-z*z)):r<=Math.sqrt(Math.max(0,350**2-(z+d)**2));
  };
  const volume=(family,s,w,h)=>{
   const {p,n,x,y}=basis(family,s);let sum=0;
   for(let i=0;i<40;i++)for(let j=0;j<40;j++){
    const u=w*(i+.5)/40,v=h*(j+.5)/40;
    const at=z=>p.map((v0,k)=>v0+x[k]*u+y[k]*v+n[k]*(z-10));
    if(!inside(family,at(0))||inside(family,at(40)))throw Error('Oracle crossing not bracketed');
    let lo=0,hi=40;for(let k=0;k<35;k++){const z=(lo+hi)/2;if(inside(family,at(z)))lo=z;else hi=z;}
    sum+=40-(lo+hi)/2;
   }
   return sum*w*h/1600;
  };
  let features=[...roots];const expected=[],engine=createEvaluator(operations);
  for(const family of families)for(let i=0;i<5;i++){
   const id=family+'-'+i,w=4+i,h=5+i,s=.4+.05*i,source=id+'-source';
   features.push({id:source,op:'solid-box',params:{x:w,y:h,z:40},inputs:[]});
   const e=engine.evaluate(createDocument(features,0));
   const a=buildAssembly({kind:'custom-external',source,host:family,prefix:id,station:s,azimuth:0,offset:-10,inclination:0,roll:0},features,e.values);
   features.push(...a.features);expected.push({id:a.attachment,family,volume:volume(family,s,w,h)});
  }
  const chosen=expected.filter((_,i)=>i%5<4);
  const regionExpected=chosen.filter((_,i)=>i%4<3||i<8).map(item=>{const prefix=item.id.replace(/-attachment$/,'');const source=prefix+'-source',f=features.find(f=>f.id===source),id=prefix+'-free-end';features.push({id,op:'box-face-region',params:{role:'z+',tolerance:.001},inputs:[item.id,source]});return {id,area:f.params.x*f.params.y};});
  const familyNames={pipe:'pipe',elbow:'elbow',sphere:'sphere',cone:'cone',ellipse:'ellipsoid',dished:'torisphere'};
  for(const host of families)features.push({id:host+'-outer-mesh',op:'engineering-region',params:{family:familyNames[host],role:'outer',tolerance:.001},inputs:[host,host]});
  const model=createDocument(features,0),e=engine.evaluate(model),{regionPlan}=await import('/src/app/modeller/engineering-regions.js');
  const native=await new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(Error(e));});client.submit({solids:kernelPlan(model,e.values),regions:regionPlan(model,e.values),tolerance:.15,angularTolerance:.15,volumeTolerance:1e-5,preparation:{revision:0,bodyIds:[...chosen.map(x=>x.id),...families],idealization:'solid',meshSizeMm:2,format:'packet',includeShell:false,token:1}});});
  const {inspectNativeSTEP}=await import('/e2e/fixtures/modeller-step-inspect.js');
  const exchanged=[];for(const body of native.preparation.bodies.filter(b=>chosen.some(x=>x.id===b.id)))exchanged.push({id:body.id,state:body.state,...(body.step?await inspectNativeSTEP(body.step,'volume'):{})});
  const hostVolumes=[];for(const body of native.preparation.bodies.filter(b=>families.includes(b.id))){let imported=null,reason;try{if(body.step)imported=(await inspectNativeSTEP(body.step,'volume')).volume;}catch(error){reason=String(error?.message??error);}hostVolumes.push({id:body.id,state:body.state,nativeVolumeMm3:body.volumeMm3,analyticVolumeMm3:body.analyticVolumeMm3,stepRoundTripVolumeMm3:imported,reason});}
  const exportedRegions=[];for(const region of native.preparation.regions.filter(r=>regionExpected.some(x=>x.id===r.id))){let area=0;for(const face of region.faces)area+=(await inspectNativeSTEP(face.step,'area')).area;exportedRegions.push({id:region.id,state:region.state,area,nativeArea:region.nativeAreaMm2});}
  return {expected,actual:native.results.map(([id,v])=>[id,v.volume]),diagnostics:[...e.diagnostics,...native.diagnostics],chosen,exchanged,regionExpected,exportedRegions,hostVolumes,preparation:native.preparation,sourceBinding:JSON.stringify(model),assemblies:chosen.map(x=>({id:x.id,bodyIds:[x.family,x.id]}))};
 },{roots,families});
 expect(result.diagnostics).toEqual([]);expect(result.expected).toHaveLength(30);const actual=new Map(result.actual);
 expect(result.exchanged).toHaveLength(24);for(const e of result.chosen){const got=result.exchanged.find(x=>x.id===e.id);expect(got.state,e.id).toBe('exported');expect(Math.abs(got.volume-e.volume)/e.volume,e.id).toBeLessThan(.001);}
 expect(result.regionExpected).toHaveLength(20);expect(result.exportedRegions).toHaveLength(20);for(const e of result.regionExpected){const got=result.exportedRegions.find(x=>x.id===e.id);expect(got.state,e.id).toBe('exported');expect(got.area,e.id).toBeCloseTo(e.area,4);expect(got.nativeArea,e.id).toBeCloseTo(e.area,4);}
 for(const e of result.expected){const got=actual.get(e.id);console.log('native custom trim '+JSON.stringify({...e,actual:got}));expect(Math.abs(got-e.volume)/e.volume,e.id).toBeLessThan(.001);}
 for(const h of result.hostVolumes)console.log('native host volume witness '+JSON.stringify(h));
 for(const h of result.hostVolumes){expect(h.stepRoundTripVolumeMm3,h.id+' native STEP round trip').toBeGreaterThan(0);expect(Math.abs(h.stepRoundTripVolumeMm3-h.nativeVolumeMm3)/h.nativeVolumeMm3,h.id+' native STEP mass conservation').toBeLessThan(.0001);}
 await mkdir('reports',{recursive:true});await writeFile('reports/native-mesh-input.json',JSON.stringify({schema:'local-stress-mesh-preparation/1',revision:result.preparation.revision,units:{length:'mm'},idealization:'solid',sourceBinding:result.sourceBinding,assemblies:result.assemblies,hostVolumeWitnesses:result.hostVolumes,bodyIds:result.preparation.bodyIds,bodies:result.preparation.bodies,regions:result.preparation.regions}));
 await writeFile('reports/native-mesh-size-overrides.json',JSON.stringify(Object.fromEntries(families.map(id=>[id,[16,12,8]]))));
});
test('20 native extended shell surface observations across rigid transforms',async({page})=>{
 test.setTimeout(180000);await page.goto('/modeller.html');
 const r=await page.evaluate(async roots=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{regionPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/kernel-client.js')]);
  const f=(id,op,params={},inputs=[])=>({id,op,params,inputs}),features=[...roots],expected=[];
  const coneSlant=Math.hypot(400,60),gap=8*coneSlant/400;
  const ellArea=(R,H)=>{let sum=0;for(let i=0;i<20000;i++){const a=(i+.5)*Math.PI/40000;sum+=Math.cos(a)*Math.hypot(R*Math.sin(a),H*Math.cos(a));}return 2*Math.PI*R*sum*Math.PI/40000;};
  const c=160,d=Math.sqrt(310**2-c*c),a=Math.atan2(d,c);
  const headArea=t=>2*Math.PI*(40-t)*(c*a+(40-t)*Math.sin(a))+2*Math.PI*(350-t)**2*(1-Math.sin(a));
  const rows=[['cone','cone',{inner:Math.PI*(260-2*gap)*coneSlant,outer:Math.PI*260*coneSlant,start:Math.PI*(100**2-(100-gap)**2),end:Math.PI*(160**2-(160-gap)**2)}],['ellipse','ellipsoid',{inner:ellArea(190,90),outer:ellArea(200,100),start:Math.PI*(200**2-190**2)}],['dished','torisphere',{inner:headArea(8),outer:headArea(0),start:Math.PI*(200**2-192**2)}]];
  for(const [root,family,areas] of rows){
   const moved=root+'-moved';features.push(f(moved,'translate',{dx:17,dy:-23,dz:91},[root]));
   for(const [role,area] of Object.entries(areas))for(const target of [root,moved]){
    const id=target+'-'+role;features.push(f(id,'engineering-region',{family,role,tolerance:.001},[target,root]));expected.push({id,area});
   }
  }
  const m=createDocument(features,0),e=createEvaluator(operations).evaluate(m);
  return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({expected,regions:r.regions,diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(m,e.values),regions:regionPlan(m,e.values),tolerance:.15,angularTolerance:.15,volumeTolerance:1e-5});});
 },roots);
 expect(r.diagnostics).toEqual([]);expect(r.expected).toHaveLength(20);const regions=new Map(r.regions);
 for(const e of r.expected){const actual=regions.get(e.id);console.log('extended surface '+JSON.stringify({expected:e,actual}));expect(actual.state,e.id).toBe('resolved');expect(Math.abs(actual.area-e.area)/e.area,e.id).toBeLessThan(.001);}
});
test('24 geometry handoffs across six hosts retain explicit adapter limits',async({page})=>{
 test.setTimeout(120000);await page.goto('/modeller.html');
 const rows=await page.evaluate(async({roots,families})=>{
  const [{createDocument,createEvaluator},{operations},{buildAssembly},{engineeringSnapshot},{buildPhysicalShell}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/assembly-recipes.js'),import('/src/app/modeller/engineering-ownership.js'),import('/src/app/modeller/physical-shell-plan.js')]);
  const f=(id,op,params={},inputs=[])=>({id,op,params,inputs}),out=[];
  const base=[...roots,f('tube-section','annulus',{outerRadius:10,thickness:2}),f('tube-path','line-path',{length:70}),f('tube','sweep-annulus',{},['tube-section','tube-path'])];
  for(const host of families){
   const engine=createEvaluator(operations),values=engine.evaluate(createDocument(base,0)).values;
   const a=buildAssembly({kind:'custom-external',source:'tube',host,prefix:'attachment',station:.5,azimuth:0,offset:-25,inclination:0,roll:0},base,values);
   for(let i=0;i<4;i++){
    const keys=['Fx','Fy','Fz','Mx','My','Mz'],p={frame:'global',forceUnit:'N',momentUnit:'N·mm',rx:0,ry:0,rz:0};
    keys.forEach((k,j)=>p[k]=j===[0,1,3,5][i]?(i%2?-1000:1000):0);
    const m=createDocument([...base,...a.features,f('weld','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},[a.attachment,a.host]),f('load','local-load',p,['weld']),f('screen','wrc-screen',{designPressure:0,corrosionAllowance:0,pressureStressMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'not-applicable',Kn:1,Kb:1},['load']),f('physical','physical-shell',{patchRadius:30,sectors:12,hostRings:3,tubeRings:3,hostE:200000,hostNu:.3,tubeE:190000,tubeNu:.29,pressure:0,boundary:'fixed',thrustBasis:'not-applicable'},['load'])],i+1);
    const e=engine.evaluate(m),s=engineeringSnapshot(m,e.values);let prepared=false,reason='';
    try{buildPhysicalShell(s.physicalShellInputs[0]);prepared=true;}catch(error){reason=error.message;}
    out.push({host,i,receipt:s.geometryTransfers[0],expected:Object.fromEntries(keys.map(k=>[k,p[k]])),wrc:s.wrcScreenInputs[0]?.state,prepared,reason,diagnostics:[...e.diagnostics]});
   }
  }
  return out;
 },{roots,families});
 expect(rows).toHaveLength(24);
 for(const row of rows){
  expect(row.diagnostics).toEqual([]);const t=row.receipt;expect(t.state).toBe('mapped');expect(t.sourceRevision).toBe(row.i+1);expect(t.sourceIds.nativeHost).toBe(row.host);expect(t.sourceIds.attachmentSource).toBe('tube');
  for(const [k,v] of Object.entries(row.expected))expect(t.global[k],row.host+' '+k).toBeCloseTo(v,7);
  expect(t.pressureApplied).toBe(false);expect(row.wrc).toBe(row.host==='pipe'?'ready':'unavailable');expect(row.prepared).toBe(['pipe','elbow'].includes(row.host));
 }
 console.log('24 geometry transfers, 8 shell preparations, 16 explicit unsupported shell outcomes');
});
for(const family of families)test('designer lifecycle: '+family,async({page})=>{
 test.setTimeout(150000);await page.goto('/modeller.html');
 await open(page,[...roots,F('custom','solid-box',{x:5,y:6,z:40})]);await ready(page);
 await page.locator('#assembly-tools summary').click();await page.getByLabel('Assembly configuration').selectOption('custom-external');await page.getByLabel('Assembly host',{exact:true}).selectOption(family);await page.getByLabel('Custom attachment source body').selectOption('custom');
 for(const [label,value] of [['Assembly feature prefix','custom-joint'],['Assembly host station (0–1)','.5'],['Assembly azimuth (degrees; extrados = 0)','0'],['Assembly overlap offset (mm)','-10'],['Assembly inclination (degrees)','0'],['Assembly roll (degrees)','0']])await page.getByLabel(label,{exact:true}).fill(value);
 await page.getByRole('button',{name:'Create editable assembly'}).click();await ready(page);
 const attachment=page.locator('[data-kernel-feature="custom-joint-attachment"]');const before=Number(await attachment.getAttribute('data-volume'));expect(before).toBeGreaterThan(0);
 await page.locator('#feature-browse > summary').click();
 await page.getByLabel('Features per page').fill('3');await page.getByLabel('Features per page').press('Tab');
 expect(await page.locator('#features button').count()).toBeLessThanOrEqual(3);
 await page.getByLabel('Find feature').fill('custom-joint attachment');await page.locator('[data-feature="custom-joint-attachment"]').click();await page.locator('#feature-dependencies > summary').click();await page.getByRole('button',{name:'Input: custom-joint-placed',exact:true}).click();await page.getByRole('button',{name:'Input: custom',exact:true}).click();
 await page.getByLabel('Z length (mm)',{exact:true}).fill('45');await page.getByRole('button',{name:'Apply feature'}).click();await ready(page);expect(Number(await attachment.getAttribute('data-volume'))).toBeGreaterThan(before);
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save model'}).click()]);
 const saved=JSON.parse(await readFile(await download.path(),'utf8'));expect(saved.features.find(f=>f.id==='custom').params.z).toBe(45);
 await open(page,saved.features,saved.revision);await ready(page);expect(Number(await attachment.getAttribute('data-volume'))).toBeGreaterThan(before);
 const [receipt]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export engineering model'}).click()]);
 const exported=JSON.parse(await readFile(await receipt.path(),'utf8'));expect(exported.revision).toBe(saved.revision);expect(exported.geometry.find(g=>g.id==='custom-joint-attachment').inputs).toEqual(['custom-joint-placed',family]);
});
test('100 UI editing transactions and three actual CAD cache workloads',async({page})=>{
 test.setTimeout(240000);await page.goto('/modeller.html');await open(page,[F('box','solid-box',{x:10,y:20,z:30})]);await ready(page);
 for(let i=0;i<25;i++){
  await page.locator('[data-feature="box"]').click();await page.getByLabel('X length (mm)',{exact:true}).fill(String(11+i));await page.getByRole('button',{name:'Apply feature'}).click();
  await page.getByRole('button',{name:'Undo',exact:true}).click();await page.getByRole('button',{name:'Redo',exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save model'}).click()]);
  const model=JSON.parse(await readFile(await download.path(),'utf8'));expect(model.features[0].params.x).toBe(11+i);await open(page,model.features,model.revision);
 }
 await ready(page);expect(Number(await page.locator('[data-kernel-feature="box"]').getAttribute('data-volume'))).toBeCloseTo(35*20*30,5);
 const workloads=await page.evaluate(async()=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
  const out=[];
  for(const n of [10,50,200]){
   const engine=createEvaluator(operations);let receive,fail;
   const client=createKernelClient(r=>receive(r),e=>fail(Error(e)));
   const features=Array.from({length:n},(_,i)=>({id:'box-'+i,op:'solid-box',params:{x:10+i,y:20,z:30},inputs:[]}));
   const run=revision=>{const m=createDocument(features,revision),e=engine.evaluate(m);return new Promise((resolve,reject)=>{receive=resolve;fail=reject;client.submit({solids:kernelPlan(m,e.values),regions:[],tolerance:.2,angularTolerance:.15,volumeTolerance:1e-5});});};
   const start=performance.now(),cold=await run(0),coldMs=performance.now()-start,samples=[];let warm;
   for(let i=0;i<5;i++){features[0]={...features[0],params:{...features[0].params,x:500+i}};const t=performance.now();warm=await run(i+1);samples.push(performance.now()-t);if(warm.constructed!==1||warm.reused!==n-1||warm.diagnostics.length)throw Error('Unexpected cache behavior');}
   samples.sort((a,b)=>a-b);out.push({n,coldMs,p50:samples[2],p95:samples[4],constructed:warm.constructed,reused:warm.reused,diagnostics:cold.diagnostics,memory:warm.memory,coldMemory:cold.memory,meshBytes:warm.results.reduce((s,[,v])=>s+v.mesh.vertices.byteLength+v.mesh.normals.byteLength+v.mesh.triangles.byteLength+v.mesh.edgeLines.byteLength,0)});client.destroy();
  }
  return out;
 });
 for(const w of workloads){expect(w.diagnostics).toEqual([]);expect(w.constructed).toBe(1);expect(w.reused).toBe(w.n-1);console.log('CAD workload '+JSON.stringify(w));}
});

test('native pressure and support source model across four host families',async({page})=>{
 test.setTimeout(180000);await page.goto('/modeller.html');
 const packet=await page.evaluate(async roots=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{regionPlan},{createKernelClient},{engineeringSnapshot}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/engineering-ownership.js')]);
  const f=(id,op,params={},inputs=[])=>({id,op,params,inputs}),features=[...roots],ids=['pipe','elbow','sphere','cone'];
  for(const id of ids){
   const inner=id+'-intent-inner',support=id+'-intent-support-region';
   features.push(f(inner,'engineering-region',{family:id,role:'inner',tolerance:.001},[id,id]),f(support,'engineering-region',{family:id,role:id==='sphere'?'outer':'start',tolerance:.001},[id,id]),f(id+'-pressure','pressure-intent',{pressure:2,thrustBasis:'excluded'},[inner]),f(id+'-support','support-intent',{x:id==='sphere'?'free':'fixed',y:'free',z:id==='sphere'?'free':'fixed'},[support]));
  }
  const model=createDocument(features,0),e=createEvaluator(operations).evaluate(model);
  const native=await new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r);},err=>{client.destroy();reject(Error(err));});client.submit({solids:kernelPlan(model,e.values),regions:regionPlan(model,e.values),tolerance:.15,angularTolerance:.15,volumeTolerance:1e-5,preparation:{revision:0,bodyIds:ids,idealization:'solid',meshSizeMm:12,format:'packet',includeShell:false,token:1}});});
  const snapshot=engineeringSnapshot(model,e.values,native.regions,new Map(native.results));
  return {schema:'local-stress-mesh-preparation/1',revision:model.revision,sourceBinding:JSON.stringify(model),units:snapshot.units,idealization:'solid',bodyIds:ids,bodies:native.preparation.bodies,regions:native.preparation.regions,engineering:snapshot,assemblies:ids.map(id=>({id,bodyIds:[id]}))};
 },roots);
 expect(packet.regions).toHaveLength(8);expect(packet.regions.every(r=>r.state==='exported')).toBe(true);expect(packet.engineering.solverIntents).toHaveLength(8);expect(packet.engineering.solverIntents.every(i=>i.mapping==='mapped')).toBe(true);
 await mkdir('reports',{recursive:true});await writeFile('reports/native-intent-input.json',JSON.stringify(packet));
});
