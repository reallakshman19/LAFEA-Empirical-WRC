import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
test('large ellipsoid STEP keeps both complementary solids at the standard conservation tolerance',async({page})=>{
 test.setTimeout(100000);await page.goto('/modeller.html');
 const r=1000,h=r*r/1800,R=1016,H=h+16;
 const features=[{id:'head',op:'ellipsoid-head',inputs:[],params:{innerRadius:r,innerDepth:h,outerRadius:R,outerDepth:H}},...['inner','outer'].map(role=>({id:role,op:'engineering-region',inputs:['head','head'],params:{family:'ellipsoid',role,tolerance:.001}}))];
 await page.getByLabel('Open model').setInputFiles({name:'audited-head.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'local-stress/1',revision:0,features}))});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
 await expect(page.locator('#kernel-volume-tolerance')).toHaveValue('0.00001');
 await page.getByRole('tab',{name:'Mesh',exact:true}).click();
 await page.getByText('Prepare mesh geometry',{exact:true}).click();
 const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Prepare and export native geometry',exact:true}).click()]);
 const packet=JSON.parse(await readFile(await file.path(),'utf8'));
 expect(packet.bodies).toHaveLength(1);
 const [body]=packet.bodies;
 expect(body,body.reason).toMatchObject({state:'exported',partitionCount:2,exchangeRepresentation:'native-complementary-solid-partition'});
 expect(body.volumeMm3).toBeCloseTo(2*Math.PI/3*(R**2*H-r**2*h),3);
 expect(packet.regions).toHaveLength(2);
 expect(packet.regions.every(r=>r.state==='exported'&&r.faces.length>=2)).toBe(true);
});
test('crown-trimmed circular trunnion exports as two conserved pieces, without changing the model',async({page})=>{
 test.setTimeout(100000);await page.goto('/modeller.html');
 const r=1000,h=r*r/1800,R=1016,H=h+16;
 const F=(id,op,params,inputs=[])=>({id,op,params,inputs});
 const model={schema:'local-stress/1',revision:0,features:[
  F('head','ellipsoid-head',{innerRadius:r,innerDepth:h,outerRadius:R,outerDepth:H}),
  F('tube','solid-cylinder',{length:220,radius:84.15}),
  F('placed','place-on-surface',{azimuth:0,inclination:0,offset:-40,roll:0,station:1},['tube','head']),
  F('attachment','trim-exterior',{},['placed','head'])
 ]};
 await page.getByLabel('Open model').setInputFiles({name:'audited-trunnion.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
 await page.getByRole('tab',{name:'Mesh',exact:true}).click();
 await page.getByText('Prepare mesh geometry',{exact:true}).click();
 const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Prepare and export native geometry',exact:true}).click()]);
 const packet=JSON.parse(await readFile(await file.path(),'utf8'));
 expect(packet.bodies).toHaveLength(2);
 for(const b of packet.bodies)expect(b,b.reason).toMatchObject({state:'exported',partitionCount:2,exchangeRepresentation:'native-complementary-solid-partition'});
 const part=packet.bodies.find(b=>b.id==='attachment');
 expect(part.volumeMm3).toBeCloseTo(4026168.05073658,3);
 expect(JSON.parse(packet.sourceBinding)).toEqual(model);
});
