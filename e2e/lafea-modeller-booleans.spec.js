import {expect,test} from '@playwright/test';
test('LS02-A: 30 exact OCCT solid, transform and Boolean cases',async ({page})=>{
  test.setTimeout(180000);
  await page.goto('/modeller.html');
  const result=await page.evaluate(async ()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([
      import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),
      import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')
    ]);
    const fs=[],expected=[];
    const add=(id,op,params={},inputs=[])=>{fs.push({id,op,params,inputs});return id;};
    const check=(id,volume,centroid)=>expected.push({id,volume,centroid});
    const box=add('base','solid-box',{x:10,y:20,z:30});
    check(box,6000,[5,10,15]);
    check(add('cylinder','solid-cylinder',{radius:5,length:20}),500*Math.PI,[0,0,10]);
    check(add('sphere','solid-sphere',{radius:5}),500*Math.PI/3,[0,0,0]);
    for(const [i,vector] of [[1,[3,0,0]],[2,[0,-4,0]],[3,[0,0,7]]]){
      const [dx,dy,dz]=vector;
      check(add('move'+i,'translate',{dx,dy,dz},[box]),6000,[5+dx,10+dy,15+dz]);
    }
    for(const [i,axis,centroid] of [[1,[1,0,0],[5,-15,10]],[2,[0,1,0],[15,10,-5]],[3,[0,0,1],[-10,5,15]]]){
      const [ax,ay,az]=axis;
      check(add('rotate'+i,'rotate',{ax,ay,az,px:0,py:0,pz:0,angle:90},[box]),6000,centroid);
    }
    for(const shift of [1,2,4,6,9]){
      const tool=add('tool'+shift,'translate',{dx:shift,dy:0,dz:0},[box]);
      const common=(10-shift)*20*30;
      check(add('union'+shift,'union',{},[box,tool]),12000-common,[(10+shift)/2,10,15]);
      check(add('cut'+shift,'subtract',{},[box,tool]),6000-common,[shift/2,10,15]);
      check(add('common'+shift,'intersect',{},[box,tool]),common,[(10+shift)/2,10,15]);
      check(add('trim'+shift,'trim',{},[tool,box]),6000-common,[10+shift/2,10,15]);
    }
    check(add('chained','translate',{dx:1,dy:2,dz:3},['trim4']),2400,[13,12,18]);
    const doc=createDocument(fs,0),evaluated=createEvaluator(operations).evaluate(doc),plan=kernelPlan(doc,evaluated.values);
    const actual=await new Promise((resolve,reject)=>{
      const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(new Error(e));});
      client.submit({solids:plan,tolerance:0.2,angularTolerance:0.15,volumeTolerance:1e-5});
    });
    return {expected,diagnostics:actual.diagnostics,results:actual.results.map(([id,v])=>({id,volume:v.volume,centroid:v.centroid,triangles:v.mesh.triangles.length})),graphDiagnostics:[...evaluated.diagnostics]};
  });
  expect(result.expected).toHaveLength(30);
  expect(result.graphDiagnostics).toEqual([]);
  expect(result.diagnostics).toEqual([]);
  for(const oracle of result.expected){
    const actual=result.results.find(v=>v.id===oracle.id);
    expect(actual,oracle.id).toBeTruthy();
    expect(Math.abs(actual.volume-oracle.volume)/oracle.volume,oracle.id+' volume').toBeLessThan(1e-5);
    expect(actual.triangles,oracle.id+' tessellation').toBeGreaterThan(0);
    for(let i=0;i<3;i++)expect(Math.abs(actual.centroid[i]-oracle.centroid[i]),oracle.id+' centroid '+i).toBeLessThan(1e-5);
  }
});
