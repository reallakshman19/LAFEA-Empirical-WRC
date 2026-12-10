import {expect,test} from '@playwright/test';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
test('24 actual external assembly mesh handoffs use current model and advisory audit',async({page})=>{
 test.setTimeout(360000);await page.goto('/modeller.html');
 const dir='reports/mesh-handoffs',files=(await readdir(dir)).filter(n=>n.endsWith('.json')).sort();expect(files).toHaveLength(24);
 const first=JSON.parse(await readFile(join(dir,files[0]),'utf8'));expect(first.sourceBinding).toBeTruthy();
 await page.getByLabel('Open model').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(first.sourceBinding)});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:180000});
 await page.getByText('Inspect returned solid mesh',{exact:true}).click();
 await page.getByLabel('Volume relative tolerance',{exact:true}).fill('0.03');
 await page.getByLabel('Area relative tolerance',{exact:true}).fill('0.03');
 await page.getByLabel('Native reference relative tolerance',{exact:true}).fill('0.0001');
 for(const file of files){
  await page.getByLabel('External mesh handoff',{exact:true}).setInputFiles(join(dir,file));
  await expect(page.locator('#mesh-return-status')).toHaveAttribute('data-state','ready',{timeout:30000});
  await expect(page.locator('#mesh-return-status')).toContainText('2/2 current body meshes audited');
 }
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export engineering mesh handoff'}).click()]);
 const out=JSON.parse(await readFile(await download.path(),'utf8'));expect(out.solverReady).toBe(false);expect(out.review.currentSource).toBe(true);expect(out.review.interfaceStatus).toBe('not-verified');
});
