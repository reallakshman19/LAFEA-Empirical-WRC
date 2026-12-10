import {expect,test} from '@playwright/test';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
test('90 actual native shell returns preserve source binding, signed wall and boundary loops',async({page})=>{
 test.setTimeout(600000);await page.goto('/modeller.html');
 const dir='reports/native-midwall',files=(await readdir(dir)).filter(n=>/^shell-\d+-\d+\.json$/.test(n)).sort();
 expect(files).toHaveLength(90);
 const first=JSON.parse(await readFile(join(dir,files[0]),'utf8'));
 expect(first.sourceBinding).toBeTruthy();
 await page.getByLabel('Open model').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(first.sourceBinding)});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:180000});
 await page.getByText('Inspect returned solid mesh',{exact:true}).click();
 await page.getByLabel('Area relative tolerance',{exact:true}).fill('0.03');
 await page.getByLabel('Native reference relative tolerance',{exact:true}).fill('0.0001');
 const receipts=[];
 for(const file of files){
  const start=performance.now();
  try{
   await page.getByLabel('External mesh handoff',{exact:true}).setInputFiles(join(dir,file));
   await expect(page.locator('#mesh-return-status')).toHaveAttribute('data-state','ready',{timeout:30000});
   const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export engineering mesh handoff'}).click()]);
   const out=JSON.parse(await readFile(await download.path(),'utf8')),r=out.review.results[0];
   const valid=out.review.currentSource&&r.bound&&r.state==='audited'&&r.audit.termination&&out.solverReady===false;
   receipts.push({file,valid:!!valid,body:r.id,loops:r.audit?.termination?.loops.length,triangles:r.audit?.triangles,elapsedMs:performance.now()-start,warnings:out.review.warnings});
  }catch(error){receipts.push({file,valid:false,error:String(error.message??error)});}
 }
 await mkdir('reports/native-handoff-receipts',{recursive:true});
 await writeFile('reports/native-handoff-receipts/shell.json',JSON.stringify(receipts,null,2));
 console.log('native shell return receipts '+JSON.stringify(receipts.map(({file,valid,loops})=>({file,valid,loops}))));
 expect(receipts.filter(r=>!r.valid),JSON.stringify(receipts.filter(r=>!r.valid))).toHaveLength(0);
});
