import {expect,test} from '@playwright/test';
test('30 exact native line and arc profile extrusions',async({page})=>{
  test.setTimeout(180000);await page.goto('/modeller.html');
  const result=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
    const expected=[],features=[];
    for(let i=1;i<=30;i++){
      const r=3+i,d=2+i/3,segments=[{a:[-r,0],b:[0,0]},{a:[0,0],b:[r,0]},{a:[r,0],m:[0,r],b:[-r,0]}],id='profile-'+i;
      features.push({id,op:'curved-profile-extrude',params:{segments:JSON.stringify(i%2?segments:segments.slice().reverse().map(s=>({...s,a:s.b,b:s.a}))),depth:d},inputs:[]});expected.push([id,Math.PI*r*r*d/2]);
    }
    const model=createDocument(features,0),e=createEvaluator(operations).evaluate(model);
    return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve({expected,actual:r.results.map(([id,v])=>[id,v.volume]),diagnostics:[...e.diagnostics,...r.diagnostics]});},e=>{client.destroy();reject(new Error(e));});client.submit({solids:kernelPlan(model,e.values),regions:[],tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
  });
  expect(result.diagnostics).toEqual([]);expect(result.actual).toHaveLength(30);
  const actual=new Map(result.actual);for(const [id,v] of result.expected)expect(Math.abs(actual.get(id)-v)/v,id).toBeLessThan(1e-6);
});
test('structured curved profile, dependency search and source-preserving custom attachment',async({page})=>{
  test.setTimeout(180000);await page.goto('/modeller.html');
  const add=async(id,op,params=[],refs=[])=>{await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill(id);await page.getByLabel('Operation').selectOption(op);for(const [name,value] of params)await page.getByLabel(name,{exact:true}).fill(String(value));for(const [name,value] of refs)await page.getByLabel(name,{exact:true}).selectOption(value);await page.getByRole('button',{name:'Apply feature'}).click();};
  await add('section','annulus',[['Outer radius (mm)',100],['Thickness (mm)',10]]);
  await add('path','line-path',[['Length (mm)',500]]);
  await add('host','sweep-annulus',[],[['Section','section'],['Path','path']]);
  await page.getByRole('button',{name:'New feature'}).click();await page.getByLabel('Feature name').fill('custom');
  await page.getByLabel('Operation').selectOption('curved-profile-extrude');await page.getByLabel('Extrusion depth (mm)').fill('70');
  for(const [a,b,m] of [[[-15,0],[0,0]],[ [0,0],[15,0] ],[[15,0],[-15,0],[0,15]]]){
    await page.getByLabel('Profile segment type').selectOption(m?'arc':'line');
    for(const [label,val] of [['Start X',a[0]],['Start Y',a[1]],['End X',b[0]],['End Y',b[1]],...(m?[['Through X',m[0]],['Through Y',m[1]]]:[])])await page.getByLabel('Segment '+label+' (mm)',{exact:true}).fill(String(val));
    await page.getByRole('button',{name:'Append profile segment'}).click();
  }
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  await page.locator('#assembly-tools summary').click();await page.getByLabel('Assembly configuration').selectOption('custom-external');await page.getByLabel('Assembly host',{exact:true}).selectOption('host');await page.getByLabel('Custom attachment source body').selectOption('custom');
  for(const [label,value] of [['Assembly feature prefix','lug'],['Assembly host station (0–1)','.5'],['Assembly azimuth (degrees; extrados = 0)','0'],['Assembly overlap offset (mm)','-20'],['Assembly inclination (degrees)','0'],['Assembly roll (degrees)','0']])await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByRole('button',{name:'Create editable assembly'}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});await page.locator('#workspace-results > summary').click();await page.locator('#results-diagnostics summary').click();await expect(page.locator('[data-kernel-feature="lug-attachment"]')).toBeVisible();
  const hostVolume=Number(await page.locator('[data-kernel-feature="host"]').getAttribute('data-volume'));expect(hostVolume).toBeCloseTo(Math.PI*(100**2-90**2)*500,4);
  await page.getByRole('tab',{name:'Input',exact:true}).click();await page.locator('#feature-browse > summary').click();
 await page.getByLabel('Find feature').fill('lug attachment');await expect(page.locator('#features button')).toHaveCount(1);
  await page.locator('[data-feature="lug-attachment"]').click();await page.locator('#feature-dependencies > summary').click();await page.getByRole('button',{name:'Input: lug-placed',exact:true}).click();
  await expect(page.getByLabel('Feature name')).toHaveValue('lug-placed');await page.getByRole('button',{name:'Input: custom',exact:true}).click();await expect(page.getByLabel('Feature name')).toHaveValue('custom');
  await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.locator('[data-feature="lug-attachment"]')).toHaveCount(0);await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(page.locator('[data-feature="lug-attachment"]')).toBeVisible();
  await page.reload();await expect(page.locator('[data-feature="lug-attachment"]')).toBeVisible();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
});
