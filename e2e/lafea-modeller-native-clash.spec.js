import {expect,test} from '@playwright/test';
test('20 exact native interference and clearance measurements with distinct current operands',async({page})=>{
 test.setTimeout(240000);await page.goto('/modeller.html');
 const offsets=[...Array.from({length:10},(_,i)=>i*.9),...Array.from({length:10},(_,i)=>10+(i+1)*.5)];
 const result=await page.evaluate(async offsets=>{
  const [{createDocument,createEvaluator},{operations},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
  const f=(id,op,params={},inputs=[])=>({id,op,params,inputs}),features=[f('A','solid-box',{x:10,y:10,z:10}),f('B','solid-box',{x:10,y:10,z:10})];
  const pairs=offsets.map((x,i)=>{features.push(f('T'+i,'translate',{dx:x,dy:0,dz:0},['B']));return ['A','T'+i];});
  const doc=createDocument(features,0),values=createEvaluator(operations).evaluate(doc).values;
  return new Promise((resolve,reject)=>{const client=createKernelClient(r=>{client.destroy();resolve(r.clashes);},e=>{client.destroy();reject(Error(e));});client.submit({solids:kernelPlan(doc,values),tolerance:.1,angularTolerance:.1,volumeTolerance:1e-5,clashes:{id:7,pairs,volumeToleranceMm3:.001,clearanceMm:3,contactToleranceMm:.0001}});});
 },offsets);
 expect(result.id).toBe(7);expect(result.results).toHaveLength(20);
 for(const [i,r] of result.results.entries()){
  const offset=offsets[i],volume=100*Math.max(0,10-offset),distance=Math.max(0,offset-10);
  expect(r.state).toBe(volume>0?'interference':distance<3?'clearance-warning':'separated');
  expect(r.overlapMm3).toBeCloseTo(volume,5);expect(r.distanceMm).toBeCloseTo(distance,6);
 }
});
test('clash advisory clears after edit without blocking native save or undo',async({page})=>{
 await page.goto('/modeller.html');
 const doc={schema:'local-stress/1',revision:0,features:[{id:'A',op:'solid-box',params:{x:10,y:10,z:10},inputs:[]},{id:'B0',op:'solid-box',params:{x:10,y:10,z:10},inputs:[]},{id:'B',op:'translate',params:{dx:12,dy:0,dz:0},inputs:['B0']}]};
 await page.locator('#open').setInputFiles({name:'clash.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
 await page.getByRole('tab',{name:'Analysis',exact:true}).click();await page.getByText('Native clash and clearance advisory',{exact:true}).click();
 await page.locator('#clash-a').selectOption('A');await page.locator('#clash-b').selectOption('B');
 await page.locator('#clash-volume').fill('.001');await page.locator('#clash-clearance').fill('3');await page.locator('#clash-contact').fill('.001');
 await page.locator('#clash-run').click();await expect(page.locator('#clash-results [data-clash-state]')).toHaveAttribute('data-clash-state','clearance-warning',{timeout:60000});
 await page.getByRole('tab',{name:'Input',exact:true}).click();await page.locator('[data-feature="B"]').click();await page.locator('#fields input[name="dx"]').fill('5');await page.getByRole('button',{name:'Apply feature',exact:true}).click();
 await expect(page.locator('#clash-results [data-clash-state]')).toHaveCount(0);
 const download=page.waitForEvent('download');await page.locator('#save').click();await download;
 await page.getByRole('tab',{name:'Analysis',exact:true}).click();await page.locator('#clash-run').click();await expect(page.locator('#clash-results [data-clash-state]')).toHaveAttribute('data-clash-state','interference',{timeout:60000});
 await page.locator('#undo').click();await expect(page.locator('#clash-results [data-clash-state]')).toHaveCount(0);
});

test('dense native observations page through all results without recalculating or losing identities',async({page})=>{
 test.setTimeout(120000);await page.goto('/modeller.html');
 const features=[{id:'base',op:'solid-box',params:{x:10,y:10,z:10},inputs:[]}];
 for(let i=0;i<8;i++)features.push({id:'D'+i,op:'translate',params:{dx:i/8,dy:0,dz:0},inputs:['base']});
 const doc={schema:'local-stress/1',revision:0,features};
 await page.locator('#open').setInputFiles({name:'dense.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
 await page.getByRole('tab',{name:'Analysis',exact:true}).click();await page.getByText('Native clash and clearance advisory',{exact:true}).click();await page.locator('#clash-mode').selectOption('all');
 await page.locator('#clash-volume').fill('.001');await page.locator('#clash-clearance').fill('3');await page.locator('#clash-contact').fill('.001');await page.locator('#clash-page-size').selectOption('20');
 await page.locator('#clash-run').click();const rows=page.locator('#clash-results [data-clash-state]');await expect(rows).toHaveCount(20,{timeout:90000});
 await expect(page.locator('#clash-page-label')).toHaveText('Page 1 / 2 · 28 observations');const first=await rows.allTextContents();
 await page.locator('#clash-next').click();await expect(rows).toHaveCount(8);const second=await rows.allTextContents();
 expect(new Set([...first,...second]).size).toBe(28);await expect(page.locator('#clash-next')).toBeDisabled();
 await page.locator('#clash-page-size').selectOption('50');await expect(rows).toHaveCount(28);expect(new Set(await rows.allTextContents())).toEqual(new Set([...first,...second]));
 await page.locator('#clash-clearance').fill('4');await page.locator('#clash-clearance').press('Tab');await expect(rows).toHaveCount(0);await expect(page.locator('#clash-next')).toBeDisabled();
});
