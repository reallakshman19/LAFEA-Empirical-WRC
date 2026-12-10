import {expect,test} from '@playwright/test';
test('mixed native shell workloads, 100 geometry edits and current region reuse',async({page})=>{
 test.setTimeout(600000);await page.goto('/modeller.html');
 const rows=await page.evaluate(async()=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{regionPlan},{createKernelClient}]=await Promise.all([
   import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),
   import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/kernel-client.js')]);
  const F=(id,op,params={},inputs=[])=>({id,op,params,inputs});
  const families=['pipe','elbow','sphere','cone','ellipsoid','torisphere'];
  const profile=JSON.stringify([{a:[-5,0],b:[0,0]},{a:[0,0],b:[5,0]},{a:[5,0],m:[0,5],b:[-5,0]}]);
  function assembly(i){
   const prefix='unit-'+i,host=prefix+'-host',source=prefix+'-source',placed=prefix+'-placed',trim=prefix+'-trim',family=families[i%6],features=[];
   if(family==='pipe'||family==='elbow'){
    features.push(F(prefix+'-section','annulus',{outerRadius:100,thickness:10}),family==='pipe'?F(prefix+'-path','line-path',{length:500}):F(prefix+'-path','arc-path',{radius:300,angle:90}),F(host,'sweep-annulus',{},[prefix+'-section',prefix+'-path']));
   }else if(family==='sphere')features.push(F(host,'sphere-shell',{outerRadius:200,thickness:10}));
   else if(family==='cone')features.push(F(host,'cone-shell',{startRadius:100,endRadius:160,length:400,thickness:8}));
   else if(family==='ellipsoid')features.push(F(host,'ellipsoid-head',{outerRadius:200,outerDepth:100,innerRadius:190,innerDepth:90}));
   else features.push(F(host,'torisphere-head',{rimRadius:200,crownRadius:350,knuckleRadius:40,thickness:8}));
   features.push(F(source,'curved-profile-extrude',{segments:profile,depth:50}),F(placed,'place-on-surface',{station:.5,azimuth:0,offset:-15,inclination:0,roll:0},[source,host]),F(trim,'trim-exterior',{},[placed,host]),F(prefix+'-translated','translate',{dx:1000+i*500,dy:0,dz:0},[trim]),
    F(prefix+'-outer','engineering-region',{family,role:'outer',tolerance:.001},[host,host]),F(prefix+'-weld','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},[trim,host]));
   return features;
  }
  const out=[],area=Math.PI*25/2;
  const ensure=(ok,message)=>{if(!ok)throw Error(message);};
  const volume=(r,id)=>new Map(r.results).get(id)?.volume;
  const close=(a,b,t=1e-6)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b));
  for(const [n,edits] of [[10,20],[50,30],[200,50]]){
   const units=n/5,features=Array.from({length:units},(_,i)=>assembly(i)).flat(),engine=createEvaluator(operations);
   let receive,fail;const client=createKernelClient(r=>receive(r),e=>fail(Error(e)));
   const run=(revision,editRequests=rs=>rs)=>{
    const m=createDocument(features,revision),e=engine.evaluate(m);
    ensure(!e.diagnostics.size,'Source diagnostics '+JSON.stringify([...e.diagnostics]));
    const solids=kernelPlan(m,e.values),regions=editRequests(regionPlan(m,e.values));
    ensure(solids.length===n,'Unexpected body count');
    return new Promise((resolve,reject)=>{receive=resolve;fail=reject;client.submit({solids,regions,tolerance:.2,angularTolerance:.15,volumeTolerance:1e-5});});
   };
   const check=r=>{
    ensure(r.diagnostics.length===0,'Native diagnostics '+JSON.stringify(r.diagnostics));
    ensure(r.results.length===n,'Missing native bodies');ensure(r.memory.cacheBodies===n,'Unexpected cache body count');
    for(const [id,v] of r.regions)if(id.endsWith('-outer'))ensure(v.state==='resolved'&&v.area>0,'Host region missing '+id);
   };
   try{
    let start=performance.now();const cold=await run(0),coldMs=performance.now()-start;check(cold);
    ensure(cold.constructed===n&&cold.regionComputed===2*units,'Cold construction did not observe all bodies and regions');
    let previous=cold;const times=[],regionCounts=[],memory=[cold.memory.peakObservedWasmHeapCapacityBytes],unresolved=Object.fromEntries(cold.regions.filter(([id])=>id.endsWith('-weld')).map(([id,r])=>[id,r.state]));
    for(let i=0;i<edits;i++){
     const u=i%units,prefix='unit-'+u,id=prefix+'-source',index=features.findIndex(f=>f.id===id),old=features[index];
     const oldVolume=volume(previous,prefix+'-trim'),oldHost=volume(previous,prefix+'-host');
     features[index]={...old,params:{...old.params,depth:old.params.depth+1}};
     start=performance.now();const next=await run(i+1);times.push(performance.now()-start);check(next);
     ensure(next.constructed===4&&next.reused===n-4,'Geometry dependency invalidation mismatch '+JSON.stringify({n,constructed:next.constructed,reused:next.reused}));
     const dirty=new Set([prefix+'-weld',...previous.regions.filter(([,r])=>r.state==='unresolved').map(([id])=>id)]);
     ensure(next.regionComputed===dirty.size&&next.regionReused===2*units-dirty.size,'Region dependency invalidation mismatch');
     ensure(close(volume(next,prefix+'-trim')-oldVolume,area),'Independent incremental trim-volume witness failed '+prefix);
     ensure(close(volume(next,prefix+'-host'),oldHost,1e-10),'Host wall changed during external attachment edit');
     regionCounts.push(next.regionComputed);memory.push(next.memory.peakObservedWasmHeapCapacityBytes);previous=next;
    }
    const afterEdits=previous,expectedWelds=afterEdits.regions.filter(([id])=>id.endsWith('-weld'));
    const wrong=await run(edits+1,rs=>rs.map(r=>r.id==='unit-0-outer'?{...r,root:'unit-1-host'}:r));
    ensure(new Map(wrong.regions).get('unit-0-outer')?.state==='unresolved','Wrong root reused native surface');
    const revised=await run(edits+2,rs=>rs.map(r=>r.id==='unit-0-outer'?{...r,tolerance:.002}:r));check(revised);
    const pruned=await run(edits+3,rs=>rs.filter(r=>r.id!=='unit-0-outer'));
    ensure(!new Map(pruned.regions).has('unit-0-outer'),'Removed request retained in output');
    const restored=await run(edits+4);check(restored);ensure(restored.regionComputed>=1,'Removed request was not recomputed');
    client.restart();const rebuilt=await run(edits+5);check(rebuilt);
    const fresh=new Map(rebuilt.regions);
    for(const [id,old] of restored.regions){
     const actual=fresh.get(id);ensure(actual?.state===old.state,'Cached versus fresh state mismatch '+id);
     if(Number.isFinite(old.area))ensure(close(actual.area,old.area,1e-8),'Cached versus fresh area mismatch '+id);
     if(Number.isFinite(old.traceLength))ensure(close(actual.traceLength,old.traceLength,1e-8),'Cached versus fresh trace mismatch '+id);
    }
    for(const [id,v] of restored.results)ensure(close(volume(rebuilt,id),v.volume,1e-8),'Cached versus fresh volume mismatch '+id);
    times.sort((a,b)=>a-b);const capacity=memory.filter(Number.isFinite);
    out.push({n,units,edits,coldMs,p50:times[Math.ceil(.5*times.length)-1],p95:times[Math.ceil(.95*times.length)-1],geometryReused:n-4,regionComputedRange:[Math.min(...regionCounts),Math.max(...regionCounts)],regionReusedRange:[2*units-Math.max(...regionCounts),2*units-Math.min(...regionCounts)],peakObservedWasmHeapCapacityBytes:capacity.length?Math.max(...capacity):null,meshBytes:afterEdits.results.reduce((s,[,v])=>s+v.mesh.vertices.byteLength+v.mesh.normals.byteLength+v.mesh.triangles.byteLength+v.mesh.edgeLines.byteLength,0),initialWeldStates:unresolved,finalWeldStates:expectedWelds.map(([id,r])=>({id,state:r.state,reason:r.reason})),freshComparison:restored.regions.length});
   }finally{client.destroy();}
  }
  return out;
 });
 expect(rows.map(r=>r.n)).toEqual([10,50,200]);expect(rows.reduce((s,r)=>s+r.edits,0)).toBe(100);
 for(const r of rows){expect(r.freshComparison).toBe(2*r.units);console.log('mixed geometry workload '+JSON.stringify(r));}
});
