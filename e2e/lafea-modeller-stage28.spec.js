import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
const F=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const base=[F('section','annulus',{outerRadius:100,thickness:10}),F('path','line-path',{length:500}),F('host','sweep-annulus',{},['section','path']),F('other','sweep-annulus',{},['section','path'])];
const boxes=[F('box','solid-box',{x:10,y:20,z:30}),F('move','translate',{dx:20,dy:0,dz:0},['box']),F('move2','translate',{dx:20,dy:0,dz:0},['move']),F('independent','solid-box',{x:5,y:6,z:7})];
const region=(id,target,root='host',tolerance=.001)=>F(id,'engineering-region',{family:'pipe',role:'inner',tolerance},[target,root]);
const split=(h,s='')=>[
 F('low-box'+s,'solid-box',{x:250,y:250,z:h}),F('low-tool'+s,'translate',{dx:-125,dy:-125,dz:0},['low-box'+s]),
 F('high-box'+s,'solid-box',{x:250,y:250,z:500-h}),F('high-tool'+s,'translate',{dx:-125,dy:-125,dz:h},['high-box'+s]),
 F('low'+s,'intersect',{},['host','low-tool'+s]),F('high'+s,'intersect',{},['host','high-tool'+s]),
 F('rejoin'+s,'union',{},['low'+s,'high'+s]),
 F('foreign'+s,'intersect',{},['other','high-tool'+s]),F('mixed'+s,'union',{},['low'+s,'foreign'+s])
];
const wire=[{a:[-5,0],b:[0,0]},{a:[0,0],b:[5,0]},{a:[5,0],m:[0,5],b:[-5,0]}];
const profile=F('profile','curved-profile-extrude',{segments:JSON.stringify(wire),depth:2});
const open=async(page,features,revision=0)=>{
 await page.getByLabel('Open model').setInputFiles({name:'model.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'local-stress/1',revision,features}))});
 await expect(page.locator('#model-status')).toContainText('Model opened');
};
const ready=page=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
const select=(page,id)=>page.locator('[data-feature="'+id+'"]').click();
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click();
const apply=page=>click(page,'Apply feature');
const field=(page,name)=>page.getByLabel(name,{exact:true});
const area=async(page,id)=>Number(await page.locator('[data-region="'+id+'"]').getAttribute('data-area'));
const volume=async(page,id)=>Number(await page.locator('[data-kernel-feature="'+id+'"]').getAttribute('data-volume'));
const save=async(page,button='Save model')=>{
 const [d]=await Promise.all([page.waitForEvent('download'),click(page,button)]);return JSON.parse(await readFile(await d.path(),'utf8'));
};
test.beforeEach(async({page})=>{test.setTimeout(120000);await page.goto('/modeller.html');});
test('20 native topology challenges: split, rejoin, deleted support and unrelated root',async({page})=>{
 test.setTimeout(240000);
 const features=[...base,F('bore95','solid-cylinder',{radius:95,length:500}),F('removed','subtract',{},['host','bore95'])],expected=[];
 for(let i=0;i<5;i++){
  const h=100+i*50,s='-'+i;features.push(...split(h,s));
  for(const [id,target,a,state] of [['low','low'+s,2*Math.PI*90*h,'resolved'],['high','high'+s,2*Math.PI*90*(500-h),'resolved'],['rejoin','rejoin'+s,2*Math.PI*90*500,'resolved'],['removed','removed',null,'unresolved'],['mixed','mixed'+s,null,'unresolved']]){
   const key='region-'+id+s;features.push(region(key,target));expected.push({key,a,state});
  }
 }
 const result=await page.evaluate(async({features,expected})=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{regionPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/engineering-regions.js'),import('/src/app/modeller/kernel-client.js')]);
  const m=createDocument(features,0),e=createEvaluator(operations).evaluate(m);
  return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({expected,regions:r.regions,diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{client.destroy();reject(Error(e));});client.submit({solids:kernelPlan(m,e.values),regions:regionPlan(m,e.values),tolerance:.2,angularTolerance:.15,volumeTolerance:1e-5});});
 },{features,expected});
 expect(result.diagnostics).toEqual([]);expect(result.regions).toHaveLength(25);const rows=new Map(result.regions);
 for(const e of result.expected){const a=rows.get(e.key);expect(a.state,e.key).toBe(e.state);if(e.a!==null)expect(Math.abs(a.area-e.a)/e.a,e.key).toBeLessThan(1e-6);console.log('topology witness '+JSON.stringify({expected:e,actual:a}));}
});
test('01 rebind persistent region from split half to merged host',async({page})=>{
 await open(page,[...base,...split(200),region('pressure','low')]);await ready(page);
 const row=page.locator('[data-region="pressure"]');await expect(row).toHaveAttribute('data-state','resolved');expect(await area(page,'pressure')).toBeCloseTo(2*Math.PI*90*200,3);
 await select(page,'pressure');await field(page,'Target body').selectOption('rejoin');await apply(page);await ready(page);
 await expect(row).toHaveAttribute('data-state','resolved');expect(await area(page,'pressure')).toBeCloseTo(2*Math.PI*90*500,3);
 const m=await save(page);expect(m.features.find(f=>f.id==='pressure').inputs).toEqual(['rejoin','host']);
});
test('02 branch deletion retains independent operands and undo restores graph',async({page})=>{
 await open(page,boxes);await ready(page);await select(page,'box');
 await page.locator('#feature-dependencies > summary').click();
 await page.getByText('Review 3 features in deletion branch',{exact:true}).click();
 await expect(field(page,'Features affected by branch deletion')).toHaveValue('box\nmove\nmove2');
 await click(page,'Delete branch (3 features)');await ready(page);
 await expect(page.locator('[data-feature="box"]')).toHaveCount(0);await expect(page.locator('[data-feature="independent"]')).toBeVisible();
 await click(page,'Undo');await ready(page);await expect(page.locator('[data-feature="move2"]')).toBeVisible();expect(await volume(page,'move2')).toBeCloseTo(6000,5);
});
test('03 region branch deletion removes dependent material assignment only',async({page})=>{
 await open(page,[...base,region('pressure','host'),F('material','engineering-assignment',{material:'SA-106 B',thickness:10},['pressure'])]);await ready(page);
 await select(page,'pressure');await page.locator('#feature-dependencies > summary').click();await page.getByText('Review 2 features in deletion branch',{exact:true}).click();await click(page,'Delete branch (2 features)');await ready(page);
 await expect(page.locator('[data-region="pressure"]')).toHaveCount(0);await expect(page.locator('[data-feature="material"]')).toHaveCount(0);expect(await volume(page,'host')).toBeGreaterThan(0);
});
test('04 direct leaf delete and redo',async({page})=>{
 await open(page,boxes);await ready(page);await select(page,'move2');await click(page,'Delete selected');await ready(page);
 await expect(page.locator('[data-feature="move2"]')).toHaveCount(0);await click(page,'Undo');await ready(page);await expect(page.locator('[data-feature="move2"]')).toBeVisible();await click(page,'Redo');await ready(page);await expect(page.locator('[data-feature="move2"]')).toHaveCount(0);
});
test('05 search preserves source revision and geometry worker status',async({page})=>{
 await open(page,boxes,7);await ready(page);const before=await page.locator('#kernel-status').textContent();
 await page.locator('#feature-browse > summary').click();
 await field(page,'Find feature').fill('move2');await expect(page.locator('#features button')).toHaveCount(1);
 await select(page,'move2');expect(await page.locator('#kernel-status').textContent()).toBe(before);expect((await save(page)).revision).toBe(7);
});
test('06 pagination next previous and end boundaries',async({page})=>{
 await open(page,boxes);await ready(page);await page.locator('#feature-browse > summary').click();await field(page,'Features per page').fill('2');await field(page,'Features per page').press('Tab');
 await expect(page.locator('#feature-page-status')).toHaveText('1 / 2');await click(page,'Next features');await expect(page.locator('#feature-page-status')).toHaveText('2 / 2');await expect(page.getByRole('button',{name:'Next features',exact:true})).toBeDisabled();await click(page,'Previous features');await expect(page.locator('#feature-page-status')).toHaveText('1 / 2');
});
test('07 dependency navigation across feature pages and back',async({page})=>{
 await open(page,boxes);await ready(page);await page.locator('#feature-browse > summary').click();await field(page,'Features per page').fill('1');await field(page,'Features per page').press('Tab');
 await select(page,'box');await page.locator('#feature-dependencies > summary').click();await click(page,'Used by: move');await expect(field(page,'Feature name')).toHaveValue('move');await expect(page.locator('#feature-page-status')).toHaveText('2 / 4');
 await click(page,'Input: box');await expect(field(page,'Feature name')).toHaveValue('box');await expect(page.locator('#feature-page-status')).toHaveText('1 / 4');
});
test('08 invalid page size preserves previous configuration',async({page})=>{
 await open(page,boxes);await ready(page);await page.locator('#feature-browse > summary').click();await field(page,'Features per page').fill('2');await field(page,'Features per page').press('Tab');
 await field(page,'Features per page').fill('0');await field(page,'Features per page').press('Tab');await expect(field(page,'Features per page')).toHaveValue('2');await expect(page.locator('#features button')).toHaveCount(2);
});
test('09 edit existing circular arc and regenerate native volume',async({page})=>{
 await open(page,[profile]);await ready(page);const v=await volume(page,'profile');await select(page,'profile');await click(page,'Edit segment 3');
 await field(page,'Segment Through Y (mm)').fill('7');await click(page,'Update profile segment');await apply(page);await ready(page);expect(await volume(page,'profile')).toBeGreaterThan(v);
});
test('10 cancel structured segment edit leaves authoritative profile unchanged',async({page})=>{
 await open(page,[profile]);await ready(page);await select(page,'profile');const input=field(page,'Closed line and arc segments (JSON, mm)'),prior=await input.inputValue();
 await click(page,'Edit segment 3');await field(page,'Segment Through Y (mm)').fill('9');await click(page,'Cancel segment edit');await expect(input).toHaveValue(prior);await expect(page.getByRole('button',{name:'Append profile segment',exact:true})).toBeVisible();
});
test('11 remove and restore a curved profile segment',async({page})=>{
 await open(page,[profile]);await ready(page);await select(page,'profile');await click(page,'Remove segment 3');
 await field(page,'Profile segment type').selectOption('arc');
 for(const [name,v] of [['Start X',5],['Start Y',0],['End X',-5],['End Y',0],['Through X',0],['Through Y',5]])await field(page,'Segment '+name+' (mm)').fill(String(v));
 await click(page,'Append profile segment');await apply(page);await ready(page);expect(await volume(page,'profile')).toBeCloseTo(Math.PI*25,5);
});
test('12 invalid imported model does not replace committed source',async({page})=>{
 await open(page,boxes,5);await ready(page);await field(page,'Open model').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"schema":"invalid"}')});
 await expect(page.locator('#model-status')).toContainText('Open failed');expect((await save(page)).revision).toBe(5);await expect(page.locator('[data-feature="move2"]')).toBeVisible();
});
test('13 export after region reassignment retains stable engineering ID',async({page})=>{
 await open(page,[...base,...split(250),region('pressure','low')]);await ready(page);await select(page,'pressure');await field(page,'Target body').selectOption('rejoin');await apply(page);await ready(page);
 const out=await save(page,'Export engineering model');expect(out.regionReferences.find(r=>r.id==='pressure').inputs).toEqual(['rejoin','host']);expect(out.source.features.filter(f=>f.id==='pressure')).toHaveLength(1);
  const bound=out.regionOwnership.find(r=>r.id==='pressure');expect(bound).toMatchObject({target:'rejoin',root:'host',role:'inner',state:'mapped',sourceRevision:out.revision,representation:'display-tessellation-association'});expect(bound.nativeAreaMm2).toBeCloseTo(2*Math.PI*90*500,3);expect(bound.displayFaces.length).toBe(bound.nativeFaceCount);expect(bound.displayFaces.every(f=>f.surface==='CYLINDRE'&&f.triangleCount>0&&Number.isInteger(f.triangleStart))).toBe(true);expect(JSON.stringify(out.source)).not.toContain('nativeFaceIds');
  await field(page,'Native root').selectOption('other');await apply(page);await expect(page.locator('[data-region="pressure"]')).toHaveAttribute('data-state','unresolved',{timeout:90000});const wrong=await save(page,'Export engineering model');expect(wrong.regionOwnership.find(r=>r.id==='pressure')).toMatchObject({state:'unresolved',displayFaces:[]});
});
test('14 explicit tab recovery opt out preserves saved export, not stale session',async({page})=>{
 await open(page,boxes,9);await ready(page);const model=await save(page);await field(page,'Recover committed edits in this tab').uncheck();await page.reload();
 await expect(field(page,'Recover committed edits in this tab')).not.toBeChecked();await expect(page.locator('[data-feature="box"]')).toHaveCount(0);await open(page,model.features,model.revision);await ready(page);expect(await volume(page,'box')).toBeCloseTo(6000,5);
});
test('15 wrong native root cannot claim coincident geometry',async({page})=>{
 await open(page,[...base,region('pressure','host')]);await ready(page);await select(page,'pressure');await field(page,'Native root').selectOption('other');await apply(page);
 const row=page.locator('[data-region="pressure"]');await expect(row).toHaveAttribute('data-state','unresolved',{timeout:90000});await click(page,'Undo');await expect(row).toHaveAttribute('data-state','resolved',{timeout:90000});
});
test('16 excessive support tolerance is advisory and reversible',async({page})=>{
 await open(page,[...base,region('pressure','host')]);await ready(page);await select(page,'pressure');await field(page,'Region tolerance (mm)').fill('20');await apply(page);
 const row=page.locator('[data-region="pressure"]');await expect(row).toHaveAttribute('data-state','unresolved',{timeout:90000});expect((await save(page)).features.find(f=>f.id==='pressure').params.tolerance).toBe(20);
 await select(page,'pressure');await field(page,'Region tolerance (mm)').fill('.001');await apply(page);await expect(row).toHaveAttribute('data-state','resolved',{timeout:90000});
});
test('17 lost surface stays unresolved after save and reopen',async({page})=>{
 const features=[...base,F('bore95','solid-cylinder',{radius:95,length:500}),F('removed','subtract',{},['host','bore95']),region('pressure','removed')];
 await open(page,features);await ready(page);const row=page.locator('[data-region="pressure"]');await expect(row).toHaveAttribute('data-state','unresolved');
 const model=await save(page);await open(page,model.features,model.revision);await ready(page);await expect(row).toHaveAttribute('data-state','unresolved');expect(await volume(page,'removed')).toBeCloseTo(Math.PI*(100**2-95**2)*500,3);
});
test('18 edit placement on native host without mutating pressure wall',async({page})=>{
 await open(page,[...base,F('custom','solid-box',{x:5,y:6,z:40}),F('placed','place-on-surface',{station:.5,azimuth:0,offset:-10,inclination:0,roll:0},['custom','host']),F('trim','trim-exterior',{},['placed','host'])]);await ready(page);
 const prior=await volume(page,'host'),attachment=await volume(page,'trim');await select(page,'placed');await field(page,'Normal offset (mm)').fill('-15');await apply(page);await ready(page);
 expect(await volume(page,'host')).toBeCloseTo(prior,5);expect(await volume(page,'trim')).toBeLessThan(attachment);
});
