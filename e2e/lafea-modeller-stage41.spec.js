import {expect,test} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const F=(id,op,params={},inputs=[])=>({id,op,params,inputs});
test('native midpoint CAD faces for five constant-wall families; unequal ellipse is explicit unresolved',async({page})=>{
 test.setTimeout(120000);await page.goto('/modeller.html');
 const features=[F('section','annulus',{outerRadius:100,thickness:10}),F('line','line-path',{length:500}),F('arc','arc-path',{radius:300,angle:90}),F('pipe','sweep-annulus',{},['section','line']),F('elbow','sweep-annulus',{},['section','arc']),F('sphere','sphere-shell',{outerRadius:200,thickness:10}),F('cone','cone-shell',{startRadius:100,endRadius:160,length:400,thickness:8}),F('ellipse','ellipsoid-head',{outerRadius:200,outerDepth:100,innerRadius:190,innerDepth:90}),F('dished','torisphere-head',{rimRadius:200,crownRadius:350,knuckleRadius:40,thickness:8})];
 const out=await page.evaluate(async features=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
  const m=createDocument(features,0),e=createEvaluator(operations).evaluate(m);
  return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r.preparation);},err=>{client.destroy();reject(Error(err));});client.submit({solids:kernelPlan(m,e.values),regions:[],tolerance:.001,angularTolerance:.15,volumeTolerance:1e-5,preparation:{revision:0,bodyIds:['pipe','elbow','sphere','cone','ellipse','dished'],idealization:'shell',meshSizeMm:8,format:'packet',includeShell:false,token:1}});});
 },features);
 expect(out.bodies).toHaveLength(6);
 for(const b of out.bodies){if(b.id==='ellipse'){expect(b.midwall.state).toBe('unresolved');continue;}expect(b.midwall.state,b.id).toBe('exported');expect(b.midwall.thicknessMm).toBe(b.id==='cone'||b.id==='dished'?8:10);expect(b.midwall.areaMm2).toBeGreaterThan(0);for(const f of b.midwall.faces)expect(f.step).toContain('ISO-10303-21;');}
 const ref={pipe:2*Math.PI*95*500,elbow:2*Math.PI*95*300*Math.PI/2,sphere:4*Math.PI*195**2,cone:Math.PI*(260-8*Math.hypot(1,.15))*Math.hypot(400,60)};
 for(const b of out.bodies.filter(x=>ref[x.id]))expect(Math.abs(b.midwall.areaMm2-ref[b.id])/ref[b.id],b.id).toBeLessThan(.001);
 await mkdir('reports',{recursive:true});await writeFile('reports/native-midwall-input.json',JSON.stringify({schema:'local-stress-mesh-preparation/1',idealization:'shell',units:{length:'mm'},bodies:out.bodies}));
});
