import {expect,test} from '@playwright/test';
test('native mixed cylinder/box pairs and sparse all-body advisory measurements',async({page})=>{
 test.setTimeout(240000);await page.goto('/modeller.html');
 const result=await page.evaluate(async()=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
  const f=(id,op,params={},inputs=[])=>({id,op,params,inputs}),engine=createEvaluator(operations);
  const clientRun=(client,payload,resolve)=>{client.submit(payload);return resolve;};
  const run=(features,clashes)=>new Promise((resolve,reject)=>{
    const doc=createDocument(features,0),e=engine.evaluate(doc),c=createKernelClient(r=>{c.destroy();resolve({clashes:r.clashes,diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{c.destroy();reject(Error(e));});
    clientRun(c,{solids:kernelPlan(doc,e.values),tolerance:.1,angularTolerance:.15,volumeTolerance:1e-5,clashes},resolve);
  });
  const settings={volumeToleranceMm3:.001,clearanceMm:5,contactToleranceMm:.001},base=[f('A','solid-cylinder',{radius:5,length:10}),f('B','solid-box',{x:10,y:10,z:10})],pairs=[];
  for(let i=0;i<20;i++){const x=i<10?0:5+(i-9)*.5;const y=i<10?-5:0;const z=i<10?i*.5:0;base.push(f('T'+i,'translate',{dx:x,dy:y,dz:z},['B']));pairs.push(['A','T'+i]);}
  const mixed=await run(base,{id:1,pairs,...settings}),scale=[],dense=[];
  for(const n of [16,64,128]){
    const fs=[f('base','solid-box',{x:10,y:10,z:10})],bodyIds=[];
    for(let i=0;i<n;i++){const id='B'+i;fs.push(f(id,'translate',{dx:i*14,dy:0,dz:0},['base']));bodyIds.push(id);}
    scale.push(await run(fs,{id:n,bodyIds,...settings}));
  }
  for(const n of [8,16,32]){
    const fs=[f('base','solid-box',{x:10,y:10,z:10})],bodyIds=[];
    for(let i=0;i<n;i++){const id='D'+i;fs.push(f(id,'translate',{dx:i/n,dy:0,dz:0},['base']));bodyIds.push(id);}
    dense.push(await run(fs,{id:n,bodyIds,...settings}));
  }
  return {mixed,scale,dense};
 });
 expect(result.mixed.diagnostics).toEqual([]);
 for(const [i,r] of result.mixed.clashes.results.entries()){
  if(i<10){expect(r.state).toBe('interference');expect(r.overlapMm3).toBeCloseTo(Math.PI*25/2*(10-i*.5),3);}
  else{expect(r.state).toBe(i===19?'separated':'clearance-warning');expect(r.distanceMm).toBeCloseTo((i-9)*.5,5);}
 }
 for(const [i,n] of [16,64,128].entries()){
  const r=result.scale[i];expect(r.diagnostics).toEqual([]);
  const m=r.clashes.metrics;expect(m.totalPairs).toBe(n*(n-1)/2);expect(m.nativeBounds).toBe(n);expect(m.measuredPairs).toBe(n-1);expect(m.separatedByBounds).toBe(m.totalPairs-(n-1));
  expect(r.clashes.results).toHaveLength(n-1);for(const p of r.clashes.results){expect(p.state).toBe('clearance-warning');expect(p.distanceMm).toBeCloseTo(4,6);}
  console.log('NATIVE_CLASH_SCALE '+JSON.stringify({n,...m}));
 }
 for(const [i,n] of [8,16,32].entries()){
  const r=result.dense[i],m=r.clashes.metrics;expect(r.diagnostics).toEqual([]);expect(m.totalPairs).toBe(n*(n-1)/2);expect(m.measuredPairs).toBe(m.totalPairs);expect(m.separatedByBounds).toBe(0);
  for(const p of r.clashes.results){expect(p.state).toBe('interference');const dx=Math.abs(Number(p.a.slice(1))-Number(p.b.slice(1)))/n;expect(p.overlapMm3).toBeCloseTo(100*(10-dx),4);}
  expect(r.clashes.results).toHaveLength(m.totalPairs);console.log('NATIVE_CLASH_DENSE '+JSON.stringify({n,...m}));
 }
});
